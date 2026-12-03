
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  try {
    // SAFETY: This endpoint is permanently dry-run only.
    // It never claims queue records or sends WhatsApp messages.
    const supabase = await createClient();

    // 1. Authenticate the logged-in user.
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

    // 2. Verify admin permission.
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

    // 3. Confirm that client delivery remains disabled.
    const clientDeliveryEnabled =
      process.env.WHATSAPP_CLIENT_DELIVERY_ENABLED === "true";

    if (clientDeliveryEnabled) {
      return NextResponse.json(
        {
          success: false,
          mode: "BLOCKED",
          error:
            "Client delivery is enabled in configuration. This dry-run endpoint refuses to continue.",
          messagesSent: 0,
          databaseChanges: 0,
        },
        { status: 423 }
      );
    }

    // 4. Fetch pending queue entries.
    const { data: queueItems, error: queueError } = await supabase
      .from("message_queue")
      .select(
        "id, campaign_id, client_id, message_version_id, template_id, status, attempts"
      )
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(50);

    if (queueError) {
      throw queueError;
    }

    const results = [];

    // 5. Validate each queue item without modifying anything.
    for (const item of queueItems || []) {
      const blockers: string[] = [];

      // Campaign check.
      const { data: campaign, error: campaignError } = await supabase
        .from("campaigns")
        .select("id, campaign_name, status")
        .eq("id", item.campaign_id)
        .maybeSingle();

      if (campaignError) throw campaignError;

      if (!campaign) {
        blockers.push("campaign_not_found");
      } else if (campaign.status !== "approved") {
        blockers.push("campaign_not_approved");
      }

      // Customer check.
      const { data: client, error: clientError } = await supabase
        .from("clients")
        .select("id, full_name, phone_e164, status")
        .eq("id", item.client_id)
        .maybeSingle();

      if (clientError) throw clientError;

      if (!client) {
        blockers.push("client_not_found");
      } else {
        if (client.status !== "active") {
          blockers.push("client_not_active");
        }

        if (!client.full_name || !client.full_name.trim()) {
          blockers.push("customer_name_missing");
        }

        // Validate international E.164 phone format.
        if (
          !client.phone_e164 ||
          !/^\+[1-9]\d{7,14}$/.test(client.phone_e164)
        ) {
          blockers.push("invalid_customer_phone_number");
        }
      }

      // Message version check.
      const { data: version, error: versionError } = await supabase
        .from("message_versions")
        .select("id, version_number, message_body, language")
        .eq("id", item.message_version_id)
        .maybeSingle();

      if (versionError) throw versionError;

      if (!version) {
        blockers.push("message_version_not_found");
      } else if (
        !version.message_body ||
        !version.message_body.trim()
      ) {
        blockers.push("message_body_missing");
      }

      // Verify the latest campaign-level message version.
      const { data: latestVersion, error: latestVersionError } =
        await supabase
          .from("message_versions")
          .select("id")
          .eq("campaign_id", item.campaign_id)
          .is("client_id", null)
          .order("version_number", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

      if (latestVersionError) throw latestVersionError;

      if (
        !latestVersion ||
        latestVersion.id !== item.message_version_id
      ) {
        blockers.push("message_version_not_latest");
      }

      // Exact message version approval check.
      const { data: approval, error: approvalError } = await supabase
        .from("message_approvals")
        .select("id, approval_status")
        .eq("campaign_id", item.campaign_id)
        .eq("message_version_id", item.message_version_id)
        .maybeSingle();

      if (approvalError) throw approvalError;

      if (!approval || approval.approval_status !== "approved") {
        blockers.push("message_not_approved");
      }

      // Latest WhatsApp marketing consent check.
      const { data: consent, error: consentError } = await supabase
        .from("consents")
        .select("id, status, channel, purpose, created_at")
        .eq("client_id", item.client_id)
        .eq("channel", "whatsapp")
        .eq("purpose", "marketing")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (consentError) throw consentError;

      if (!consent || consent.status !== "opted_in") {
        blockers.push("marketing_consent_missing_or_revoked");
      }

      // Approved WhatsApp template check.
      if (!item.template_id) {
        blockers.push("whatsapp_template_not_linked");
      } else {
        const { data: template, error: templateError } =
          await supabase
            .from("whatsapp_templates")
            .select(
              "id, template_name, language_code, category, approval_status, meta_template_id"
            )
            .eq("id", item.template_id)
            .maybeSingle();

        if (templateError) throw templateError;

        if (!template) {
          blockers.push("whatsapp_template_not_found");
        } else {
          if (template.approval_status !== "approved") {
            blockers.push("whatsapp_template_not_approved");
          }

          if (
            !template.meta_template_id ||
            !template.meta_template_id.trim()
          ) {
            blockers.push("meta_template_id_missing");
          }

          if (!template.template_name || !template.template_name.trim()) {
            blockers.push("template_name_missing");
          }

          if (!template.language_code || !template.language_code.trim()) {
            blockers.push("template_language_missing");
          }

          if (template.category !== "marketing") {
            blockers.push("template_category_not_marketing");
          }

          // This registered AutoDigiX template uses {{1}} for customer name.
          if (
            template.template_name === "autodigix_service_promotion" &&
            (!client?.full_name || !client.full_name.trim())
          ) {
            blockers.push("template_variable_1_customer_name_missing");
          }
        }
      }

      // Duplicate delivery protection.
      // Ignore this current pending queue row.
      const { data: duplicateQueue, error: duplicateError } =
        await supabase
          .from("message_queue")
          .select("id, status")
          .eq("campaign_id", item.campaign_id)
          .eq("client_id", item.client_id)
          .eq("message_version_id", item.message_version_id)
          .neq("id", item.id)
          .in("status", ["sending", "sent"])
          .limit(1)
          .maybeSingle();

      if (duplicateError) throw duplicateError;

      if (duplicateQueue) {
        blockers.push("duplicate_message_already_sending_or_sent");
      }

      results.push({
        queueId: item.id,
        customerName: client?.full_name || "Unknown",
        phoneLastFour: client?.phone_e164
          ? client.phone_e164.slice(-4)
          : null,
        campaignName: campaign?.campaign_name || "Unknown",
        messageVersion: version?.version_number || null,
        templateName: item.template_id
          ? "Linked template checked"
          : "Not linked",
        eligible: blockers.length === 0,
        blockers,
      });
    }

    const eligibleCount = results.filter(
      (item) => item.eligible
    ).length;

    const blockedCount = results.length - eligibleCount;

    // DRY RUN ONLY:
    // No WhatsApp API calls.
    // No database writes.
    // No queue claims.
    return NextResponse.json({
      success: true,
      mode: "DRY_RUN",
      deliveryEnabled: false,
      message:
        "Queue validation completed. No messages were sent and no database records were changed.",
      totalChecked: results.length,
      eligibleCount,
      blockedCount,
      messagesSent: 0,
      databaseChanges: 0,
      queueRecordsClaimed: 0,
      results,
    });
  } catch (error) {
    console.error("Delivery dry-run error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to validate the delivery queue.",
      },
      { status: 500 }
    );
  }
}
