
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  ArrowLeft,
  FileText,
  RefreshCw,
  ShieldCheck,
  Clock,
  AlertCircle,
  CheckCircle2,
  CloudSync,
  CalendarClock,
} from "lucide-react";
import Link from "next/link";

type WhatsAppTemplate = {
  id: string;
  template_name: string;
  language_code: string;
  category: string;
  approval_status: string;
  meta_template_id: string | null;
  last_synced_at: string | null;
};

type SyncResponse = {
  success: boolean;
  message?: string;
  error?: string;
  totalChecked?: number;
  updated?: number;
  unchanged?: number;
  notFound?: number;
  errors?: number;
};

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [syncMessage, setSyncMessage] = useState("");
  const [syncError, setSyncError] = useState("");

  const supabase = createClient();

  async function loadTemplates() {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Please log in to view templates.");
      }

      const { data: admin, error: adminError } = await supabase
        .from("admin_profiles")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle();

      if (adminError || admin?.role !== "admin") {
        throw new Error("Admin permission required.");
      }

      const { data, error: templateError } = await supabase
        .from("whatsapp_templates")
        .select(
          "id, template_name, language_code, category, approval_status, meta_template_id, last_synced_at"
        )
        .order("created_at", { ascending: false });

      if (templateError) {
        throw templateError;
      }

      setTemplates(data || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load templates."
      );
    } finally {
      setLoading(false);
    }
  }

  async function syncMetaStatus() {
    setSyncing(true);
    setSyncMessage("");
    setSyncError("");

    try {
      const response = await fetch(
        "/api/sync-whatsapp-templates",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      const result =
        (await response.json()) as SyncResponse;

      if (!response.ok || !result.success) {
        throw new Error(
          result.error ||
            "Unable to synchronize Meta template statuses."
        );
      }

      setSyncMessage(
        `Synchronization completed! Checked: ${result.totalChecked ?? 0}, Updated: ${result.updated ?? 0}, Unchanged: ${result.unchanged ?? 0}, Not found: ${result.notFound ?? 0}.`
      );

      await loadTemplates();
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : "Meta synchronization failed."
      );
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    loadTemplates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function getStatusStyle(status: string) {
    switch (status.toLowerCase()) {
      case "approved":
      case "active":
        return "bg-green-100 text-green-700";

      case "rejected":
        return "bg-red-100 text-red-700";

      case "pending":
      case "in_review":
        return "bg-yellow-100 text-yellow-700";

      default:
        return "bg-gray-100 text-gray-700";
    }
  }

  function formatLastSynced(value: string | null) {
    if (!value) {
      return "Never synced";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "Invalid date";
    }

    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    }).format(date);
  }

  const latestSyncTime = templates
    .map((template) => template.last_synced_at)
    .filter((value): value is string => Boolean(value))
    .sort(
      (a, b) =>
        new Date(b).getTime() - new Date(a).getTime()
    )[0] || null;

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/"
              className="mb-3 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft size={16} />
              Back to Dashboard
            </Link>

            <h1 className="text-2xl font-bold text-slate-900">
              WhatsApp Template Management
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage and monitor your Meta WhatsApp message templates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={syncMetaStatus}
              disabled={syncing || loading}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {syncing ? (
                <RefreshCw
                  size={16}
                  className="animate-spin"
                />
              ) : (
                <CloudSync size={16} />
              )}

              {syncing ? "Syncing Meta..." : "Sync Meta Status"}
            </button>

            <button
              onClick={loadTemplates}
              disabled={loading || syncing}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </div>
        </div>

        {/* Synchronization Success */}
        {syncMessage && (
          <div className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            <span>{syncMessage}</span>
          </div>
        )}

        {/* Synchronization Error */}
        {syncError && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <span>{syncError}</span>
          </div>
        )}

        {/* Last Synchronization */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-3">
            <CalendarClock
              size={22}
              className="text-blue-600"
            />

            <div>
              <h2 className="font-semibold text-slate-900">
                Last Meta Synchronization
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {latestSyncTime
                  ? formatLastSynced(latestSyncTime)
                  : "Never synced"}
              </p>

              <p className="mt-1 text-xs text-slate-400">
                Timezone: India Standard Time (IST)
              </p>
            </div>
          </div>
        </section>

        {/* Template Statistics */}
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-3">
              <FileText className="text-blue-600" size={22} />
              <span className="text-sm text-slate-500">
                Total Templates
              </span>
            </div>

            <p className="mt-3 text-3xl font-bold text-slate-900">
              {templates.length}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-3">
              <ShieldCheck className="text-green-600" size={22} />
              <span className="text-sm text-slate-500">
                Approved Templates
              </span>
            </div>

            <p className="mt-3 text-3xl font-bold text-slate-900">
              {
                templates.filter(
                  (item) =>
                    item.approval_status.toLowerCase() === "approved"
                ).length
              }
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-3">
              <Clock className="text-yellow-600" size={22} />
              <span className="text-sm text-slate-500">
                Pending Review
              </span>
            </div>

            <p className="mt-3 text-3xl font-bold text-slate-900">
              {
                templates.filter((item) =>
                  ["pending", "in_review"].includes(
                    item.approval_status.toLowerCase()
                  )
                ).length
              }
            </p>
          </div>
        </div>

        {/* Page Error */}
        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        {/* Templates Table */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 p-5">
            <h2 className="font-semibold text-slate-900">
              Registered WhatsApp Templates
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Template approval information is synchronized from Meta
              and stored in Supabase.
            </p>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Loading templates...
            </div>
          ) : templates.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No templates found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-5 py-4 font-medium">
                      Template Name
                    </th>

                    <th className="px-5 py-4 font-medium">
                      Category
                    </th>

                    <th className="px-5 py-4 font-medium">
                      Language
                    </th>

                    <th className="px-5 py-4 font-medium">
                      Meta Status
                    </th>

                    <th className="px-5 py-4 font-medium">
                      Meta Template ID
                    </th>

                    <th className="px-5 py-4 font-medium">
                      Last Synced
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {templates.map((template) => (
                    <tr key={template.id}>
                      <td className="px-5 py-4 font-medium text-slate-900">
                        {template.template_name}
                      </td>

                      <td className="px-5 py-4 capitalize text-slate-600">
                        {template.category}
                      </td>

                      <td className="px-5 py-4 uppercase text-slate-600">
                        {template.language_code}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(
                            template.approval_status
                          )}`}
                        >
                          {template.approval_status}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-slate-500">
                        {template.meta_template_id || "Not assigned"}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-slate-500">
                        {formatLastSynced(template.last_synced_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Delivery Safety */}
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
          <strong>Delivery safety:</strong> Template statuses are
          synchronized using the Meta API. Only genuinely approved
          templates can qualify for WhatsApp marketing delivery.
          Synchronization does not send messages or process the
          delivery queue.
        </div>
      </div>
    </main>
  );
}
