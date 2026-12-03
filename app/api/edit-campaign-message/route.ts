
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface EditMessageRequest {
  campaignId: string;
  messageBody: string;
  language?: string;
  aiProvider?: string;
  aiModel?: string;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    // Verify login
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        {
          success: false,
          error: "Please log in to continue.",
        },
        { status: 401 }
      );
    }

    // Verify admin permission
    const { data: admin, error: adminError } = await supabase
      .from("admin_profiles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminError || admin?.role !== "admin") {
      return NextResponse.json(
        {
          success: false,
          error: "Admin permission required.",
        },
        { status: 403 }
      );
    }

    // Read request body
    let body: EditMessageRequest;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid request body.",
        },
        { status: 400 }
      );
    }

    const {
      campaignId,
      messageBody,
      language,
      aiProvider,
      aiModel,
    } = body;

    // Validate required fields
    if (
      typeof campaignId !== "string" ||
      !campaignId.trim() ||
      typeof messageBody !== "string" ||
      !messageBody.trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Campaign ID and message are required.",
        },
        { status: 400 }
      );
    }

    // Validate optional fields
    if (
      (language !== undefined && typeof language !== "string") ||
      (aiProvider !== undefined && typeof aiProvider !== "string") ||
      (aiModel !== undefined && typeof aiModel !== "string")
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid message details.",
        },
        { status: 400 }
      );
    }

    // Save the new message version and create fresh approval
    const { data, error } = await supabase.rpc(
      "edit_campaign_message",
      {
        p_campaign_id: campaignId.trim(),
        p_message_body: messageBody.trim(),
        p_language: language?.trim() || "English",
        p_ai_provider: aiProvider?.trim() || null,
        p_ai_model: aiModel?.trim() || null,
      }
    );

    if (error) {
      console.error("Edit campaign message error:", error.message);

      return NextResponse.json(
        {
          success: false,
          error: error.message,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      result: data,
      message: "Message updated. New approval is required.",
      whatsappSent: false,
    });
  } catch (error) {
    console.error("Edit message API error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "An unexpected server error occurred.",
      },
      { status: 500 }
    );
  }
}
