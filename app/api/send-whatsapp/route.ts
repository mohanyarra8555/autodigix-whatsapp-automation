
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    // Read WhatsApp credentials from server environment
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const previewTo = process.env.WHATSAPP_PREVIEW_TO;

    // Verify required configuration
    if (!accessToken || !phoneNumberId || !previewTo) {
      return NextResponse.json(
        {
          error:
            "WhatsApp configuration is incomplete. Check your .env.local file.",
        },
        { status: 500 }
      );
    }

    // Read and validate message
    const body = await request.json();
    const message =
      typeof body.message === "string" ? body.message.trim() : "";

    if (!message) {
      return NextResponse.json(
        { error: "Please provide a message." },
        { status: 400 }
      );
    }

    if (message.length > 4096) {
      return NextResponse.json(
        { error: "Message is too long. Maximum 4096 characters." },
        { status: 400 }
      );
    }

    // This endpoint can ONLY send to your preview number.
    // It cannot send to client numbers.
    const recipient = previewTo.replace(/\D/g, "");

    if (!/^\d{8,15}$/.test(recipient)) {
      return NextResponse.json(
        { error: "Invalid WHATSAPP_PREVIEW_TO number." },
        { status: 500 }
      );
    }

    // Send message using the official WhatsApp Cloud API
    const response = await fetch(
      `https://graph.facebook.com/v25.0/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: recipient,
          type: "text",
          text: {
            preview_url: false,
            body: message,
          },
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error("WhatsApp API error:", result);

      return NextResponse.json(
        {
          error:
            result?.error?.message ||
            "WhatsApp could not accept the message.",
          code: result?.error?.code || null,
        },
        { status: response.status }
      );
    }

    return NextResponse.json({
      success: true,
      message: "WhatsApp accepted the preview message.",
      messageId: result?.messages?.[0]?.id || null,
      recipient: recipient,
    });
  } catch (error) {
    console.error("WhatsApp sending error:", error);

    return NextResponse.json(
      { error: "Unexpected server error while sending WhatsApp message." },
      { status: 500 }
    );
  }
}
