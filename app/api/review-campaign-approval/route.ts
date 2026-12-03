
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

type ReviewAction = "approve" | "reject";

interface ReviewRequest {
  campaignId: string;
  approvalId: string;
  messageVersionId: string;
  action: ReviewAction;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    // 1. Verify the logged-in user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: "Please log in to continue." },
        { status: 401 }
      );
    }

    // 2. Verify admin permissions
    const { data: admin, error: adminError } = await supabase
      .from("admin_profiles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminError || admin?.role !== "admin") {
      return NextResponse.json(
        { success: false, error: "Admin permission required." },
        { status: 403 }
      );
    }

    // 3. Validate request body
    let body: ReviewRequest;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid request body." },
        { status: 400 }
      );
    }

    const {
      campaignId,
      approvalId,
      messageVersionId,
      action,
    } = body;

    if (
      typeof campaignId !== "string" ||
      typeof approvalId !== "string" ||
      typeof messageVersionId !== "string" ||
      !["approve", "reject"].includes(action)
    ) {
      return NextResponse.json(
        { success: false, error: "Missing or invalid approval details." },
        { status: 400 }
      );
    }

    // 4. Call the secure database function
    const { data, error } = await supabase.rpc(
      "review_campaign_approval",
      {
        p_campaign_id: campaignId,
        p_approval_id: approvalId,
        p_message_version_id: messageVersionId,
        p_action: action,
      }
    );

    if (error) {
      console.error("Campaign approval error:", error.message);

      return NextResponse.json(
        {
          success: false,
          error: error.message,
        },
        { status: 400 }
      );
    }

    // 5. Return the result
    return NextResponse.json({
      success: true,
      result: data,
      message:
        action === "approve"
          ? "Campaign approved successfully."
          : "Campaign rejected successfully.",
      whatsappSent: false,
    });
  } catch (error) {
    console.error("Review API error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "An unexpected server error occurred.",
      },
      { status: 500 }
    );
  }
}
