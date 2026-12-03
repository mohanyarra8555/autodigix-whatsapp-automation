import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "crypto";

type MetaTemplate = {
  id?: string;
  name?: string;
  language?: string;
  category?: string;
  status?: string;
};

type MetaResponse = {
  data?: MetaTemplate[];
  paging?: {
    next?: string;
  };
  error?: {
    message?: string;
    type?: string;
    code?: number;
  };
};

function isValidCronSecret(request: NextRequest): boolean {
  const expectedSecret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");

  if (!expectedSecret || !authorization) {
    return false;
  }

  const receivedSecret = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!receivedSecret) {
    return false;
  }

  const expectedBuffer = Buffer.from(expectedSecret);
  const receivedBuffer = Buffer.from(receivedSecret);

  if (expectedBuffer.length !== receivedBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, receivedBuffer);
}

function mapMetaStatus(status: string): string {
  const normalized = status.toUpperCase();

  if (normalized === "APPROVED") return "approved";
  if (normalized === "REJECTED") return "rejected";

  return "pending";
}

export async function POST(request: NextRequest) {
  try {
    // 1. Verify the scheduler's secret.
    if (!isValidCronSecret(request)) {
      return NextResponse.json(
        { success: false, message: "Unauthorized." },
        { status: 401 }
      );
    }

    // 2. Read server-only environment variables.
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseSecretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const businessAccountId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
    const graphApiVersion =
      process.env.WHATSAPP_GRAPH_API_VERSION || "v27.0";

    if (
      !supabaseUrl ||
      !supabaseSecretKey ||
      !accessToken ||
      !businessAccountId
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Required server environment variables are missing.",
        },
        { status: 500 }
      );
    }

    // 3. Create a server-only Supabase client.
    const supabase = createClient(supabaseUrl, supabaseSecretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // 4. Read templates stored in Supabase.
    const { data: templates, error: databaseError } = await supabase
      .from("whatsapp_templates")
      .select(
        "id, name, language, category, approval_status, meta_template_id"
      )
      .not("meta_template_id", "is", null);

    if (databaseError) {
      console.error("Cron template database read failed:", databaseError);

      return NextResponse.json(
        {
          success: false,
          message: "Could not read WhatsApp templates from Supabase.",
        },
        { status: 500 }
      );
    }

    if (!templates || templates.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No templates are available for synchronization.",
        checked: 0,
        updated: 0,
        unchanged: 0,
        notFound: 0,
        messagesSent: 0,
      });
    }

    // 5. Fetch all Meta template pages.
    const firstUrl = new URL(
      `https://graph.facebook.com/${graphApiVersion}/${businessAccountId}/message_templates`
    );

    firstUrl.searchParams.set(
      "fields",
      "id,name,language,category,status"
    );
    firstUrl.searchParams.set("limit", "100");

    let nextUrl: string | null = firstUrl.toString();
    const metaTemplates: MetaTemplate[] = [];
    let pageCount = 0;

    while (nextUrl && pageCount < 20) {
      const parsedUrl = new URL(nextUrl);

      // Only follow pagination links from the expected Meta API host.
      if (parsedUrl.hostname !== "graph.facebook.com") {
        throw new Error("Unexpected Meta pagination URL.");
      }

      const metaResponse = await fetch(nextUrl, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        cache: "no-store",
      });

      const metaData = (await metaResponse.json()) as MetaResponse;

      if (!metaResponse.ok || metaData.error) {
        console.error(
          "Cron Meta template sync failed:",
          metaData.error?.message || metaResponse.statusText
        );

        return NextResponse.json(
          {
            success: false,
            message: "Meta template synchronization failed.",
            metaStatus: metaResponse.status,
          },
          { status: 502 }
        );
      }

      metaTemplates.push(...(metaData.data || []));
      nextUrl = metaData.paging?.next || null;
      pageCount++;
    }

    if (nextUrl) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Meta returned more than 20 pages. Synchronization stopped safely.",
        },
        { status: 502 }
      );
    }

    // 6. Match templates and update their status and sync timestamp.
    const lastSyncedAt = new Date().toISOString();

    let updated = 0;
    let unchanged = 0;
    let notFound = 0;
    let errors = 0;

    for (const template of templates) {
      const metaTemplate = metaTemplates.find(
        (item) =>
          item.id === template.meta_template_id &&
          item.name === template.name &&
          item.language === template.language
      );

      if (!metaTemplate) {
        notFound++;
        continue;
      }

      if (
        (metaTemplate.category || "").toLowerCase() !==
        (template.category || "").toLowerCase()
      ) {
        errors++;
        continue;
      }

      const newStatus = mapMetaStatus(metaTemplate.status || "");

      const { error: updateError } = await supabase
        .from("whatsapp_templates")
        .update({
          approval_status: newStatus,
          last_synced_at: lastSyncedAt,
        })
        .eq("id", template.id)
        .eq("meta_template_id", template.meta_template_id);

      if (updateError) {
        console.error(
          "Cron template update failed:",
          template.id,
          updateError
        );
        errors++;
        continue;
      }

      if (newStatus === template.approval_status) {
        unchanged++;
      } else {
        updated++;
      }
    }

    // 7. Return a summary. No WhatsApp messages are sent.
    return NextResponse.json({
      success: errors === 0,
      message: "Automatic Meta template synchronization completed.",
      checked: templates.length,
      updated,
      unchanged,
      notFound,
      errors,
      lastSyncedAt,
      messagesSent: 0,
    });
  } catch (error) {
    console.error("Automatic Meta template sync error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "An unexpected synchronization error occurred.",
      },
      { status: 500 }
    );
  }
}