
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim().slice(0, maxLength);
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    // Verify authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: "Please log in first." },
        { status: 401 }
      );
    }

    // Verify admin role
    const { data: admin, error: adminError } = await supabase
      .from("admin_profiles")
      .select("user_id, role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (adminError || !admin) {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 }
      );
    }

    // Read request body
    const body = await request.json();

    const campaignName = cleanText(body.campaignName, 150);
    const campaignType = cleanText(body.campaignType, 30);
    const festivalName = cleanText(body.festivalName, 100);
    const messageBody = cleanText(body.messageBody, 10000);
    const language = cleanText(body.language, 40) || "English";
    const aiProvider = cleanText(body.aiProvider, 50) || "Gemini";
    const aiModel = cleanText(body.aiModel, 100) || "Gemini";

    // Validate client IDs
    const rawClientIds: unknown[] = Array.isArray(body.clientIds)
      ? body.clientIds
      : [];

    const clientIds: string[] = rawClientIds.filter(
      (id): id is string =>
        typeof id === "string" && UUID_REGEX.test(id)
    );

    const uniqueClientIds: string[] = Array.from(new Set(clientIds));

    // Validate input
    if (!campaignName) {
      return NextResponse.json(
        { success: false, error: "Campaign name is required." },
        { status: 400 }
      );
    }

    if (!["follow_up", "festival"].includes(campaignType)) {
      return NextResponse.json(
        { success: false, error: "Invalid campaign type." },
        { status: 400 }
      );
    }

    if (!messageBody) {
      return NextResponse.json(
        { success: false, error: "Campaign message is required." },
        { status: 400 }
      );
    }

    if (uniqueClientIds.length === 0) {
      return NextResponse.json(
        { success: false, error: "Select at least one valid client." },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(body.clientIds) ||
      body.clientIds.length !== uniqueClientIds.length
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "One or more client IDs are invalid or duplicated.",
        },
        { status: 400 }
      );
    }

    // Create campaign, message version, approval and
    // eligible recipient queue entries transactionally.
    const { data, error } = await supabase.rpc(
      "create_campaign_for_approval",
      {
        p_campaign_name: campaignName,
        p_campaign_type: campaignType,
        p_festival_name: festivalName || null,
        p_message_body: messageBody,
        p_language: language,
        p_ai_provider: aiProvider,
        p_ai_model: aiModel,
        p_client_ids: uniqueClientIds,
      }
    );

    if (error) {
      console.error("Campaign creation error:", error.message);

      return NextResponse.json(
        {
          success: false,
          error:
            "Unable to create campaign. Please check the campaign details and try again.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(data, { status: 201 });
  } catch (error) {
    console.error("Create campaign API error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          "An unexpected error occurred while creating the campaign.",
      },
      { status: 500 }
    );
  }
}
