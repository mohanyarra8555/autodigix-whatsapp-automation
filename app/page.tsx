"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/client";
import {
  LayoutDashboard,
  Users,
  MessageSquare,
  CalendarDays,
  Sparkles,
  ClipboardCheck,
  History,
  BarChart3,
  Settings,
  Search,
  Bell,
  Plus,
  Clock3,
  CheckCircle2,
  Menu,
  X,
  Upload,
  Trash2,
  FileSpreadsheet,
  UserPlus,
  AlertCircle,
  Eye,
  RefreshCw,
  ShieldCheck,
  Pencil,
  FileText,
} from "lucide-react";

type Contact = {
  id: string;
  phone: string;
  name: string;
};

type ContactInput = {
  phone: unknown;
  name?: unknown;
};

type CampaignResult = {
  success?: boolean;
  campaign_id?: string;
  message_version_id?: string;
  approval_id?: string;
  selected_clients?: number;
  eligible_clients?: number;
  skipped_clients?: number;
  campaign_status?: string;
  approval_status?: string;
  error?: string;
};

type ReviewAction = "approve" | "reject";

type ReviewApiResult = {
  success?: boolean;
  message?: string;
  error?: string;
  whatsappSent?: boolean;
};

type CampaignRecord = {
  id: string;
  campaign_name: string;
  campaign_type: string;
  festival_name: string | null;
  status: string;
  created_at: string;
  scheduled_at: string | null;
  message_version_id: string | null;
  message_body: string;
  language: string;
  version_number: number | null;
  approval_id: string | null;
  approval_status: string;
  queued_recipients: number;
};

type EditMessageApiResult = {
  success?: boolean;
  message?: string;
  error?: string;
  result?: {
    new_message_version_id?: string;
    new_approval_id?: string;
    new_version_number?: number;
  };
};

const navigation = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Clients", icon: Users },
  { name: "Message Generator", icon: Sparkles },
  { name: "Campaigns", icon: MessageSquare },
  { name: "Festival Calendar", icon: CalendarDays },
  { name: "15-Day Scheduler", icon: Clock3 },
  { name: "Approvals", icon: ClipboardCheck },
  { name: "Message History", icon: History },
  { name: "Reports", icon: BarChart3 },
  { name: "WhatsApp Templates", icon: FileText },
  { name: "Settings", icon: Settings },
];

function normalizePhone(value: unknown): string | null {
  let phone = String(value ?? "").trim();

  if (!phone) return null;

  phone = phone.replace(/[^\d+]/g, "");

  if (phone.startsWith("00")) {
    phone = `+${phone.slice(2)}`;
  }

  if (/^\d{10}$/.test(phone)) {
    phone = `+91${phone}`;
  } else if (/^91\d{10}$/.test(phone)) {
    phone = `+${phone}`;
  } else if (!phone.startsWith("+")) {
    return null;
  }

  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}

function getCampaignType(value: string): "follow_up" | "festival" {
  return value === "Festival Greeting" ? "festival" : "follow_up";
}

function createCampaignName(type: string): string {
  const date = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return `${type} - ${date}`;
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStatusClasses(status: string): string {
  switch (status) {
    case "approved":
      return "bg-emerald-50 text-emerald-700";
    case "pending":
    case "pending_approval":
      return "bg-amber-50 text-amber-700";
    case "rejected":
    case "cancelled":
      return "bg-red-50 text-red-700";
    case "completed":
      return "bg-blue-50 text-blue-700";
    case "paused":
      return "bg-slate-100 text-slate-600";
    default:
      return "bg-slate-100 text-slate-600";
  }
}

function formatStatus(status: string): string {
  return status
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function Dashboard() {
  const supabase = useMemo(() => createClient(), []);

  const [activePage, setActivePage] = useState("Dashboard");
  const [mobileMenu, setMobileMenu] = useState(false);

  // Contact management
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [manualPhone, setManualPhone] = useState("");
  const [manualName, setManualName] = useState("");
  const [contactError, setContactError] = useState("");
  const [contactSuccess, setContactSuccess] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [fileName, setFileName] = useState("");
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [savingContacts, setSavingContacts] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // AI message generator
  const [campaignType, setCampaignType] = useState("General Promotion");
  const [messageLanguage, setMessageLanguage] = useState("English");
  const [targetAudience, setTargetAudience] = useState("Business owners");
  const [messageServices, setMessageServices] = useState(
    "Custom Software, Websites, CRMs, Mobile Apps, Landing Pages, Billing & POS"
  );
  const [messageInstructions, setMessageInstructions] = useState("");
  const [generatedMessage, setGeneratedMessage] = useState("");
  const [generatingMessage, setGeneratingMessage] = useState(false);
  const [messageError, setMessageError] = useState("");
  const [savingCampaign, setSavingCampaign] = useState(false);
  const [campaignStatus, setCampaignStatus] = useState("");

  // Campaign management
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(true);
  const [campaignLoadError, setCampaignLoadError] = useState("");
  const [campaignSearch, setCampaignSearch] = useState("");
  const [selectedCampaign, setSelectedCampaign] =
    useState<CampaignRecord | null>(null);

  // Campaign message editing
  const [editingCampaignId, setEditingCampaignId] = useState("");
  const [editMessageBody, setEditMessageBody] = useState("");
  const [editMessageLanguage, setEditMessageLanguage] = useState("English");
  const [savingEditedMessage, setSavingEditedMessage] = useState(false);
  const [editMessageError, setEditMessageError] = useState("");
  const [editMessageSuccess, setEditMessageSuccess] = useState("");

  // Campaign approval management
  const [reviewingCampaignId, setReviewingCampaignId] = useState("");
  const [approvalError, setApprovalError] = useState("");
  const [approvalSuccess, setApprovalSuccess] = useState("");

  // Load contacts from Supabase
  const loadContacts = useCallback(async () => {
    setLoadingContacts(true);
    setContactError("");

    const { data, error } = await supabase
      .from("clients")
      .select("id, full_name, phone_e164")
      .order("created_at", { ascending: false });

    if (error) {
      setContactError(`Unable to load contacts: ${error.message}`);
      setContacts([]);
      setLoadingContacts(false);
      return;
    }

    const loadedContacts: Contact[] = (data ?? []).map((row: any) => ({
      id: row.id,
      phone: row.phone_e164,
      name: row.full_name === row.phone_e164 ? "" : row.full_name,
    }));

    setContacts(loadedContacts);
    setSelectedContactIds([]);
    setLoadingContacts(false);
  }, [supabase]);

  // Load campaigns and their related messages, approvals and queue records
  const loadCampaigns = useCallback(async () => {
    setLoadingCampaigns(true);
    setCampaignLoadError("");

    try {
      const { data: campaignRows, error: campaignError } = await supabase
        .from("campaigns")
        .select(
          "id, campaign_name, campaign_type, festival_name, status, created_at, scheduled_at"
        )
        .order("created_at", { ascending: false });

      if (campaignError) throw campaignError;

      const campaignIds = (campaignRows ?? []).map(
        (campaign: any) => campaign.id
      );

      if (campaignIds.length === 0) {
        setCampaigns([]);
        setLoadingCampaigns(false);
        return;
      }

      const [
        { data: versions, error: versionError },
        { data: approvals, error: approvalError },
        { data: queueRows, error: queueError },
      ] = await Promise.all([
        supabase
          .from("message_versions")
          .select(
            "id, campaign_id, message_body, language, version_number, created_at"
          )
          .in("campaign_id", campaignIds)
          .order("version_number", { ascending: false }),

        supabase
          .from("message_approvals")
          .select(
            "id, campaign_id, message_version_id, approval_status, approved_at"
          )
          .in("campaign_id", campaignIds),

        supabase
          .from("message_queue")
          .select("id, campaign_id, status")
          .in("campaign_id", campaignIds),
      ]);

      if (versionError) throw versionError;
      if (approvalError) throw approvalError;
      if (queueError) throw queueError;

      const loadedCampaigns: CampaignRecord[] = (campaignRows ?? []).map(
        (campaign: any) => {
          const campaignVersions = (versions ?? [])
            .filter(
              (version: any) => version.campaign_id === campaign.id
            )
            .sort(
              (a: any, b: any) =>
                (b.version_number ?? 0) - (a.version_number ?? 0)
            );

          const latestVersion = campaignVersions[0];

          const campaignApproval = (approvals ?? []).find(
            (approval: any) =>
              approval.campaign_id === campaign.id &&
              (!latestVersion ||
                approval.message_version_id === latestVersion.id)
          );

          const recipientCount = (queueRows ?? []).filter(
            (queue: any) =>
              queue.campaign_id === campaign.id &&
              queue.status !== "cancelled" &&
              queue.status !== "skipped"
          ).length;

          return {
            id: campaign.id,
            campaign_name: campaign.campaign_name,
            campaign_type: campaign.campaign_type,
            festival_name: campaign.festival_name,
            status: campaign.status,
            created_at: campaign.created_at,
            scheduled_at: campaign.scheduled_at,
            message_version_id: latestVersion?.id ?? null,
            message_body: latestVersion?.message_body ?? "",
            language: latestVersion?.language ?? "English",
            version_number: latestVersion?.version_number ?? null,
            approval_id: campaignApproval?.id ?? null,
            approval_status: campaignApproval?.approval_status ?? "not_created",
            queued_recipients: recipientCount,
          };
        }
      );

      setCampaigns(loadedCampaigns);
    } catch (error) {
      setCampaignLoadError(
        error instanceof Error
          ? error.message
          : "Unable to load campaigns."
      );
    } finally {
      setLoadingCampaigns(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadContacts();
    void loadCampaigns();
  }, [loadContacts, loadCampaigns]);

  // Securely approve or reject a campaign through the server API.
  // This action only updates review records. It never sends WhatsApp messages.
  async function handleCampaignReview(
    campaign: CampaignRecord,
    action: ReviewAction
  ) {
    setApprovalError("");
    setApprovalSuccess("");

    if (
      campaign.status !== "pending_approval" ||
      campaign.approval_status !== "pending"
    ) {
      setApprovalError(
        "This campaign is no longer pending approval. Refresh the campaign list."
      );
      return;
    }

    if (!campaign.approval_id || !campaign.message_version_id) {
      setApprovalError(
        "The approval record or message version is missing. This campaign cannot be reviewed."
      );
      return;
    }

    if (action === "reject") {
      const confirmed = window.confirm(
        `Are you sure you want to reject "${campaign.campaign_name}"? The campaign will be marked as cancelled.`
      );

      if (!confirmed) return;
    }

    setReviewingCampaignId(campaign.id);

    try {
      const response = await fetch("/api/review-campaign-approval", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          campaignId: campaign.id,
          approvalId: campaign.approval_id,
          messageVersionId: campaign.message_version_id,
          action,
        }),
      });

      const result = (await response.json()) as ReviewApiResult;

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to update the campaign approval."
        );
      }

      setApprovalSuccess(
        result.message ||
          (action === "approve"
            ? "Campaign approved successfully."
            : "Campaign rejected successfully.")
      );

      if (selectedCampaign?.id === campaign.id) {
        setSelectedCampaign(null);
        setEditingCampaignId("");
      }

      await loadCampaigns();
    } catch (error) {
      setApprovalError(
        error instanceof Error
          ? error.message
          : "An unexpected error occurred while reviewing the campaign."
      );
    } finally {
      setReviewingCampaignId("");
    }
  }

  // Start editing the currently selected campaign message
  function handleStartEditingMessage() {
    if (!selectedCampaign) return;

    setEditMessageBody(selectedCampaign.message_body);
    setEditMessageLanguage(selectedCampaign.language || "English");
    setEditMessageError("");
    setEditMessageSuccess("");
    setEditingCampaignId(selectedCampaign.id);
  }

  // Cancel editing without saving any changes
  function handleCancelEditingMessage() {
    setEditingCampaignId("");
    setEditMessageBody("");
    setEditMessageLanguage("English");
    setEditMessageError("");
    setEditMessageSuccess("");
  }

  // Save edited message as a new version.
  // The API creates a new pending approval. It does not send WhatsApp messages.
  async function handleSaveEditedMessage() {
    if (!selectedCampaign) return;

    if (!editMessageBody.trim()) {
      setEditMessageError("Message cannot be empty.");
      return;
    }

    if (
      selectedCampaign.status !== "pending_approval" ||
      selectedCampaign.approval_status !== "pending"
    ) {
      setEditMessageError(
        "Only campaigns that are waiting for approval can be edited."
      );
      return;
    }

    setSavingEditedMessage(true);
    setEditMessageError("");
    setEditMessageSuccess("");

    try {
      const response = await fetch("/api/edit-campaign-message", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          campaignId: selectedCampaign.id,
          messageBody: editMessageBody.trim(),
          language: editMessageLanguage,
          aiProvider: "Manual Edit",
          aiModel: "Admin Campaign Editor",
        }),
      });

      const result = (await response.json()) as EditMessageApiResult;

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to save the edited message."
        );
      }

      const details = result.result;

      setSelectedCampaign({
        ...selectedCampaign,
        message_body: editMessageBody.trim(),
        language: editMessageLanguage,
        message_version_id:
          details?.new_message_version_id ??
          selectedCampaign.message_version_id,
        approval_id:
          details?.new_approval_id ?? selectedCampaign.approval_id,
        version_number:
          details?.new_version_number ??
          (selectedCampaign.version_number ?? 1) + 1,
        approval_status: "pending",
        status: "pending_approval",
      });

      setEditingCampaignId("");
      setEditMessageBody("");
      setEditMessageLanguage("English");
      setEditMessageSuccess(
        "New message version saved. It is waiting for approval again. No WhatsApp messages have been sent."
      );

      await loadCampaigns();
    } catch (error) {
      setEditMessageError(
        error instanceof Error
          ? error.message
          : "Unable to save the edited message."
      );
    } finally {
      setSavingEditedMessage(false);
    }
  }

  // Generate message using Gemini
  async function generateMessage(instructions: string) {
    const response = await fetch("/api/generate-message", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        campaignType,
        businessName: "Autodigix",
        services: messageServices,
        targetAudience,
        language: messageLanguage,
        instructions,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Unable to generate the message.");
    }

    if (!result.message || typeof result.message !== "string") {
      throw new Error("The AI response did not contain a message.");
    }

    return result.message as string;
  }

  // Save a campaign as pending approval.
  // This does not send any WhatsApp message.
  async function createCampaignForApproval(
    message: string,
    clientIds: string[]
  ): Promise<CampaignResult> {
    if (!message.trim()) {
      throw new Error("Campaign message cannot be empty.");
    }

    if (clientIds.length === 0) {
      throw new Error("Select at least one contact for this campaign.");
    }

    const response = await fetch("/api/create-campaign", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        campaignName: createCampaignName(campaignType),
        campaignType: getCampaignType(campaignType),
        festivalName:
          campaignType === "Festival Greeting" ? "Festival Greeting" : null,
        messageBody: message.trim(),
        language: messageLanguage,
        aiProvider: "Gemini",
        aiModel: "Gemini",
        clientIds,
      }),
    });

    const result = (await response.json()) as CampaignResult;

    if (!response.ok || !result.success) {
      throw new Error(
        result.error || "Unable to save the campaign for approval."
      );
    }

    return result;
  }

  // Add contacts to Supabase.
  // Generate a message and save a pending campaign for the new batch.
  // No WhatsApp preview or client message is sent here.
  async function addContacts(rows: ContactInput[]) {
    setContactError("");
    setContactSuccess("");
    setCampaignStatus("");
    setMessageError("");

    let invalid = 0;
    let duplicates = 0;

    const existing = new Set(contacts.map((contact) => contact.phone));
    const newContacts: { phone: string; name: string }[] = [];

    for (const row of rows) {
      const phone = normalizePhone(row.phone);

      if (!phone) {
        invalid++;
        continue;
      }

      if (existing.has(phone)) {
        duplicates++;
        continue;
      }

      existing.add(phone);

      newContacts.push({
        phone,
        name: String(row.name ?? "").trim(),
      });
    }

    if (newContacts.length === 0) {
      setContactError(
        invalid > 0
          ? `${invalid} invalid number(s) skipped. No new contacts were added.`
          : ""
      );

      setContactSuccess(
        duplicates > 0
          ? `All ${duplicates} number(s) were already in your contacts.`
          : ""
      );

      return;
    }

    setSavingContacts(true);

    try {
      const records = newContacts.map((contact) => ({
        full_name: contact.name || contact.phone,
        phone_e164: contact.phone,
        country: "India",
        preferred_language: "English",
        status: "active",
        company_name: null,
        email: null,
        city: null,
        notes: null,
      }));

      const { data: insertedContacts, error } = await supabase
        .from("clients")
        .insert(records)
        .select("id");

      if (error) throw error;

      const newClientIds = (insertedContacts ?? []).map(
        (contact: { id: string }) => contact.id
      );

      await loadContacts();

      setSelectedContactIds(newClientIds);

      setContactSuccess(
        `${newClientIds.length} contact(s) saved. ${duplicates} duplicate(s) skipped.`
      );

      if (invalid > 0) {
        setContactError(`${invalid} invalid number(s) were skipped.`);
      }

      if (newClientIds.length > 0) {
        try {
          setGeneratingMessage(true);
          setCampaignStatus(
            "Generating a campaign message for the new contacts..."
          );

          const automaticInstructions = [
            messageInstructions.trim(),
            `This campaign is for a newly added batch of ${newClientIds.length} contacts.`,
            "Create a suitable WhatsApp marketing message for this batch.",
            "Do not include phone numbers in the message.",
            "Return only the final WhatsApp message.",
          ]
            .filter(Boolean)
            .join("\n\n");

          const automaticMessage = await generateMessage(
            automaticInstructions
          );

          setGeneratedMessage(automaticMessage);

          setCampaignStatus(
            "Message generated. Saving campaign for admin approval..."
          );

          setSavingCampaign(true);

          const result = await createCampaignForApproval(
            automaticMessage,
            newClientIds
          );

          setCampaignStatus(
            `Campaign saved for approval. ${result.selected_clients ?? newClientIds.length} selected contact(s), ${result.eligible_clients ?? 0} eligible contact(s), ${result.skipped_clients ?? 0} skipped. No WhatsApp messages have been sent.`
          );

          await loadCampaigns();
        } catch (campaignError) {
          setCampaignStatus("");

          setMessageError(
            campaignError instanceof Error
              ? `Contacts were saved, but campaign creation failed: ${campaignError.message}`
              : "Contacts were saved, but campaign creation failed."
          );
        } finally {
          setGeneratingMessage(false);
          setSavingCampaign(false);
        }
      }
    } catch (error) {
      setContactError(
        error instanceof Error
          ? error.message
          : "Unable to save contacts."
      );
    } finally {
      setSavingContacts(false);
    }
  }

  // Add one contact manually
  async function handleManualAdd() {
    setContactError("");
    setContactSuccess("");

    const phone = normalizePhone(manualPhone);

    if (!phone) {
      setContactError(
        "Enter a valid phone number with country code, or a 10-digit Indian number."
      );
      return;
    }

    if (contacts.some((contact) => contact.phone === phone)) {
      setContactError("This phone number already exists.");
      return;
    }

    await addContacts([
      {
        phone,
        name: manualName.trim(),
      },
    ]);

    setManualPhone("");
    setManualName("");
  }

  // Excel and CSV upload
  async function handleFileUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    setContactError("");
    setContactSuccess("");
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];

      const rows = XLSX.utils.sheet_to_json(sheet, {
        header: 1,
        defval: "",
      }) as unknown[][];

      if (rows.length === 0) {
        setContactError("The uploaded file is empty.");
        return;
      }

      const firstRow = rows[0].map((cell) =>
        String(cell).trim().toLowerCase()
      );

      const phoneHeaders = [
        "phone",
        "mobile",
        "mobile number",
        "phone number",
        "whatsapp",
        "whatsapp number",
        "contact",
      ];

      const nameHeaders = ["name", "full name", "customer name"];

      const phoneColumn = firstRow.findIndex((header) =>
        phoneHeaders.includes(header)
      );

      const nameColumn = firstRow.findIndex((header) =>
        nameHeaders.includes(header)
      );

      const hasHeader = phoneColumn !== -1;
      const actualPhoneColumn = hasHeader ? phoneColumn : 0;
      const dataRows = hasHeader ? rows.slice(1) : rows;

      const parsed: ContactInput[] = dataRows.map((row) => ({
        phone: row[actualPhoneColumn],
        name: nameColumn >= 0 ? row[nameColumn] : "",
      }));

      await addContacts(parsed);
    } catch {
      setContactError(
        "Unable to read this file. Please upload a valid Excel or CSV file."
      );
    } finally {
      event.target.value = "";
    }
  }

  // Delete one contact
  async function removeContact(id: string) {
    if (!window.confirm("Permanently delete this contact?")) return;

    setContactError("");
    setContactSuccess("");

    const { error } = await supabase
      .from("clients")
      .delete()
      .eq("id", id);

    if (error) {
      setContactError(`Unable to remove contact: ${error.message}`);
      return;
    }

    setContacts((previous) =>
      previous.filter((contact) => contact.id !== id)
    );

    setSelectedContactIds((previous) =>
      previous.filter((selectedId) => selectedId !== id)
    );

    setContactSuccess("Contact removed successfully.");
  }

  // Select and deselect contacts
  function toggleContactSelection(id: string) {
    setSelectedContactIds((previous) =>
      previous.includes(id)
        ? previous.filter((selectedId) => selectedId !== id)
        : [...previous, id]
    );
  }

  const filteredContacts = contacts.filter((contact) =>
    `${contact.name} ${contact.phone}`
      .toLowerCase()
      .includes(searchTerm.toLowerCase())
  );

  const allVisibleSelected =
    filteredContacts.length > 0 &&
    filteredContacts.every((contact) =>
      selectedContactIds.includes(contact.id)
    );

  function toggleSelectAll() {
    if (allVisibleSelected) {
      setSelectedContactIds((previous) =>
        previous.filter(
          (id) => !filteredContacts.some((contact) => contact.id === id)
        )
      );
    } else {
      setSelectedContactIds((previous) => [
        ...new Set([
          ...previous,
          ...filteredContacts.map((contact) => contact.id),
        ]),
      ]);
    }
  }

  // Delete selected contacts
  async function deleteSelectedContacts() {
    if (selectedContactIds.length === 0) return;

    if (
      !window.confirm(
        `Delete ${selectedContactIds.length} selected contact(s)?`
      )
    ) {
      return;
    }

    setContactError("");
    setContactSuccess("");
    setSavingContacts(true);

    try {
      const { error } = await supabase
        .from("clients")
        .delete()
        .in("id", selectedContactIds);

      if (error) throw error;

      setContacts((previous) =>
        previous.filter(
          (contact) => !selectedContactIds.includes(contact.id)
        )
      );

      setSelectedContactIds([]);
      setContactSuccess("Selected contacts deleted successfully.");
    } catch (error) {
      setContactError(
        error instanceof Error
          ? error.message
          : "Unable to delete selected contacts."
      );
    } finally {
      setSavingContacts(false);
    }
  }

  // Delete all contacts currently loaded
  async function clearContacts() {
    if (contacts.length === 0) return;

    if (
      !window.confirm(
        `Delete all ${contacts.length} contacts from the clients database? This cannot be undone.`
      )
    ) {
      return;
    }

    setContactError("");
    setContactSuccess("");
    setSavingContacts(true);

    try {
      const allIds = contacts.map((contact) => contact.id);

      const { error } = await supabase
        .from("clients")
        .delete()
        .in("id", allIds);

      if (error) throw error;

      setContacts([]);
      setSelectedContactIds([]);
      setFileName("");
      setContactSuccess("All contacts deleted successfully.");
    } catch (error) {
      setContactError(
        error instanceof Error
          ? error.message
          : "Unable to delete all contacts."
      );
    } finally {
      setSavingContacts(false);
    }
  }

  // Generate a message manually
  async function handleGenerateMessage() {
    setMessageError("");
    setCampaignStatus("");
    setGeneratingMessage(true);

    try {
      const message = await generateMessage(messageInstructions);
      setGeneratedMessage(message);
    } catch (error) {
      setMessageError(
        error instanceof Error
          ? error.message
          : "Something went wrong while generating the message."
      );
    } finally {
      setGeneratingMessage(false);
    }
  }

  // Save the generated message as a pending campaign
  async function handleSaveCampaign() {
    if (!generatedMessage.trim()) {
      setMessageError("Generate or enter a message before saving.");
      return;
    }

    if (selectedContactIds.length === 0) {
      setMessageError(
        "Select contacts in the Clients section before saving this campaign."
      );
      return;
    }

    setMessageError("");
    setCampaignStatus("");
    setSavingCampaign(true);

    try {
      const result = await createCampaignForApproval(
        generatedMessage,
        selectedContactIds
      );

      setCampaignStatus(
        `Campaign saved successfully. ${result.selected_clients ?? selectedContactIds.length} selected contact(s), ${result.eligible_clients ?? 0} eligible contact(s), ${result.skipped_clients ?? 0} skipped. Campaign status: Pending Approval. No WhatsApp messages have been sent.`
      );

      await loadCampaigns();
    } catch (error) {
      setMessageError(
        error instanceof Error
          ? error.message
          : "Unable to save the campaign."
      );
    } finally {
      setSavingCampaign(false);
    }
  }

  const pendingCampaigns = campaigns.filter(
    (campaign) =>
      campaign.approval_status === "pending" ||
      campaign.status === "pending_approval"
  );

  const filteredCampaigns = campaigns.filter((campaign) =>
    `${campaign.campaign_name} ${campaign.campaign_type} ${campaign.status}`
      .toLowerCase()
      .includes(campaignSearch.toLowerCase())
  );
    const campaignCards = (items: CampaignRecord[]) => (
    <div className="space-y-4">
      {items.map((campaign) => {
        const canReview =
          campaign.status === "pending_approval" &&
          campaign.approval_status === "pending" &&
          Boolean(campaign.approval_id) &&
          Boolean(campaign.message_version_id);

        const isReviewing = reviewingCampaignId === campaign.id;

        return (
          <div
            key={campaign.id}
            className="rounded-2xl border border-slate-200 bg-white p-5"
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-slate-900">
                    {campaign.campaign_name}
                  </h3>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusClasses(
                      campaign.status
                    )}`}
                  >
                    {formatStatus(campaign.status)}
                  </span>
                </div>

                <p className="mt-2 text-xs text-slate-500">
                  Created {formatDate(campaign.created_at)}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-600">
                    {formatStatus(campaign.campaign_type)}
                  </span>

                  <span
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${getStatusClasses(
                      campaign.approval_status
                    )}`}
                  >
                    Approval: {formatStatus(campaign.approval_status)}
                  </span>
                </div>
              </div>

              <button
                onClick={() => {
                  setSelectedCampaign(campaign);
                  setEditingCampaignId("");
                  setEditMessageError("");
                  setEditMessageSuccess("");
                }}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Eye size={16} />
                View Message
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Queued recipients</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {campaign.queued_recipients}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Language</p>
                <p className="mt-1 text-sm font-semibold text-slate-800">
                  {campaign.language}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Message version</p>
                <p className="mt-1 text-sm font-semibold text-slate-800">
                  {campaign.version_number
                    ? `Version ${campaign.version_number}`
                    : "Not available"}
                </p>
              </div>
            </div>

            {canReview && (
              <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
                <button
                  onClick={() =>
                    void handleCampaignReview(campaign, "approve")
                  }
                  disabled={Boolean(reviewingCampaignId)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isReviewing ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <CheckCircle2 size={17} />
                  )}
                  {isReviewing ? "Processing..." : "Approve Campaign"}
                </button>

                <button
                  onClick={() =>
                    void handleCampaignReview(campaign, "reject")
                  }
                  disabled={Boolean(reviewingCampaignId)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 px-5 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <X size={17} />
                  Reject Campaign
                </button>

                <p className="text-xs leading-5 text-slate-500 sm:ml-auto">
                  Review only. No WhatsApp messages will be sent.
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-800">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:translate-x-0 ${
          mobileMenu ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 items-center justify-between border-b border-slate-100 px-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              autodigix<span className="text-blue-600">.</span>
            </h1>
            <p className="text-xs text-slate-500">WhatsApp Automation</p>
          </div>
          <button
            className="rounded-lg p-2 hover:bg-slate-100 lg:hidden"
            onClick={() => setMobileMenu(false)}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-4">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.name;

            return (
              <button
                key={item.name}
                onClick={() => {
                  setActivePage(item.name);
                  setMobileMenu(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium transition ${
                  active
                    ? "bg-blue-600 text-white shadow-md shadow-blue-100"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon size={18} />
                {item.name}
                {item.name === "Approvals" && pendingCampaigns.length > 0 && (
                  <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                    {pendingCampaigns.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs font-semibold text-slate-700">
              Autodigix Automation
            </p>
            <p className="mt-1 text-xs text-slate-500">
              AI-powered WhatsApp campaigns
            </p>
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="min-h-screen lg:pl-64">
        {/* Header */}
        <header className="sticky top-0 z-40 flex h-20 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenu(true)}
              className="rounded-lg p-2 hover:bg-slate-100 lg:hidden"
            >
              <Menu size={21} />
            </button>

            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {activePage}
              </h2>
              <p className="hidden text-xs text-slate-500 sm:block">
                Manage your WhatsApp marketing automation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-full bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 sm:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Automation Dashboard
            </div>

            <button
              onClick={() => {
                void loadCampaigns();
                void loadContacts();
              }}
              title="Refresh dashboard data"
              className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw size={18} />
            </button>

            <button className="relative rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50">
              <Bell size={19} />
            </button>

            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">
              A
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-8">
          {/* Dashboard */}
          {activePage === "Dashboard" && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-blue-950 to-blue-800 p-6 text-white sm:p-8">
                <div className="max-w-2xl">
                  <p className="text-sm font-medium text-blue-200">
                    AUTODIGIX WHATSAPP AUTOMATION
                  </p>

                  <h1 className="mt-3 text-2xl font-bold sm:text-3xl">
                    Your WhatsApp marketing, simplified.
                  </h1>

                  <p className="mt-3 text-sm leading-6 text-blue-100">
                    Upload your contacts. AI generates a campaign and saves
                    it for your approval. No WhatsApp messages are sent
                    automatically.
                  </p>

                  <button
                    onClick={() => setActivePage("Clients")}
                    className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-blue-900 hover:bg-blue-50"
                  >
                    <Upload size={17} />
                    Upload Contacts
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  {
                    label: "Total Contacts",
                    value: contacts.length,
                    icon: Users,
                  },
                  {
                    label: "Total Campaigns",
                    value: loadingCampaigns ? "..." : campaigns.length,
                    icon: MessageSquare,
                  },
                  {
                    label: "Pending Approvals",
                    value: loadingCampaigns ? "..." : pendingCampaigns.length,
                    icon: ClipboardCheck,
                  },
                  {
                    label: "Next Campaign",
                    value: "15 Days",
                    icon: Clock3,
                  },
                ].map((stat) => {
                  const Icon = stat.icon;

                  return (
                    <div
                      key={stat.label}
                      className="rounded-2xl border border-slate-200 bg-white p-5"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-sm text-slate-500">
                          {stat.label}
                        </p>
                        <div className="rounded-xl bg-slate-100 p-2.5 text-slate-600">
                          <Icon size={19} />
                        </div>
                      </div>

                      <p className="mt-4 text-3xl font-bold text-slate-900">
                        {stat.value}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="grid gap-6 xl:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-6">
                  <h3 className="font-bold text-slate-900">
                    Automation Workflow
                  </h3>

                  <div className="mt-5 space-y-4">
                    {[
                      "Upload or manually add contacts",
                      "Gemini generates a campaign message",
                      "Campaign is saved as Pending Approval",
                      "Admin reviews and approves the campaign",
                      "Approved campaign can be sent to eligible contacts",
                      "New campaign can be prepared every 15 days",
                    ].map((step, index) => (
                      <div key={step} className="flex items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-blue-700">
                          {index + 1}
                        </div>
                        <p className="text-sm text-slate-600">{step}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6">
                  <h3 className="font-bold text-slate-900">
                    Latest Automation Status
                  </h3>

                  <div className="mt-5 space-y-4">
                    <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4">
                      <CheckCircle2 className="text-emerald-600" size={20} />
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          Contact database
                        </p>
                        <p className="text-xs text-slate-500">
                          {contacts.length} contacts currently stored
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4">
                      <Sparkles className="text-blue-600" size={20} />
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          Gemini message generation
                        </p>
                        <p className="text-xs text-slate-500">
                          Generates campaign messages for new contact batches
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4">
                      <ClipboardCheck className="text-amber-600" size={20} />
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          Campaign approval
                        </p>
                        <p className="text-xs text-slate-500">
                          {pendingCampaigns.length} campaign(s) waiting for
                          approval. No messages are sent automatically.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="font-bold text-slate-900">
                      Recent Campaigns
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Latest campaigns saved in Supabase
                    </p>
                  </div>

                  <button
                    onClick={() => setActivePage("Campaigns")}
                    className="text-sm font-semibold text-blue-600 hover:text-blue-700"
                  >
                    View All Campaigns
                  </button>
                </div>

                <div className="mt-5">
                  {loadingCampaigns ? (
                    <p className="py-8 text-center text-sm text-slate-500">
                      Loading campaigns...
                    </p>
                  ) : campaigns.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">
                      No campaigns found.
                    </p>
                  ) : (
                    campaignCards(campaigns.slice(0, 3))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Clients */}
          {activePage === "Clients" && (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    Contact Management
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    New contacts are saved and used to prepare a campaign
                    for approval. No WhatsApp preview is sent.
                  </p>
                </div>

                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={savingContacts}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Upload size={17} />
                  Upload Excel / CSV
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleFileUpload}
              />

              {fileName && (
                <div className="flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-sm text-blue-800">
                  <FileSpreadsheet size={18} />
                  Last selected file: {fileName}
                </div>
              )}

              {contactError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  <AlertCircle size={18} className="mt-0.5 shrink-0" />
                  {contactError}
                </div>
              )}

              {contactSuccess && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
                  {contactSuccess}
                </div>
              )}

              {(generatingMessage || savingCampaign || campaignStatus) && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                  <div className="flex items-start gap-3">
                    {generatingMessage || savingCampaign ? (
                      <div className="mt-0.5 h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
                    ) : (
                      <CheckCircle2
                        size={20}
                        className="mt-0.5 text-blue-700"
                      />
                    )}

                    <div>
                      <p className="text-sm font-semibold text-blue-900">
                        Campaign Preparation
                      </p>
                      <p className="mt-1 text-sm text-blue-800">
                        {campaignStatus ||
                          "Preparing your campaign for approval..."}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {messageError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  {messageError}
                </div>
              )}

              <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
                <div className="space-y-5">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="flex items-center gap-2">
                      <UserPlus size={19} className="text-blue-600" />
                      <h3 className="font-bold text-slate-900">
                        Add Contact Manually
                      </h3>
                    </div>

                    <div className="mt-4 space-y-3">
                      <input
                        value={manualName}
                        onChange={(event) =>
                          setManualName(event.target.value)
                        }
                        placeholder="Contact name (optional)"
                        className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                      />

                      <input
                        value={manualPhone}
                        onChange={(event) =>
                          setManualPhone(event.target.value)
                        }
                        placeholder="WhatsApp number"
                        className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                      />

                      <button
                        onClick={handleManualAdd}
                        disabled={savingContacts}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        <Plus size={17} />
                        Add Contact
                      </button>
                    </div>

                    <p className="mt-3 text-xs leading-5 text-slate-500">
                      A campaign will be generated and saved for approval
                      after a new contact is added. No WhatsApp message is
                      sent automatically.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="flex items-center gap-2">
                      <Sparkles size={19} className="text-blue-600" />
                      <h3 className="font-bold text-slate-900">
                        AI Message Settings
                      </h3>
                    </div>

                    <div className="mt-4 space-y-3">
                      <label className="block text-xs font-semibold text-slate-600">
                        Campaign Type
                      </label>
                      <select
                        value={campaignType}
                        onChange={(event) =>
                          setCampaignType(event.target.value)
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                      >
                        <option>General Promotion</option>
                        <option>Service Promotion</option>
                        <option>Lead Generation</option>
                        <option>Festival Greeting</option>
                        <option>Business Update</option>
                      </select>

                      <label className="block text-xs font-semibold text-slate-600">
                        Message Language
                      </label>
                      <select
                        value={messageLanguage}
                        onChange={(event) =>
                          setMessageLanguage(event.target.value)
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                      >
                        <option>English</option>
                        <option>Telugu</option>
                        <option>Hindi</option>
                      </select>

                      <label className="block text-xs font-semibold text-slate-600">
                        Target Audience
                      </label>
                      <input
                        value={targetAudience}
                        onChange={(event) =>
                          setTargetAudience(event.target.value)
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                      />

                      <label className="block text-xs font-semibold text-slate-600">
                        Services
                      </label>
                      <textarea
                        value={messageServices}
                        onChange={(event) =>
                          setMessageServices(event.target.value)
                        }
                        rows={4}
                        className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                      />

                      <label className="block text-xs font-semibold text-slate-600">
                        Additional Instructions
                      </label>
                      <textarea
                        value={messageInstructions}
                        onChange={(event) =>
                          setMessageInstructions(event.target.value)
                        }
                        rows={3}
                        placeholder="Optional instructions for Gemini..."
                        className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h3 className="font-bold text-slate-900">
                        Saved WhatsApp Contacts
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {contacts.length} total contact(s)
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {selectedContactIds.length > 0 && (
                        <button
                          onClick={deleteSelectedContacts}
                          disabled={savingContacts}
                          className="inline-flex items-center gap-2 rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          <Trash2 size={15} />
                          Delete Selected ({selectedContactIds.length})
                        </button>
                      )}

                      {contacts.length > 0 && (
                        <button
                          onClick={clearContacts}
                          disabled={savingContacts}
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          <Trash2 size={15} />
                          Delete All
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="relative mt-5">
                    <Search
                      size={17}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      value={searchTerm}
                      onChange={(event) =>
                        setSearchTerm(event.target.value)
                      }
                      placeholder="Search by name or number..."
                      className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
                    />
                  </div>

                  {loadingContacts ? (
                    <div className="py-16 text-center text-sm text-slate-500">
                      Loading contacts...
                    </div>
                  ) : contacts.length === 0 ? (
                    <div className="py-16 text-center">
                      <Users
                        size={38}
                        className="mx-auto text-slate-300"
                      />
                      <p className="mt-3 font-semibold text-slate-700">
                        No contacts added yet
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        Upload an Excel or CSV file to get started.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full min-w-[550px] text-left">
                        <thead>
                          <tr className="border-b border-slate-100 text-xs text-slate-500">
                            <th className="w-10 px-2 py-3">
                              <input
                                type="checkbox"
                                checked={allVisibleSelected}
                                onChange={toggleSelectAll}
                              />
                            </th>
                            <th className="px-3 py-3 font-semibold">
                              Contact
                            </th>
                            <th className="px-3 py-3 font-semibold">
                              WhatsApp Number
                            </th>
                            <th className="px-3 py-3 text-right font-semibold">
                              Action
                            </th>
                          </tr>
                        </thead>

                        <tbody>
                          {filteredContacts.map((contact) => (
                            <tr
                              key={contact.id}
                              className="border-b border-slate-50 hover:bg-slate-50"
                            >
                              <td className="px-2 py-4">
                                <input
                                  type="checkbox"
                                  checked={selectedContactIds.includes(
                                    contact.id
                                  )}
                                  onChange={() =>
                                    toggleContactSelection(contact.id)
                                  }
                                />
                              </td>

                              <td className="px-3 py-4 text-sm font-medium text-slate-800">
                                {contact.name || "—"}
                              </td>

                              <td className="px-3 py-4 text-sm text-slate-600">
                                {contact.phone}
                              </td>

                              <td className="px-3 py-4 text-right">
                                <button
                                  onClick={() =>
                                    removeContact(contact.id)
                                  }
                                  className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  title="Delete contact"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      {filteredContacts.length === 0 && (
                        <p className="py-10 text-center text-sm text-slate-500">
                          No matching contacts found.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
                    {/* Message Generator */}
          {activePage === "Message Generator" && (
            <div className="mx-auto max-w-4xl space-y-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  AI Message Generator
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Generate a WhatsApp campaign message using Gemini and
                  save it for admin approval.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-600">
                      Campaign Type
                    </label>
                    <select
                      value={campaignType}
                      onChange={(event) =>
                        setCampaignType(event.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                    >
                      <option>General Promotion</option>
                      <option>Service Promotion</option>
                      <option>Lead Generation</option>
                      <option>Festival Greeting</option>
                      <option>Business Update</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-600">
                      Language
                    </label>
                    <select
                      value={messageLanguage}
                      onChange={(event) =>
                        setMessageLanguage(event.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                    >
                      <option>English</option>
                      <option>Telugu</option>
                      <option>Hindi</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-600">
                      Target Audience
                    </label>
                    <input
                      value={targetAudience}
                      onChange={(event) =>
                        setTargetAudience(event.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-600">
                      Services
                    </label>
                    <input
                      value={messageServices}
                      onChange={(event) =>
                        setMessageServices(event.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <label className="mb-2 block text-xs font-semibold text-slate-600">
                    Additional Instructions
                  </label>
                  <textarea
                    value={messageInstructions}
                    onChange={(event) =>
                      setMessageInstructions(event.target.value)
                    }
                    rows={4}
                    placeholder="Describe the message you want Gemini to create..."
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm"
                  />
                </div>

                <button
                  onClick={handleGenerateMessage}
                  disabled={generatingMessage}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Sparkles size={17} />
                  {generatingMessage
                    ? "Generating..."
                    : "Generate WhatsApp Message"}
                </button>
              </div>

              {messageError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  {messageError}
                </div>
              )}

              {campaignStatus && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
                  {campaignStatus}
                </div>
              )}

              {generatedMessage && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-bold text-slate-900">
                      Generated Message
                    </h3>
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                      Generated
                    </span>
                  </div>

                  <textarea
                    value={generatedMessage}
                    onChange={(event) =>
                      setGeneratedMessage(event.target.value)
                    }
                    rows={12}
                    className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 outline-none focus:border-blue-500"
                  />

                  <div className="mt-4 rounded-xl bg-amber-50 p-4">
                    <p className="text-sm font-semibold text-amber-900">
                      Campaign recipients
                    </p>
                    <p className="mt-1 text-sm text-amber-800">
                      {selectedContactIds.length} contact(s) selected.
                      Select contacts in the Clients section before saving
                      this campaign.
                    </p>
                    <button
                      onClick={() => setActivePage("Clients")}
                      className="mt-3 text-sm font-semibold text-amber-900 underline"
                    >
                      Go to Clients
                    </button>
                  </div>

                  <button
                    onClick={handleSaveCampaign}
                    disabled={
                      savingCampaign ||
                      generatingMessage ||
                      !generatedMessage.trim() ||
                      selectedContactIds.length === 0
                    }
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ClipboardCheck size={17} />
                    {savingCampaign
                      ? "Saving Campaign..."
                      : "Save Campaign for Approval"}
                  </button>

                  <p className="mt-3 text-xs leading-5 text-slate-500">
                    Saving creates a Pending Approval campaign and prepares
                    eligible recipients. It does not send a WhatsApp preview
                    or any client messages.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Campaigns */}
          {activePage === "Campaigns" && (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    Campaign Management
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Review all campaigns generated and saved in your database.
                  </p>
                </div>

                <button
                  onClick={() => void loadCampaigns()}
                  disabled={loadingCampaigns}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw
                    size={16}
                    className={loadingCampaigns ? "animate-spin" : ""}
                  />
                  Refresh Campaigns
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-sm text-slate-500">Total Campaigns</p>
                  <p className="mt-2 text-3xl font-bold text-slate-900">
                    {campaigns.length}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-sm text-slate-500">Pending Approval</p>
                  <p className="mt-2 text-3xl font-bold text-amber-600">
                    {pendingCampaigns.length}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-sm text-slate-500">Approved Campaigns</p>
                  <p className="mt-2 text-3xl font-bold text-emerald-600">
                    {
                      campaigns.filter(
                        (campaign) =>
                          campaign.approval_status === "approved"
                      ).length
                    }
                  </p>
                </div>
              </div>

              <div className="relative">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={campaignSearch}
                  onChange={(event) => setCampaignSearch(event.target.value)}
                  placeholder="Search campaigns..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
                />
              </div>

              {campaignLoadError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  Unable to load campaigns: {campaignLoadError}
                </div>
              )}

              {loadingCampaigns ? (
                <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500">
                  Loading campaigns from Supabase...
                </div>
              ) : filteredCampaigns.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center">
                  <MessageSquare
                    size={38}
                    className="mx-auto text-slate-300"
                  />
                  <p className="mt-3 font-semibold text-slate-700">
                    No campaigns found
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Create a campaign using the Message Generator or add new
                    contacts.
                  </p>
                </div>
              ) : (
                campaignCards(filteredCampaigns)
              )}
            </div>
          )}

          {/* Approvals */}
          {activePage === "Approvals" && (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    Campaign Approvals
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Review generated messages before any campaign can be sent.
                  </p>
                </div>

                <button
                  onClick={() => void loadCampaigns()}
                  disabled={loadingCampaigns}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw
                    size={16}
                    className={loadingCampaigns ? "animate-spin" : ""}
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
                    <p className="font-semibold text-amber-900">
                      Approval is required before sending
                    </p>
                    <p className="mt-1 text-sm leading-6 text-amber-800">
                      Approve or reject campaigns using the secure review
                      controls below. Approval only updates the campaign
                      status and review record. It does not send WhatsApp
                      messages. Sending will be implemented separately.
                    </p>
                  </div>
                </div>
              </div>

              {approvalSuccess && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
                  {approvalSuccess}
                </div>
              )}

              {approvalError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  <AlertCircle size={18} className="mt-0.5 shrink-0" />
                  {approvalError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-sm text-slate-500">Waiting for Review</p>
                  <p className="mt-2 text-3xl font-bold text-amber-600">
                    {pendingCampaigns.length}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-sm text-slate-500">Approved</p>
                  <p className="mt-2 text-3xl font-bold text-emerald-600">
                    {
                      campaigns.filter(
                        (campaign) =>
                          campaign.approval_status === "approved"
                      ).length
                    }
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-sm text-slate-500">Rejected</p>
                  <p className="mt-2 text-3xl font-bold text-red-600">
                    {
                      campaigns.filter(
                        (campaign) =>
                          campaign.approval_status === "rejected"
                      ).length
                    }
                  </p>
                </div>
              </div>

              {campaignLoadError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  Unable to load campaigns: {campaignLoadError}
                </div>
              )}

              {loadingCampaigns ? (
                <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500">
                  Loading approval records...
                </div>
              ) : pendingCampaigns.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center">
                  <CheckCircle2
                    size={38}
                    className="mx-auto text-emerald-500"
                  />
                  <p className="mt-3 font-semibold text-slate-700">
                    No pending approvals
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    New campaigns waiting for review will appear here.
                  </p>
                </div>
              ) : (
                campaignCards(pendingCampaigns)
              )}
            </div>
          )}

          {/* Other dashboard sections */}
          {activePage !== "Dashboard" &&
            activePage !== "Clients" &&
            activePage !== "Message Generator" &&
            activePage !== "Campaigns" &&
            activePage !== "Approvals" && (
              <div className="rounded-2xl border border-slate-200 bg-white p-8">
                <div className="mx-auto max-w-xl text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                    {activePage === "15-Day Scheduler" ? (
                      <Clock3 size={25} />
                    ) : activePage === "Reports" ? (
                      <BarChart3 size={25} />
                    ) : activePage === "Message History" ? (
                      <History size={25} />
                    ) : activePage === "Festival Calendar" ? (
                      <CalendarDays size={25} />
                    ) : (
                      <Settings size={25} />
                    )}
                  </div>

                  <h2 className="mt-4 text-xl font-bold text-slate-900">
                    {activePage}
                  </h2>

                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    This section will be connected to the automated WhatsApp
                    campaign workflow in the next development stage.
                  </p>

                  {activePage === "15-Day Scheduler" && (
                    <div className="mt-6 rounded-xl bg-blue-50 p-4 text-left">
                      <p className="text-sm font-semibold text-blue-900">
                        Planned automation
                      </p>
                      <p className="mt-2 text-sm leading-6 text-blue-800">
                        Every 15 days, the system will prepare a new campaign
                        and save it for approval. It will not send messages
                        until approval and the sending workflow are completed.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
        </main>
      </div>

      {/* Campaign message preview and edit modal */}
      {selectedCampaign && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => {
            if (savingEditedMessage) return;
            setSelectedCampaign(null);
            handleCancelEditingMessage();
          }}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-100 p-5 sm:p-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Campaign Message
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedCampaign.campaign_name}
                </p>
              </div>

              <button
                onClick={() => {
                  if (savingEditedMessage) return;
                  setSelectedCampaign(null);
                  handleCancelEditingMessage();
                }}
                disabled={savingEditedMessage}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                aria-label="Close message preview"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Campaign status</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {formatStatus(selectedCampaign.status)}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Approval</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {formatStatus(selectedCampaign.approval_status)}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Queued recipients</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {selectedCampaign.queued_recipients}
                  </p>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    {editingCampaignId === selectedCampaign.id
                      ? "Edit WhatsApp Message"
                      : "Generated WhatsApp Message"}
                  </h3>

                  {editingCampaignId !== selectedCampaign.id && (
                    <span className="text-xs text-slate-500">
                      {selectedCampaign.language}
                    </span>
                  )}
                </div>

                {editingCampaignId === selectedCampaign.id ? (
                  <div className="space-y-3">
                    <div>
                      <label className="mb-2 block text-xs font-semibold text-slate-600">
                        Message Language
                      </label>
                      <select
                        value={editMessageLanguage}
                        onChange={(event) =>
                          setEditMessageLanguage(event.target.value)
                        }
                        disabled={savingEditedMessage}
                        className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500 disabled:opacity-50"
                      >
                        <option>English</option>
                        <option>Telugu</option>
                        <option>Hindi</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-2 block text-xs font-semibold text-slate-600">
                        Message Content
                      </label>
                      <textarea
                        value={editMessageBody}
                        onChange={(event) =>
                          setEditMessageBody(event.target.value)
                        }
                        rows={12}
                        disabled={savingEditedMessage}
                        placeholder="Edit your WhatsApp campaign message..."
                        className="w-full rounded-xl border border-slate-200 bg-white p-4 text-sm leading-7 outline-none focus:border-blue-500 disabled:bg-slate-50"
                      />
                    </div>

                    <p className="text-xs leading-5 text-slate-500">
                      Saving creates a new message version and resets the
                      campaign approval. The previous approval will no longer
                      apply to this edited version.
                    </p>

                    {editMessageError && (
                      <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                        <AlertCircle
                          size={17}
                          className="mt-0.5 shrink-0"
                        />
                        {editMessageError}
                      </div>
                    )}

                    <div className="flex flex-col gap-3 sm:flex-row">
                      <button
                        onClick={() => void handleSaveEditedMessage()}
                        disabled={
                          savingEditedMessage || !editMessageBody.trim()
                        }
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {savingEditedMessage ? (
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        ) : (
                          <CheckCircle2 size={17} />
                        )}
                        {savingEditedMessage
                          ? "Saving New Version..."
                          : "Save New Version"}
                      </button>

                      <button
                        onClick={handleCancelEditingMessage}
                        disabled={savingEditedMessage}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <X size={17} />
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : selectedCampaign.message_body ? (
                  <div className="whitespace-pre-wrap rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm leading-7 text-slate-700">
                    {selectedCampaign.message_body}
                  </div>
                ) : (
                  <div className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">
                    No message version was found for this campaign.
                  </div>
                )}
              </div>

              {editMessageSuccess && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
                  {editMessageSuccess}
                </div>
              )}

              {!editMessageSuccess && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm font-semibold text-amber-900">
                    Approval required
                  </p>
                  <p className="mt-1 text-sm leading-6 text-amber-800">
                    This message is displayed for review. Approving or
                    rejecting it only updates the campaign and review records.
                    No WhatsApp message or preview will be sent.
                  </p>
                </div>
              )}

              {selectedCampaign.status === "pending_approval" &&
                selectedCampaign.approval_status === "pending" &&
                selectedCampaign.approval_id &&
                selectedCampaign.message_version_id &&
                editingCampaignId !== selectedCampaign.id && (
                  <div className="space-y-3">
                    <button
                      onClick={handleStartEditingMessage}
                      disabled={Boolean(reviewingCampaignId)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-5 py-3 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                    >
                      <Pencil size={17} />
                      Edit Message
                    </button>

                    <div className="flex flex-col gap-3 sm:flex-row">
                      <button
                        onClick={() => {
                          void handleCampaignReview(
                            selectedCampaign,
                            "approve"
                          );
                        }}
                        disabled={Boolean(reviewingCampaignId)}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {reviewingCampaignId === selectedCampaign.id ? (
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        ) : (
                          <CheckCircle2 size={17} />
                        )}
                        Approve Campaign
                      </button>

                      <button
                        onClick={() => {
                          void handleCampaignReview(
                            selectedCampaign,
                            "reject"
                          );
                        }}
                        disabled={Boolean(reviewingCampaignId)}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-red-200 px-5 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        <X size={17} />
                        Reject Campaign
                      </button>
                    </div>
                  </div>
                )}

              <div className="flex justify-end">
                <button
                  onClick={() => {
                    if (savingEditedMessage) return;
                    setSelectedCampaign(null);
                    handleCancelEditingMessage();
                  }}
                  disabled={savingEditedMessage}
                  className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}