"use client";

import { useEffect, useMemo, useState } from "react";
import {
  FileSpreadsheet,
  LogOut,
  Mail,
  Send,
  Sparkles,
} from "lucide-react";
import ContactManagerPanel from "@/components/ContactManagerPanel";
import ResumeTailorPanel from "@/components/ResumeTailorPanel";
import EmailComposerPanel from "@/components/EmailComposerPanel";
import {
  ContactStatus,
  HrContact,
  ImportedSummaryMetrics,
  SUPPORT_EMAIL,
  TailoredResumeResult,
} from "@/lib/types";

type ActiveTab = "contacts" | "tailor" | "compose";

const STORAGE_CONTACTS_KEY = "hr_outreach_contacts_v1";
const STORAGE_SUMMARY_KEY = "hr_outreach_summary_v1";
const STORAGE_RESUME_KEY = "hr_outreach_base_resume_v1";

export default function OutreachWorkspace() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("contacts");
  const [hydrated, setHydrated] = useState(false);

  const [contacts, setContacts] = useState<HrContact[]>([]);
  const [importedSummary, setImportedSummary] =
    useState<ImportedSummaryMetrics | null>(null);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(
    null
  );

  // Resume tailoring state
  const [baseResumeText, setBaseResumeText] = useState("");
  const [targetCompany, setTargetCompany] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [tailorResult, setTailorResult] =
    useState<TailoredResumeResult | null>(null);

  // Shared highlights piped from Resume Tailor -> Email Generator
  const [tailoredNotes, setTailoredNotes] = useState("");

  // Load saved workspace data from localStorage on client mount
  useEffect(() => {
    try {
      const savedContacts = localStorage.getItem(STORAGE_CONTACTS_KEY);
      if (savedContacts) {
        const parsed = JSON.parse(savedContacts) as HrContact[];
        if (Array.isArray(parsed)) {
          setContacts(parsed);
          if (parsed[0]) setSelectedContactId(parsed[0].id);
        }
      }
      const savedSummary = localStorage.getItem(STORAGE_SUMMARY_KEY);
      if (savedSummary) {
        setImportedSummary(
          JSON.parse(savedSummary) as ImportedSummaryMetrics | null
        );
      }
      const savedResume = localStorage.getItem(STORAGE_RESUME_KEY);
      if (savedResume) {
        setBaseResumeText(savedResume);
      }
    } catch {
      // ignore corrupted storage
    } finally {
      setHydrated(true);
    }
  }, []);

  // Persist changes back to localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_CONTACTS_KEY, JSON.stringify(contacts));
    } catch {
      // ignore quota errors
    }
  }, [contacts, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_SUMMARY_KEY,
        JSON.stringify(importedSummary)
      );
    } catch {
      // ignore quota errors
    }
  }, [importedSummary, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_RESUME_KEY, baseResumeText);
    } catch {
      // ignore quota errors
    }
  }, [baseResumeText, hydrated]);

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) ?? null,
    [contacts, selectedContactId]
  );

  function handleSelectContact(contact: HrContact) {
    setSelectedContactId(contact.id);
  }

  function handleComposeContact(contact: HrContact) {
    setSelectedContactId(contact.id);
    setActiveTab("compose");
  }

  function handleTailorForContact(contact: HrContact) {
    setSelectedContactId(contact.id);
    setTargetCompany(contact.companyName);
    if (contact.role) setTargetRole(contact.role);
    setActiveTab("tailor");
  }

  function handleUpdateContactStatus(
    id: string,
    status: ContactStatus,
    sentAt?: string,
    lastError?: string
  ) {
    setContacts((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              status,
              sentAt: sentAt !== undefined ? sentAt : c.sentAt,
              lastError,
            }
          : c
      )
    );
  }

  function handleFeedToEmailGenerator(highlights: string) {
    setTailoredNotes(highlights);
    setActiveTab("compose");
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.reload();
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Top App Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-emerald-400 shadow-2xs">
              <Mail className="h-4.5 w-4.5" />
            </span>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-slate-950">
                HR Outreach Workspace
              </h1>
              <p className="font-mono text-[11px] text-slate-500">
                ranjeetxop.in
              </p>
            </div>
          </div>

          {/* Primary Navigation Tabs */}
          <nav
            aria-label="Workspace views"
            className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1"
          >
            <button
              type="button"
              onClick={() => setActiveTab("contacts")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === "contacts"
                  ? "bg-white text-slate-950 shadow-2xs"
                  : "text-slate-600 hover:text-slate-950"
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Contacts ({contacts.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("tailor")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === "tailor"
                  ? "bg-white text-slate-950 shadow-2xs"
                  : "text-slate-600 hover:text-slate-950"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Resume Tailor
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("compose")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === "compose"
                  ? "bg-white text-slate-950 shadow-2xs"
                  : "text-slate-600 hover:text-slate-950"
              }`}
            >
              <Send className="h-3.5 w-3.5" />
              Email &amp; Send
            </button>
          </nav>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Lock
          </button>
        </div>

        {/* Selected Contact Quick-Context Strip */}
        {selectedContact && (
          <div className="border-t border-slate-100 bg-slate-50/90">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6 lg:px-8">
              <div className="flex flex-wrap items-center gap-2 text-slate-700">
                <span className="font-semibold text-slate-500">Selected:</span>
                <span className="font-bold text-slate-950">
                  {selectedContact.companyName}
                </span>
                <span className="font-mono text-slate-600">
                  ({selectedContact.hrEmail})
                </span>
                {selectedContact.corporateOfficeLocation && (
                  <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[11px] text-slate-700">
                    {selectedContact.corporateOfficeLocation}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {activeTab !== "tailor" && (
                  <button
                    type="button"
                    onClick={() => handleTailorForContact(selectedContact)}
                    className="text-[11px] font-semibold text-indigo-700 hover:underline"
                  >
                    Tailor Resume →
                  </button>
                )}
                {activeTab !== "compose" && (
                  <button
                    type="button"
                    onClick={() => handleComposeContact(selectedContact)}
                    className="text-[11px] font-semibold text-emerald-700 hover:underline"
                  >
                    Draft &amp; Send →
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {activeTab === "contacts" && (
          <ContactManagerPanel
            contacts={contacts}
            setContacts={setContacts}
            importedSummary={importedSummary}
            setImportedSummary={setImportedSummary}
            selectedContactId={selectedContactId}
            onSelectContact={handleSelectContact}
            onComposeContact={handleComposeContact}
            onTailorForContact={handleTailorForContact}
          />
        )}

        {activeTab === "tailor" && (
          <ResumeTailorPanel
            baseResumeText={baseResumeText}
            setBaseResumeText={setBaseResumeText}
            selectedContact={selectedContact}
            targetCompany={targetCompany}
            setTargetCompany={setTargetCompany}
            targetRole={targetRole}
            setTargetRole={setTargetRole}
            jobDescription={jobDescription}
            setJobDescription={setJobDescription}
            tailorResult={tailorResult}
            setTailorResult={setTailorResult}
            onFeedToEmailGenerator={handleFeedToEmailGenerator}
          />
        )}

        {activeTab === "compose" && (
          <EmailComposerPanel
            selectedContact={selectedContact}
            contacts={contacts}
            onSelectContactId={setSelectedContactId}
            tailoredNotes={tailoredNotes}
            setTailoredNotes={setTailoredNotes}
            baseResumeText={baseResumeText}
            onUpdateContactStatus={handleUpdateContactStatus}
          />
        )}
      </main>

      {/* Minimal Support Footer */}
      <footer className="border-t border-slate-200 bg-white py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <span>HR Outreach Workspace</span>
          <span>
            Support:{" "}
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="font-mono font-medium text-slate-700 hover:text-slate-950 hover:underline"
            >
              {SUPPORT_EMAIL}
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
