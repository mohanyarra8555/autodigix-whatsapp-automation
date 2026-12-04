
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";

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
    error_subcode?: number;
    error_user_title?: string;
    error_user_msg?: string;
    fbtrace_id?: string;
  };
};

function checkCronSecret(request: NextRequest) {
  const expectedSecret = process.env.CRON_SECRET?.trim() || "";
  const authorization =
    request.headers.get("authorization")?.trim() || "";

  const bearerPrefixPresent = /^Bearer\s+/i.test(authorization);

  const receivedSecret = bearerPrefixPresent
    ? authorization.replace(/^Bearer\s+/i, "").trim()
    : "";

  const expectedBuffer = Buffer.from(expectedSecret);
  const receivedBuffer = Buffer.from(receivedSecret);

  const lengthsMatch =
    expectedBuffer.length === receivedBuffer.length;

  let valid = false;

  if (
    expectedSecret.length > 0 &&
    receivedSecret.length > 0 &&
    lengthsMatch
  ) {
    valid = timingSafeEqual(expectedBuffer, receivedBuffer);
  }

  return {
    valid,
    diagnostics: {
      envSecretConfigured: expectedSecret.length > 0,
      authorizationHeaderPresent: authorization.length > 0,
      bearerPrefixPresent,
      expectedSecretLength: expectedBuffer.length,
      receivedSecretLength: receivedBuffer.length,
      lengthsMatch,
      secretsMatch: valid,
    },
  };
}

function mapMetaStatus(status: string): string {
  const normalized = status.toUpperCase();

  if (normalized === "APPROVED") return "approved";
  if (normalized === "REJECTED") return "rejected";

  return "pending";
}

async function syncWhatsAppTemplates(request: NextRequest) {
  let stage = "request_started";

  try {
    console.log("[Template Sync] Request started.");

    // 1. Verify cron authorization.
    stage = "authentication";

    const authentication = checkCronSecret(request);

    if (!authentication.valid) {
      console.error(
        "[Template Sync] Authentication failed:",
        authentication.diagnostics
      );

      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized.",
          diagnosticStage: "authentication",
          diagnostics: authentication.diagnostics,
        },
        { status: 401 }
      );
    }

    console.log("[Template Sync] Authentication successful.");

    // 2. Check required environment variables.
    stage = "environment_validation";

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseSecretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const businessAccountId =
      process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;

    const graphApiVersion =
      process.env.WHATSAPP_GRAPH_API_VERSION || "v27.0";

    const missingVariables = [
      !supabaseUrl ? "NEXT_PUBLIC_SUPABASE_URL" : null,
      !supabaseSecretKey ? "SUPABASE_SERVICE_ROLE_KEY" : null,
      !accessToken ? "WHATSAPP_ACCESS_TOKEN" : null,
      !businessAccountId ? "WHATSAPP_BUSINESS_ACCOUNT_ID" : null,
    ].filter(Boolean);

    if (missingVariables.length > 0) {
      console.error("[Template Sync] Missing environment variables:", {
        missingVariables,
      });

      return NextResponse.json(
        {
          success: false,
          message: "Required server environment variables are missing.",
          missingVariables,
        },
        { status: 500 }
      );
    }

    // Validate Supabase URL.
    try {
      const parsedSupabaseUrl = new URL(supabaseUrl!);

      if (
        parsedSupabaseUrl.protocol !== "https:" &&
        parsedSupabaseUrl.hostname !== "localhost"
      ) {
        throw new Error("Supabase URL must use HTTPS.");
      }
    } catch {
      throw new Error("NEXT_PUBLIC_SUPABASE_URL is invalid.");
    }

    console.log("[Template Sync] Environment variables are present.");

    // 3. Create Supabase client.
    stage = "supabase_client_creation";

    const supabase = createClient(
      supabaseUrl!,
      supabaseSecretKey!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    console.log("[Template Sync] Supabase client created.");

    // 4. Read templates from Supabase.
    stage = "supabase_template_read";

    const {
      data: templates,
      error: databaseError,
    } = await supabase
      .from("whatsapp_templates")
      .select(
        "id, template_name, language_code, category, approval_status, meta_template_id"
      )
      .not("meta_template_id", "is", null);

    if (databaseError) {
      console.error("[Template Sync] Supabase read failed:", {
        code: databaseError.code,
        message: databaseError.message,
        details: databaseError.details,
        hint: databaseError.hint,
      });

      return NextResponse.json(
        {
          success: false,
          message: "Could not read WhatsApp templates from Supabase.",
          diagnosticStage: stage,
          databaseCode: databaseError.code,
        },
        { status: 500 }
      );
    }

    console.log("[Template Sync] Supabase read successful.", {
      templateCount: templates?.length || 0,
    });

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

    // 5. Request templates from Meta.
    stage = "meta_api_request";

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

      if (
        parsedUrl.hostname !== "graph.facebook.com" ||
        parsedUrl.protocol !== "https:"
      ) {
        throw new Error("Unexpected Meta pagination URL.");
      }

      console.log("[Template Sync] Requesting Meta templates.", {
        page: pageCount + 1,
      });

      const metaResponse = await fetch(nextUrl, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        cache: "no-store",
      });

      const metaData = (await metaResponse.json()) as MetaResponse;
      const metaError = metaData.error;

      if (!metaResponse.ok || metaError) {
        const diagnostics = {
          status: metaResponse.status,
          message: metaError?.message || "Unknown Meta API error",
          code: metaError?.code ?? null,
          type: metaError?.type ?? null,
          subcode: metaError?.error_subcode ?? null,
          userTitle: metaError?.error_user_title ?? null,
          userMessage: metaError?.error_user_msg ?? null,
          fbtraceId: metaError?.fbtrace_id ?? null,
        };

        console.error(
          "[Template Sync] Meta API returned a detailed error:",
          diagnostics
        );

        return NextResponse.json(
          {
            success: false,
            message: "Meta template synchronization failed.",
            diagnosticStage: stage,
            metaDiagnostics: diagnostics,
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

    console.log("[Template Sync] Meta request successful.", {
      metaTemplateCount: metaTemplates.length,
      pageCount,
    });

    // 6. Match templates using the actual Supabase column names.
    stage = "supabase_template_update";

    const lastSyncedAt = new Date().toISOString();

    let updated = 0;
    let unchanged = 0;
    let notFound = 0;
    let errors = 0;

    for (const template of templates) {
      const metaTemplate = metaTemplates.find(
        (item) =>
          item.id === template.meta_template_id &&
          item.name === template.template_name &&
          item.language === template.language_code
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
        console.error("[Template Sync] Template update failed:", {
          templateId: template.id,
          code: updateError.code,
          message: updateError.message,
        });

        errors++;
        continue;
      }

      if (newStatus === template.approval_status) {
        unchanged++;
      } else {
        updated++;
      }
    }

    console.log("[Template Sync] Synchronization completed.", {
      checked: templates.length,
      updated,
      unchanged,
      notFound,
      errors,
    });

    // This route never sends WhatsApp messages.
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
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";

    console.error("[Template Sync] Unexpected failure:", {
      stage,
      errorName:
        error instanceof Error ? error.name : "UnknownError",
      errorMessage,
    });

    return NextResponse.json(
      {
        success: false,
        message: "An unexpected synchronization error occurred.",
        diagnosticStage: stage,
        diagnosticError: errorMessage,
      },
      { status: 500 }
    );
  }
}

// Vercel Cron Jobs use GET.
export async function GET(request: NextRequest) {
  return syncWhatsAppTemplates(request);
}

// Keep POST support for manual testing.
export async function POST(request: NextRequest) {
  return syncWhatsAppTemplates(request);
}
