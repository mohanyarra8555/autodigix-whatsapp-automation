
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

type MetaTemplate = {
  id?: string;
  name?: string;
  language?: string;
  category?: string;
  status?: string;
};

type MetaResponse = {
  data?: MetaTemplate[];
  error?: {
    message?: string;
    type?: string;
    code?: number;
  };
};

function mapMetaStatus(status: string): string {
  const normalized = status.toUpperCase();

  if (normalized === "APPROVED") {
    return "approved";
  }

  if (normalized === "REJECTED") {
    return "rejected";
  }

  // Unknown or non-approved statuses must never enable delivery.
  return "pending";
}

export async function POST() {
  try {
    // 1. Authenticate the logged-in user.
    const supabase = await createClient();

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

    // 2. Verify admin permission.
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

    // 3. Read Meta configuration.
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;

    const businessAccountId =
      process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;

    const apiVersion =
      process.env.WHATSAPP_GRAPH_API_VERSION || "v27.0";

    if (!accessToken || !businessAccountId) {
      return NextResponse.json(
        {
          success: false,
          error:
            "WhatsApp access token or Business Account ID is missing from server configuration.",
        },
        { status: 500 }
      );
    }

    if (!/^v\d+\.\d+$/.test(apiVersion)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid WhatsApp Graph API version configuration.",
        },
        { status: 500 }
      );
    }

    // 4. Fetch registered templates from Supabase.
    const {
      data: localTemplates,
      error: localTemplatesError,
    } = await supabase
      .from("whatsapp_templates")
      .select(
        "id, template_name, language_code, category, approval_status, meta_template_id"
      );

    if (localTemplatesError) {
      throw localTemplatesError;
    }

    if (!localTemplates || localTemplates.length === 0) {
      return NextResponse.json({
        success: true,
        mode: "TEMPLATE_STATUS_SYNC",
        message: "No registered templates found in Supabase.",
        totalChecked: 0,
        updated: 0,
        unchanged: 0,
        notFound: 0,
        errors: 0,
        messagesSent: 0,
        queueRecordsClaimed: 0,
        lastSyncedAt: null,
        results: [],
      });
    }

    // 5. Fetch templates from the official Meta API.
    const metaUrl = new URL(
      `https://graph.facebook.com/${apiVersion}/${businessAccountId}/message_templates`
    );

    metaUrl.searchParams.set(
      "fields",
      "id,name,language,category,status"
    );

    metaUrl.searchParams.set("limit", "100");

    const metaResponse = await fetch(metaUrl.toString(), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });

    const metaData =
      (await metaResponse.json()) as MetaResponse;

    if (!metaResponse.ok) {
      console.error(
        "Meta template API error:",
        metaData.error?.code,
        metaData.error?.type,
        metaData.error?.message
      );

      return NextResponse.json(
        {
          success: false,
          error:
            "Unable to retrieve templates from Meta. Check the access token, permissions, Business Account ID, and API configuration.",
          metaHttpStatus: metaResponse.status,
        },
        { status: 502 }
      );
    }

    if (!Array.isArray(metaData.data)) {
      return NextResponse.json(
        {
          success: false,
          error: "Meta returned an unexpected template response.",
        },
        { status: 502 }
      );
    }

    const metaTemplates = metaData.data;

    // 6. Match each Supabase template with its exact Meta record.
    const results = [];

    let updated = 0;
    let unchanged = 0;
    let notFound = 0;
    let errors = 0;

    // One timestamp for this synchronization operation.
    const syncTimestamp = new Date().toISOString();

    for (const localTemplate of localTemplates) {
      const templateId = localTemplate.id;
      const metaTemplateId = localTemplate.meta_template_id;

      if (
        !metaTemplateId ||
        !localTemplate.template_name ||
        !localTemplate.language_code ||
        !localTemplate.category
      ) {
        notFound++;

        results.push({
          templateName: localTemplate.template_name,
          success: false,
          reason: "missing_local_template_identification",
        });

        continue;
      }

      // Require all identifying fields to match.
      const matchedTemplate = metaTemplates.find(
        (metaTemplate) =>
          metaTemplate.id === metaTemplateId &&
          metaTemplate.name === localTemplate.template_name &&
          metaTemplate.language === localTemplate.language_code
      );

      if (!matchedTemplate) {
        notFound++;

        results.push({
          templateName: localTemplate.template_name,
          success: false,
          reason: "exact_meta_template_match_not_found",
        });

        continue;
      }

      if (!matchedTemplate.status || !matchedTemplate.category) {
        errors++;

        results.push({
          templateName: localTemplate.template_name,
          success: false,
          reason: "meta_status_or_category_missing",
        });

        continue;
      }

      // Verify category before accepting the status.
      if (
        matchedTemplate.category.toUpperCase() !==
        localTemplate.category.toUpperCase()
      ) {
        errors++;

        results.push({
          templateName: localTemplate.template_name,
          success: false,
          reason: "template_category_mismatch",
        });

        continue;
      }

      const newStatus = mapMetaStatus(matchedTemplate.status);

      // Update the status and synchronization timestamp together.
      const { data: syncedTemplate, error: updateError } =
        await supabase
          .from("whatsapp_templates")
          .update({
            approval_status: newStatus,
            last_synced_at: syncTimestamp,
          })
          .eq("id", templateId)
          .eq("meta_template_id", metaTemplateId)
          .select(
            "id, template_name, approval_status, last_synced_at"
          )
          .maybeSingle();

      if (updateError || !syncedTemplate) {
        errors++;

        console.error(
          "Template synchronization update failed:",
          updateError
        );

        results.push({
          templateName: localTemplate.template_name,
          success: false,
          reason: "supabase_update_failed",
        });

        continue;
      }

      // Count whether the actual approval status changed.
      const statusChanged =
        localTemplate.approval_status !== newStatus;

      if (statusChanged) {
        updated++;
      } else {
        unchanged++;
      }

      results.push({
        templateName: syncedTemplate.template_name,
        metaStatus: matchedTemplate.status,
        databaseStatus: syncedTemplate.approval_status,
        lastSyncedAt: syncedTemplate.last_synced_at,
        success: true,
        changed: statusChanged,
      });
    }

    // 7. Return synchronization results.
    return NextResponse.json({
      success: errors === 0,
      mode: "TEMPLATE_STATUS_SYNC",
      message:
        "Meta template status synchronization completed. No WhatsApp messages were sent.",
      totalChecked: localTemplates.length,
      updated,
      unchanged,
      notFound,
      errors,
      lastSyncedAt: syncTimestamp,
      messagesSent: 0,
      queueRecordsClaimed: 0,
      results,
    });
  } catch (error) {
    console.error(
      "WhatsApp template synchronization error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error: "Unable to synchronize WhatsApp template statuses.",
        messagesSent: 0,
        queueRecordsClaimed: 0,
      },
      { status: 500 }
    );
  }
}
