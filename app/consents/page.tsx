
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  createClient,
} from "@/lib/supabase/client";
import {
  ArrowLeft,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Users,
  XCircle,
} from "lucide-react";

type ClientRecord = {
  id: string;
  full_name: string;
  phone_e164: string;
  status: string;
};

type ConsentRecord = {
  id: string;
  client_id: string;
  status: "opted_in" | "opted_out";
  consent_source: string | null;
  evidence_reference: string | null;
  consented_at: string | null;
  revoked_at: string | null;
  created_at: string;
};

type ClientWithConsent = ClientRecord & {
  consent: ConsentRecord | null;
};

export default function ConsentManagementPage() {
  const supabase = useMemo(() => createClient(), []);

  const [clients, setClients] = useState<ClientWithConsent[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: clientRows,
        error: clientError,
      } = await supabase
        .from("clients")
        .select("id, full_name, phone_e164, status")
        .order("created_at", { ascending: false });

      if (clientError) throw clientError;

      const clientIds = (clientRows ?? []).map(
        (client: ClientRecord) => client.id
      );

      if (clientIds.length === 0) {
        setClients([]);
        return;
      }

      const {
        data: consentRows,
        error: consentError,
      } = await supabase
        .from("consents")
        .select(
          "id, client_id, status, consent_source, evidence_reference, consented_at, revoked_at, created_at"
        )
        .in("client_id", clientIds)
        .eq("channel", "whatsapp")
        .eq("purpose", "marketing")
        .order("created_at", { ascending: false });

      if (consentError) throw consentError;

      const latestConsent = new Map<string, ConsentRecord>();

      for (const record of (consentRows ?? []) as ConsentRecord[]) {
        if (!latestConsent.has(record.client_id)) {
          latestConsent.set(record.client_id, record);
        }
      }

      const combined: ClientWithConsent[] = (
        clientRows ?? []
      ).map((client: ClientRecord) => ({
        ...client,
        consent: latestConsent.get(client.id) ?? null,
      }));

      setClients(combined);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load consent records."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function recordConsent(
    client: ClientWithConsent,
    status: "opted_in" | "opted_out"
  ) {
    setError("");
    setSuccess("");

    const isOptIn = status === "opted_in";

    const source = window.prompt(
      isOptIn
        ? "Where did this client explicitly give WhatsApp marketing permission? Example: Website form, signed form, or recorded verbal permission."
        : "Where was this opt-out request received? Example: WhatsApp message or customer request.",
      isOptIn ? "" : "Customer opt-out request"
    );

    if (source === null) return;

    if (!source.trim()) {
      setError("Please enter the consent source.");
      return;
    }

    let evidenceReference: string | null = null;

    if (isOptIn) {
      evidenceReference = window.prompt(
        "Optional: Enter an evidence reference, such as a form submission ID or record reference. Do not enter passwords or sensitive information.",
        ""
      );

      if (evidenceReference === null) return;

      const confirmed = window.confirm(
        `Confirm that ${client.full_name} has explicitly agreed to receive WhatsApp marketing messages from AutoDigiX?`
      );

      if (!confirmed) return;
    } else {
      const confirmed = window.confirm(
        `Record ${client.full_name} as opted out of WhatsApp marketing?`
      );

      if (!confirmed) return;
    }

    setSavingId(client.id);

    try {
      const now = new Date().toISOString();

      const { error: insertError } = await supabase
        .from("consents")
        .insert({
          client_id: client.id,
          channel: "whatsapp",
          purpose: "marketing",
          status,
          consent_source: source.trim(),
          evidence_reference:
            evidenceReference?.trim() || null,
          consented_at: isOptIn ? now : null,
          revoked_at: isOptIn ? null : now,
        });

      if (insertError) throw insertError;

      setSuccess(
        isOptIn
          ? `WhatsApp marketing opt-in recorded for ${client.full_name}.`
          : `WhatsApp marketing opt-out recorded for ${client.full_name}.`
      );

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save the consent record."
      );
    } finally {
      setSavingId("");
    }
  }

  const filteredClients = clients.filter((client) =>
    `${client.full_name} ${client.phone_e164}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const optedIn = clients.filter(
    (client) => client.consent?.status === "opted_in"
  ).length;

  const optedOut = clients.filter(
    (client) => client.consent?.status === "opted_out"
  ).length;

  const noConsent = clients.length - optedIn - optedOut;

  function formatDate(value: string | null) {
    if (!value) return "—";

    return new Date(value).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <main className="min-h-screen bg-[#f5f7fb] p-4 text-slate-800 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <a
              href="/"
              className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-700"
            >
              <ArrowLeft size={16} />
              Back to Dashboard
            </a>

            <h1 className="text-2xl font-bold text-slate-900">
              WhatsApp Consent Management
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Manage marketing permission records for your AutoDigiX clients.
            </p>
          </div>

          <button
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck
              size={22}
              className="mt-0.5 shrink-0 text-amber-700"
            />
            <div>
              <h2 className="font-bold text-amber-900">
                Record genuine customer permission
              </h2>
              <p className="mt-1 text-sm leading-6 text-amber-800">
                Only record opted-in when the customer has explicitly
                agreed to receive WhatsApp marketing messages. Adding
                a phone number or approving a campaign does not count
                as marketing consent.
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {success && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            {success}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Total Clients</p>
              <Users size={20} className="text-slate-500" />
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {clients.length}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">Opted In</p>
            <p className="mt-3 text-3xl font-bold text-emerald-600">
              {optedIn}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">Opted Out</p>
            <p className="mt-3 text-3xl font-bold text-red-600">
              {optedOut}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">No Consent</p>
            <p className="mt-3 text-3xl font-bold text-amber-600">
              {noConsent}
            </p>
          </div>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold text-slate-900">
                Client Consent Records
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                The latest consent record determines each client's current status.
              </p>
            </div>

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name or phone..."
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 sm:max-w-xs"
            />
          </div>

          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Loading clients and consent records...
            </div>
          ) : filteredClients.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">
              No clients found.
            </div>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[850px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-xs text-slate-500">
                    <th className="px-3 py-3 font-semibold">Client</th>
                    <th className="px-3 py-3 font-semibold">Consent</th>
                    <th className="px-3 py-3 font-semibold">Source</th>
                    <th className="px-3 py-3 font-semibold">Recorded Date</th>
                    <th className="px-3 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredClients.map((client) => {
                    const status = client.consent?.status ?? "none";
                    const saving = savingId === client.id;

                    return (
                      <tr
                        key={client.id}
                        className="border-b border-slate-50"
                      >
                        <td className="px-3 py-4">
                          <p className="text-sm font-semibold text-slate-800">
                            {client.full_name}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {client.phone_e164}
                          </p>
                        </td>

                        <td className="px-3 py-4">
                          {status === "opted_in" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 size={14} />
                              Opted In
                            </span>
                          ) : status === "opted_out" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700">
                              <XCircle size={14} />
                              Opted Out
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700">
                              No Consent
                            </span>
                          )}
                        </td>

                        <td className="max-w-[180px] px-3 py-4 text-sm text-slate-600">
                          {client.consent?.consent_source || "—"}
                        </td>

                        <td className="px-3 py-4 text-xs text-slate-500">
                          {formatDate(
                            client.consent?.consented_at ||
                              client.consent?.revoked_at ||
                              client.consent?.created_at ||
                              null
                          )}
                        </td>

                        <td className="px-3 py-4">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() =>
                                void recordConsent(client, "opted_in")
                              }
                              disabled={saving || client.status !== "active"}
                              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {saving ? "Saving..." : "Record Opt-in"}
                            </button>

                            <button
                              onClick={() =>
                                void recordConsent(client, "opted_out")
                              }
                              disabled={saving}
                              className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40"
                            >
                              Opt Out
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="text-xs leading-5 text-slate-500">
          Consent records are added as new history entries. Previous records
          are not deleted. Opting out records a new withdrawal entry.
          This page does not send WhatsApp messages or automatically enable
          campaign delivery.
        </p>
      </div>
    </main>
  );
}
