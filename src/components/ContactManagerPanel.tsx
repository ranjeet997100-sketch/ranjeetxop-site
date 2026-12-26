"use client";

import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  FileCheck2,
  FileSpreadsheet,
  Filter,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  computeContactMetrics,
  computeDuplicateEmailSet,
  DEFAULT_EXCEL_FILENAME,
  exportContactsToExcel,
  normalizeEmail,
  parseContactsFile,
} from "@/lib/excel";
import { maskEmail } from "@/lib/format";
import {
  ContactStatus,
  DEFAULT_CATEGORIES,
  HrContact,
  ImportedSummaryMetrics,
  SavedTailoredResumeMeta,
} from "@/lib/types";

interface ContactManagerPanelProps {
  contacts: HrContact[];
  setContacts: React.Dispatch<React.SetStateAction<HrContact[]>>;
  importedSummary: ImportedSummaryMetrics | null;
  setImportedSummary: React.Dispatch<
    React.SetStateAction<ImportedSummaryMetrics | null>
  >;
  loadingDefaultData: boolean;
  defaultDataError: string | null;
  onReloadPreloaded: () => Promise<void>;
  selectedContactId: string | null;
  checkedContactIds: string[];
  setCheckedContactIds: React.Dispatch<React.SetStateAction<string[]>>;
  onFilteredContactsChange: (filtered: HrContact[]) => void;
  tailoredResumes: SavedTailoredResumeMeta[];
  onSelectContact: (contact: HrContact) => void;
  onComposeContact: (contact: HrContact) => void;
  onTailorForContact: (contact: HrContact) => void;
  onOpenBatchTailor: () => void;
}

export default function ContactManagerPanel({
  contacts,
  setContacts,
  importedSummary,
  setImportedSummary,
  loadingDefaultData,
  defaultDataError,
  onReloadPreloaded,
  selectedContactId,
  checkedContactIds,
  setCheckedContactIds,
  onFilteredContactsChange,
  tailoredResumes,
  onSelectContact,
  onComposeContact,
  onTailorForContact,
  onOpenBatchTailor,
}: ContactManagerPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadMode, setUploadMode] = useState<"replace" | "append">("replace");
  const [search, setSearch] = useState("");
  const [locationFilter, setLocationFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<
    ContactStatus | "ALL" | "DUPLICATES"
  >("ALL");
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // Quick-add form state
  const [newCompany, setNewCompany] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [newRole, setNewRole] = useState("");
  const [newCategory, setNewCategory] = useState("");

  const metrics = useMemo(() => computeContactMetrics(contacts), [contacts]);
  const duplicateEmails = useMemo(
    () => computeDuplicateEmailSet(contacts),
    [contacts]
  );

  const tailoredCompanyKeys = useMemo(() => {
    const set = new Set<string>();
    for (const r of tailoredResumes) {
      if (r.contactId) set.add(`id:${r.contactId}`);
      if (r.companyName) set.add(`co:${r.companyName.trim().toLowerCase()}`);
    }
    return set;
  }, [tailoredResumes]);

  const checkedSet = useMemo(
    () => new Set(checkedContactIds),
    [checkedContactIds]
  );

  const uniqueLocations = useMemo(() => {
    const set = new Set<string>();
    for (const c of contacts) {
      const loc = c.corporateOfficeLocation.trim();
      if (loc) set.add(loc);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [contacts]);

  const activeCategories = useMemo(() => {
    const set = new Set<string>();
    for (const c of contacts) {
      const cat = c.category.trim();
      if (cat) set.add(cat);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [contacts]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (q) {
        const hay = `${c.companyName} ${c.hrEmail} ${c.corporateOfficeLocation} ${c.role} ${c.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (
        locationFilter !== "ALL" &&
        c.corporateOfficeLocation.trim() !== locationFilter
      ) {
        return false;
      }
      if (categoryFilter !== "ALL" && c.category.trim() !== categoryFilter) {
        return false;
      }
      if (statusFilter === "DUPLICATES") {
        if (!duplicateEmails.has(normalizeEmail(c.hrEmail))) return false;
      } else if (statusFilter !== "ALL" && c.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [
    contacts,
    search,
    locationFilter,
    categoryFilter,
    statusFilter,
    duplicateEmails,
  ]);

  useEffect(() => {
    onFilteredContactsChange(filteredContacts);
  }, [filteredContacts, onFilteredContactsChange]);

  const allFilteredChecked =
    filteredContacts.length > 0 &&
    filteredContacts.every((c) => checkedSet.has(c.id));

  function toggleAllFiltered() {
    if (allFilteredChecked) {
      const filteredIds = new Set(filteredContacts.map((c) => c.id));
      setCheckedContactIds((prev) => prev.filter((id) => !filteredIds.has(id)));
    } else {
      const merged = new Set(checkedContactIds);
      for (const c of filteredContacts) merged.add(c.id);
      setCheckedContactIds(Array.from(merged));
    }
  }

  function toggleRowChecked(id: string) {
    setCheckedContactIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function triggerUpload(mode: "replace" | "append") {
    setUploadMode(mode);
    fileInputRef.current?.click();
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportError(null);
    setImportNotice(null);

    try {
      const parsed = await parseContactsFile(file);
      if (uploadMode === "append") {
        setContacts((prev) => {
          const combined = [...prev, ...parsed.contacts].map((c, idx) => ({
            ...c,
            sNo: idx + 1,
          }));
          return combined;
        });
        setImportNotice(
          `Appended ${parsed.contacts.length} contact${parsed.contacts.length === 1 ? "" : "s"} from "${file.name}".`
        );
      } else {
        setContacts(parsed.contacts);
        setImportedSummary(parsed.summary);
        setCheckedContactIds([]);
        setLocationFilter("ALL");
        setCategoryFilter("ALL");
        setStatusFilter("ALL");
        const first = parsed.contacts[0];
        if (first) onSelectContact(first);
        setImportNotice(
          `Imported ${parsed.contacts.length} contact${parsed.contacts.length === 1 ? "" : "s"} from sheet "${parsed.sourceSheetName}" (${file.name}).`
        );
      }
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Failed to parse uploaded file."
      );
    } finally {
      e.target.value = "";
    }
  }

  function handleUpdateField(
    id: string,
    field: "role" | "category",
    value: string
  ) {
    setContacts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: value } : c))
    );
  }

  function handleDeleteContact(id: string) {
    setContacts((prev) =>
      prev
        .filter((c) => c.id !== id)
        .map((c, idx) => ({ ...c, sNo: idx + 1 }))
    );
    setCheckedContactIds((prev) => prev.filter((x) => x !== id));
  }

  function handleDeduplicate() {
    const seen = new Set<string>();
    let removed = 0;
    const deduped: HrContact[] = [];

    for (const c of contacts) {
      const norm = normalizeEmail(c.hrEmail);
      if (norm && seen.has(norm)) {
        removed++;
        continue;
      }
      if (norm) seen.add(norm);
      deduped.push(c);
    }

    setContacts(deduped.map((c, idx) => ({ ...c, sNo: idx + 1 })));
    setImportNotice(
      removed > 0
        ? `Removed ${removed} duplicate email row${removed === 1 ? "" : "s"}.`
        : "No duplicate emails to remove."
    );
    if (statusFilter === "DUPLICATES") setStatusFilter("ALL");
  }

  function handleAddContact(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!newCompany.trim() || !newEmail.trim()) return;

    const added: HrContact = {
      id: `hr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sNo: contacts.length + 1,
      companyName: newCompany.trim(),
      hrEmail: newEmail.trim(),
      corporateOfficeLocation: newLocation.trim(),
      role: newRole.trim(),
      category: newCategory.trim(),
      status: "Draft",
      sentAt: "",
    };

    setContacts((prev) => [...prev, added]);
    onSelectContact(added);
    setNewCompany("");
    setNewEmail("");
    setNewLocation("");
    setNewRole("");
    setNewCategory("");
    setShowAddForm(false);
  }

  const displayUniqueEmails =
    contacts.length > 0
      ? metrics.totalUniqueEmails
      : importedSummary?.totalUniqueEmails ?? 0;

  const displayUniqueCompanies =
    contacts.length > 0
      ? metrics.totalUniqueCompanies
      : importedSummary?.totalUniqueCompanies ?? 0;

  return (
    <div className="space-y-5">
      {/* Compact Summary Metrics Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Unique Emails</span>
            <Mail className="h-3.5 w-3.5 text-slate-400" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-950 tabular-nums">
            {displayUniqueEmails}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {importedSummary?.totalUniqueEmails !== undefined
              ? `Summary sheet: ${importedSummary.totalUniqueEmails}`
              : "Computed from Sent HR Contacts"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Unique Companies</span>
            <Building2 className="h-3.5 w-3.5 text-slate-400" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-950 tabular-nums">
            {displayUniqueCompanies}
          </p>
          {importedSummary?.totalUniqueCompanies !== undefined && (
            <p className="mt-0.5 text-[11px] text-slate-500">
              Summary sheet: {importedSummary.totalUniqueCompanies}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Sent</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {metrics.sentCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Drafts: {metrics.draftCount} · Failed: {metrics.failedCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Tailored Resumes</span>
            <FileCheck2 className="h-3.5 w-3.5 text-indigo-500" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-indigo-700 tabular-nums">
            {tailoredResumes.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Saved locally &amp; auto-attached
          </p>
        </div>

        <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:col-span-1">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Duplicate Emails</span>
            <AlertTriangle
              className={`h-3.5 w-3.5 ${
                metrics.duplicateEmailCount > 0
                  ? "text-amber-500"
                  : "text-slate-400"
              }`}
            />
          </div>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              metrics.duplicateEmailCount > 0
                ? "text-amber-700"
                : "text-slate-950"
            }`}
          >
            {metrics.duplicateEmailCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Showing {filteredContacts.length} of {metrics.totalRows}
          </p>
        </div>
      </div>

      {/* Action & Filter Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Search Input */}
          <div className="relative flex-1 lg:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, HR email, location, role..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => triggerUpload("replace")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5 text-emerald-400" />
              Upload Custom Excel
            </button>

            <button
              type="button"
              onClick={() => triggerUpload("append")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Append Excel
            </button>

            <button
              type="button"
              onClick={() =>
                exportContactsToExcel(contacts, DEFAULT_EXCEL_FILENAME)
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5 text-slate-600" />
              Export Excel
            </button>

            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Row
            </button>

            <button
              type="button"
              disabled={loadingDefaultData}
              onClick={onReloadPreloaded}
              title="Reload pre-loaded sent_job_applications_hr_contacts.xlsx"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingDefaultData ? "animate-spin" : ""}`}
              />
              Default List
            </button>

            {metrics.duplicateEmailCount > 0 && (
              <button
                type="button"
                onClick={handleDeduplicate}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Deduplicate ({metrics.duplicateEmailCount})
              </button>
            )}
          </div>
        </div>

        {/* Batch Selection Action Strip */}
        {checkedContactIds.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-indigo-950">
              {checkedContactIds.length} contact
              {checkedContactIds.length === 1 ? "" : "s"} selected for batch
              resume tailoring
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenBatchTailor}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Auto-Tailor Resumes ({checkedContactIds.length})
              </button>
              <button
                type="button"
                onClick={() => setCheckedContactIds([])}
                className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-800 hover:bg-indigo-100"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Notices */}
        {importNotice && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900">
            <span>{importNotice}</span>
            <button
              type="button"
              onClick={() => setImportNotice(null)}
              className="text-emerald-700 hover:text-emerald-950"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {(importError || defaultDataError) && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-900">
            <span>{importError || defaultDataError}</span>
            {importError && (
              <button
                type="button"
                onClick={() => setImportError(null)}
                className="text-rose-700 hover:text-rose-950"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Quick-Add Row Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddContact}
            className="mt-4 grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-6"
          >
            <input
              type="text"
              required
              placeholder="Company Name *"
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
            />
            <input
              type="email"
              required
              placeholder="HR Email *"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
            />
            <input
              type="text"
              placeholder="Corporate Office Location"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
            />
            <input
              type="text"
              placeholder="Role (e.g., KYC Analyst)"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
            >
              <option value="">Category...</option>
              {DEFAULT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Filter Chips */}
        <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3.5">
          {/* Status Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 pr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Filter className="h-3 w-3" />
              Status:
            </span>
            {(["ALL", "Draft", "Sent", "Failed", "DUPLICATES"] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                    statusFilter === st
                      ? "bg-slate-950 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {st === "ALL"
                    ? "All"
                    : st === "DUPLICATES"
                      ? `Duplicates (${metrics.duplicateRowCount})`
                      : st}
                </button>
              )
            )}
          </div>

          {/* Location Filter Chips */}
          {uniqueLocations.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="pr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Location:
              </span>
              <button
                type="button"
                onClick={() => setLocationFilter("ALL")}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                  locationFilter === "ALL"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                All Locations
              </button>
              {uniqueLocations.slice(0, 12).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() =>
                    setLocationFilter(locationFilter === loc ? "ALL" : loc)
                  }
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                    locationFilter === loc
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {loc}
                </button>
              ))}
              {uniqueLocations.length > 12 && (
                <select
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
                  className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
                >
                  <option value="ALL">
                    More locations ({uniqueLocations.length})...
                  </option>
                  {uniqueLocations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Category Filter Chips */}
          {activeCategories.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="pr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Category:
              </span>
              <button
                type="button"
                onClick={() => setCategoryFilter("ALL")}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                  categoryFilter === "ALL"
                    ? "bg-emerald-700 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                All Categories
              </button>
              {activeCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    setCategoryFilter(categoryFilter === cat ? "ALL" : cat)
                  }
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                    categoryFilter === cat
                      ? "bg-emerald-700 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Contacts Data Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {loadingDefaultData && contacts.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-slate-600" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              Loading pre-loaded HR contacts spreadsheet...
            </p>
          </div>
        ) : contacts.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <FileSpreadsheet className="h-6 w-6" />
            </span>
            <h3 className="mt-4 text-base font-bold text-slate-900">
              No HR Contacts Loaded
            </h3>
            <p className="mt-1.5 max-w-md text-sm text-slate-500">
              Reload the pre-loaded{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
                sent_job_applications_hr_contacts.xlsx
              </code>{" "}
              dataset or upload your own <code className="font-mono text-xs">.xlsx</code> /{" "}
              <code className="font-mono text-xs">.csv</code> file.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={onReloadPreloaded}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <RefreshCw className="h-4 w-4 text-emerald-400" />
                Load Pre-loaded Contacts
              </button>
              <button
                type="button"
                onClick={() => triggerUpload("replace")}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Upload className="h-4 w-4" />
                Upload Custom Excel
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1020px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all filtered contacts"
                      checked={allFilteredChecked}
                      onChange={toggleAllFiltered}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-slate-950 focus:ring-slate-900"
                    />
                  </th>
                  <th className="w-14 px-2 py-3">S.No.</th>
                  <th className="px-3 py-3">Company Name</th>
                  <th className="px-3 py-3">HR Email</th>
                  <th className="px-3 py-3">Corporate Office Location</th>
                  <th className="w-40 px-3 py-3">Role</th>
                  <th className="w-36 px-3 py-3">Category</th>
                  <th className="w-32 px-3 py-3">Status</th>
                  <th className="w-36 px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredContacts.map((contact) => {
                  const isSelected = contact.id === selectedContactId;
                  const isChecked = checkedSet.has(contact.id);
                  const isDuplicate = duplicateEmails.has(
                    normalizeEmail(contact.hrEmail)
                  );
                  const hasTailoredResume =
                    tailoredCompanyKeys.has(`id:${contact.id}`) ||
                    tailoredCompanyKeys.has(
                      `co:${contact.companyName.trim().toLowerCase()}`
                    );

                  return (
                    <tr
                      key={contact.id}
                      onClick={() => onSelectContact(contact)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-indigo-50/60"
                          : isChecked
                            ? "bg-slate-50"
                            : "hover:bg-slate-50/90"
                      }`}
                    >
                      <td
                        className="px-3 py-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Select ${contact.companyName}`}
                          checked={isChecked}
                          onChange={() => toggleRowChecked(contact.id)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-slate-950 focus:ring-slate-900"
                        />
                      </td>
                      <td className="px-2 py-2.5 font-mono text-slate-500 tabular-nums">
                        {contact.sNo}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isSelected && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                          )}
                          <span>{contact.companyName || "—"}</span>
                          {hasTailoredResume && (
                            <span
                              title="Tailored resume saved & ready to auto-attach"
                              className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800"
                            >
                              <FileCheck2 className="h-2.5 w-2.5" />
                              Resume
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-slate-700">
                            {contact.hrEmail ? maskEmail(contact.hrEmail) : "—"}
                          </span>
                          {isDuplicate && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                              Duplicate
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {contact.corporateOfficeLocation || "—"}
                      </td>
                      <td
                        className="px-3 py-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={contact.role}
                          onChange={(e) =>
                            handleUpdateField(contact.id, "role", e.target.value)
                          }
                          placeholder="Add role..."
                          className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs text-slate-800 placeholder:text-slate-400 hover:border-slate-200 hover:bg-white focus:border-slate-400 focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td
                        className="px-3 py-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          list="hr-category-options"
                          value={contact.category}
                          onChange={(e) =>
                            handleUpdateField(
                              contact.id,
                              "category",
                              e.target.value
                            )
                          }
                          placeholder="Set category..."
                          className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs text-slate-800 placeholder:text-slate-400 hover:border-slate-200 hover:bg-white focus:border-slate-400 focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            contact.status === "Sent"
                              ? "bg-emerald-100 text-emerald-800"
                              : contact.status === "Failed"
                                ? "bg-rose-100 text-rose-800"
                                : contact.status === "Sending"
                                  ? "bg-indigo-100 text-indigo-800"
                                  : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {contact.status}
                        </span>
                        {contact.sentAt && (
                          <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                            {new Date(contact.sentAt).toLocaleDateString()}
                          </p>
                        )}
                        {contact.status === "Failed" && contact.lastError && (
                          <p
                            title={contact.lastError}
                            className="mt-0.5 max-w-[140px] truncate text-[10px] text-rose-600"
                          >
                            {contact.lastError}
                          </p>
                        )}
                      </td>
                      <td
                        className="px-3 py-2.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onTailorForContact(contact)}
                            title="Tailor Resume for this company"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onComposeContact(contact)}
                            title="Draft & Send Email"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-emerald-300 hover:text-emerald-700"
                          >
                            <Send className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteContact(contact.id)}
                            title="Delete row"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-300 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredContacts.length === 0 && (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 py-10 text-center text-sm text-slate-500"
                    >
                      No contacts match the active search or filter chips.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            <datalist id="hr-category-options">
              {DEFAULT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>
        )}
      </div>
    </div>
  );
}
