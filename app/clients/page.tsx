
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Client = {
  id: string;
  full_name: string;
  company_name: string | null;
  phone_e164: string;
  email: string | null;
  city: string | null;
  country: string;
  preferred_language: string;
  status: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type ClientForm = {
  full_name: string;
  company_name: string;
  phone_e164: string;
  email: string;
  city: string;
  country: string;
  preferred_language: string;
  notes: string;
};

const emptyForm: ClientForm = {
  full_name: "",
  company_name: "",
  phone_e164: "",
  email: "",
  city: "",
  country: "India",
  preferred_language: "English",
  notes: "",
};

export default function ClientsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [clients, setClients] = useState<Client[]>([]);
  const [form, setForm] = useState<ClientForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadClients = useCallback(async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from("clients")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setError(error.message);
      setClients([]);
    } else {
      setClients((data ?? []) as Client[]);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void loadClients();
  }, [loadClients]);

  function updateField(field: keyof ClientForm, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setError("");
    setSuccess("");
  }

  function editClient(client: Client) {
    setEditingId(client.id);
    setForm({
      full_name: client.full_name,
      company_name: client.company_name ?? "",
      phone_e164: client.phone_e164,
      email: client.email ?? "",
      city: client.city ?? "",
      country: client.country ?? "India",
      preferred_language: client.preferred_language ?? "English",
      notes: client.notes ?? "",
    });

    setError("");
    setSuccess("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    const phone = form.phone_e164.trim();

    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      setError("Enter a valid WhatsApp number with country code, e.g. +919876543210.");
      setSaving(false);
      return;
    }

    const clientData = {
      full_name: form.full_name.trim(),
      company_name: form.company_name.trim() || null,
      phone_e164: phone,
      email: form.email.trim() || null,
      city: form.city.trim() || null,
      country: form.country.trim() || "India",
      preferred_language: form.preferred_language,
      notes: form.notes.trim() || null,
      updated_at: new Date().toISOString(),
    };

    try {
      if (editingId) {
        const { error } = await supabase
          .from("clients")
          .update(clientData)
          .eq("id", editingId);

        if (error) throw error;
        setSuccess("Client updated successfully.");
      } else {
        const { error } = await supabase
          .from("clients")
          .insert({ ...clientData, status: "active" });

        if (error) throw error;
        setSuccess("Client added successfully.");
      }

      resetForm();
      await loadClients();
      setSuccess(editingId ? "Client updated successfully." : "Client added successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(client: Client) {
    const newStatus = client.status === "active" ? "inactive" : "active";

    if (!window.confirm(`Change ${client.full_name}'s status to ${newStatus}?`)) {
      return;
    }

    const { error } = await supabase
      .from("clients")
      .update({
        status: newStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", client.id);

    if (error) {
      setError(error.message);
      return;
    }

    setSuccess("Client status updated.");
    await loadClients();
  }

  const filteredClients = clients.filter((client) => {
    const query = search.toLowerCase();

    return (
      client.full_name.toLowerCase().includes(query) ||
      (client.company_name ?? "").toLowerCase().includes(query) ||
      client.phone_e164.toLowerCase().includes(query)
    );
  });

  const activeCount = clients.filter(
    (client) => client.status === "active"
  ).length;

  const inactiveCount = clients.length - activeCount;

  return (
    <main className="min-h-screen bg-slate-100 p-6 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">
              WhatsApp Contacts
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage the numbers that can receive your approved messages.
            </p>
          </div>

          <button
            onClick={resetForm}
            className="rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white"
          >
            + Add Contact
          </button>
        </header>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Contacts</p>
            <p className="mt-2 text-3xl font-bold">{clients.length}</p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Active Contacts</p>
            <p className="mt-2 text-3xl font-bold text-green-600">{activeCount}</p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Inactive Contacts</p>
            <p className="mt-2 text-3xl font-bold text-red-600">{inactiveCount}</p>
          </div>
        </section>

        <section className="rounded-xl bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-bold">
            {editingId ? "Edit Contact" : "Add New Contact"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium">
                  Client Name *
                </label>
                <input
                  required
                  value={form.full_name}
                  onChange={(e) => updateField("full_name", e.target.value)}
                  className="w-full rounded-lg border p-3"
                  placeholder="Enter client name"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Company Name
                </label>
                <input
                  value={form.company_name}
                  onChange={(e) => updateField("company_name", e.target.value)}
                  className="w-full rounded-lg border p-3"
                  placeholder="Enter company name"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  WhatsApp Number *
                </label>
                <input
                  required
                  type="tel"
                  value={form.phone_e164}
                  onChange={(e) => updateField("phone_e164", e.target.value)}
                  className="w-full rounded-lg border p-3"
                  placeholder="+919876543210"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Include country code.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Email
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  className="w-full rounded-lg border p-3"
                  placeholder="client@example.com"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">City</label>
                <input
                  value={form.city}
                  onChange={(e) => updateField("city", e.target.value)}
                  className="w-full rounded-lg border p-3"
                  placeholder="Enter city"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">Country</label>
                <input
                  value={form.country}
                  onChange={(e) => updateField("country", e.target.value)}
                  className="w-full rounded-lg border p-3"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Preferred Language
                </label>
                <select
                  value={form.preferred_language}
                  onChange={(e) => updateField("preferred_language", e.target.value)}
                  className="w-full rounded-lg border bg-white p-3"
                >
                  <option>English</option>
                  <option>Telugu</option>
                  <option>Hindi</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">Notes</label>
                <input
                  value={form.notes}
                  onChange={(e) => updateField("notes", e.target.value)}
                  className="w-full rounded-lg border p-3"
                  placeholder="Optional notes"
                />
              </div>
            </div>

            {error && (
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            )}

            {success && (
              <p className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
                {success}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-700 px-6 py-3 font-semibold text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : editingId ? "Update Contact" : "Save Contact"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border px-6 py-3"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="rounded-xl bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">All WhatsApp Contacts</h2>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, company or number..."
              className="w-full rounded-lg border p-3 sm:max-w-md"
            />
          </div>

          {loading ? (
            <p className="py-8 text-center text-slate-500">Loading contacts...</p>
          ) : filteredClients.length === 0 ? (
            <p className="py-8 text-center text-slate-500">No contacts found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-3">Client</th>
                    <th className="p-3">Company</th>
                    <th className="p-3">WhatsApp Number</th>
                    <th className="p-3">Language</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredClients.map((client) => (
                    <tr key={client.id} className="border-b">
                      <td className="p-3 font-semibold">{client.full_name}</td>
                      <td className="p-3">{client.company_name || "-"}</td>
                      <td className="p-3">{client.phone_e164}</td>
                      <td className="p-3">{client.preferred_language}</td>
                      <td className="p-3">
                        <span className={`rounded-full px-3 py-1 text-xs ${
                          client.status === "active"
                            ? "bg-green-100 text-green-700"
                            : "bg-red-100 text-red-700"
                        }`}>
                          {client.status}
                        </span>
                      </td>
                      <td className="p-3">
                        <div className="flex gap-2">
                          <button
                            onClick={() => editClient(client)}
                            className="rounded-md bg-blue-50 px-3 py-2 text-blue-700"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => toggleStatus(client)}
                            className="rounded-md bg-slate-100 px-3 py-2"
                          >
                            {client.status === "active" ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
