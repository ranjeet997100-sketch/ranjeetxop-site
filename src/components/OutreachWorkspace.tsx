"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { signIn, signOut, useSession } from "next-auth/react";
import {
  BarChart3,
  CheckCircle2,
  Coins,
  Database,
  FileSpreadsheet,
  Lock,
  LogOut,
  Mail,
  Plus,
  Send,
  Sparkles,
} from "lucide-react";
import AnalyticsPanel from "@/components/AnalyticsPanel";
import BulkSendModal from "@/components/BulkSendModal";
import BuyCreditsModal from "@/components/BuyCreditsModal";
import ContactManagerPanel from "@/components/ContactManagerPanel";
import DataBackupModal from "@/components/DataBackupModal";
import PublicTrustHero from "@/components/PublicTrustHero";
import ResumeTailorPanel from "@/components/ResumeTailorPanel";
import EmailComposerPanel, {
  FollowUpContext,
} from "@/components/EmailComposerPanel";
import { fetchPreloadedContacts } from "@/lib/excel";
import { maskEmail } from "@/lib/format";
import {
  createDefaultDailyStats,
  getTodayDateKey,
  getUserNamespace,
  getUserStorageKey,
  loadAllTailoredResumesMeta,
  loadBaseResume,
  loadDailySendStats,
  loadUserProfile,
  loadUserWallet,
  saveDailySendStats,
  saveUserCredits,
  saveUserProfile,
} from "@/lib/resumeStore";
import {
  ContactStatus,
  DailySendStats,
  HrContact,
  ImportedSummaryMetrics,
  SavedTailoredResumeMeta,
  StoredBaseResumeMeta,
  SUPPORT_EMAIL,
  UserResumeProfile,
  WorkspaceBackupPayload,
} from "@/lib/types";

type ActiveTab = "contacts" | "tailor" | "compose" | "analytics";

export default function OutreachWorkspace() {
  const { data: session, status: sessionStatus } = useSession();
  const [activeTab, setActiveTab] = useState<ActiveTab>("contacts");
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);

  const activeGmailEmail = session?.user?.email?.trim().toLowerCase() || null;
  const userKey = useMemo(
    () => getUserNamespace(activeGmailEmail),
    [activeGmailEmail]
  );

  const [contacts, setContacts] = useState<HrContact[]>([]);
  const [importedSummary, setImportedSummary] =
    useState<ImportedSummaryMetrics | null>(null);
  const [loadingDefaultData, setLoadingDefaultData] = useState(true);
  const [defaultDataError, setDefaultDataError] = useState<string | null>(null);

  const [selectedContactId, setSelectedContactId] = useState<string | null>(
    null
  );
  const [checkedContactIds, setCheckedContactIds] = useState<string[]>([]);
  const [filteredContacts, setFilteredContacts] = useState<HrContact[]>([]);

  // Per-Gmail saved profile, base resume & company-specific tailored resumes (IndexedDB)
  const [userProfile, setUserProfile] = useState<UserResumeProfile | null>(
    null
  );
  const [baseResumeMeta, setBaseResumeMeta] =
    useState<StoredBaseResumeMeta | null>(null);
  const [baseResumeBytes, setBaseResumeBytes] = useState<Uint8Array | null>(
    null
  );
  const [tailoredResumes, setTailoredResumes] = useState<
    SavedTailoredResumeMeta[]
  >([]);

  // Shared notes piped into Email Composer
  const [tailoredNotes, setTailoredNotes] = useState("");

  // Per-Gmail prepaid credit balance, daily safety stats & modals
  const [credits, setCredits] = useState<number>(0);
  const [creditsUsed, setCreditsUsed] = useState<number>(0);
  const [dailyStats, setDailyStats] = useState<DailySendStats>(() =>
    createDefaultDailyStats()
  );
  const [buyCreditsOpen, setBuyCreditsOpen] = useState(false);
  const [bulkSendOpen, setBulkSendOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [heroDismissed, setHeroDismissed] = useState(false);
  const [followUpContext, setFollowUpContext] =
    useState<FollowUpContext | null>(null);

  const creditsRef = useRef(credits);
  const creditsUsedRef = useRef(creditsUsed);
  const dailyStatsRef = useRef(dailyStats);

  useEffect(() => {
    creditsRef.current = credits;
  }, [credits]);

  useEffect(() => {
    creditsUsedRef.current = creditsUsed;
  }, [creditsUsed]);

  useEffect(() => {
    dailyStatsRef.current = dailyStats;
  }, [dailyStats]);

  const googleConnected = Boolean(
    session?.user?.email && session?.accessToken && !session?.error
  );

  const loadPreloadedDataset = useCallback(async () => {
    setLoadingDefaultData(true);
    setDefaultDataError(null);
    try {
      const parsed = await fetchPreloadedContacts();
      setContacts(parsed.contacts);
      setImportedSummary(parsed.summary);
      setCheckedContactIds([]);
      if (parsed.contacts[0]) {
        setSelectedContactId(parsed.contacts[0].id);
      }
    } catch (err) {
      setDefaultDataError(
        err instanceof Error
          ? err.message
          : "Failed to load default HR contacts spreadsheet."
      );
    } finally {
      setLoadingDefaultData(false);
    }
  }, []);

  // Re-hydrate isolated per-Gmail user state whenever the signed-in Gmail changes
  useEffect(() => {
    if (sessionStatus === "loading") return;
    let cancelled = false;

    async function hydrateForUser() {
      setHydratedKey(null);
      setUserProfile(null);
      setBaseResumeMeta(null);
      setBaseResumeBytes(null);
      setTailoredResumes([]);
      setTailoredNotes("");
      setCheckedContactIds([]);

      const contactsKey = getUserStorageKey(userKey, "contacts");
      const summaryKey = getUserStorageKey(userKey, "summary");

      let loadedContactsFromLocal = false;
      try {
        const savedContacts = localStorage.getItem(contactsKey);
        if (savedContacts) {
          const parsed = JSON.parse(savedContacts) as HrContact[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setContacts(parsed);
            setSelectedContactId(parsed[0].id);
            loadedContactsFromLocal = true;
          }
        }
        const savedSummary = localStorage.getItem(summaryKey);
        if (savedSummary) {
          setImportedSummary(
            JSON.parse(savedSummary) as ImportedSummaryMetrics | null
          );
        } else {
          setImportedSummary(null);
        }
      } catch {
        // ignore
      }

      if (!loadedContactsFromLocal && !cancelled) {
        await loadPreloadedDataset();
      } else {
        setLoadingDefaultData(false);
      }

      const [profile, base, savedTailored, wallet, savedDailyStats] =
        await Promise.all([
          loadUserProfile(userKey),
          loadBaseResume(userKey),
          loadAllTailoredResumesMeta(userKey),
          loadUserWallet(userKey),
          loadDailySendStats(userKey),
        ]);

      if (!cancelled) {
        setUserProfile(profile);
        setBaseResumeMeta(base.meta);
        setBaseResumeBytes(base.bytes);
        setTailoredResumes(savedTailored);
        setCredits(wallet.credits);
        setCreditsUsed(wallet.creditsUsed);
        creditsRef.current = wallet.credits;
        creditsUsedRef.current = wallet.creditsUsed;
        setDailyStats(savedDailyStats);
        dailyStatsRef.current = savedDailyStats;
        setHydratedKey(userKey);
      }
    }

    hydrateForUser();
    return () => {
      cancelled = true;
    };
  }, [userKey, sessionStatus, loadPreloadedDataset]);

  // Persist user-scoped contact updates locally
  useEffect(() => {
    if (hydratedKey !== userKey || contacts.length === 0) return;
    try {
      localStorage.setItem(
        getUserStorageKey(userKey, "contacts"),
        JSON.stringify(contacts)
      );
    } catch {
      // ignore quota errors
    }
  }, [contacts, hydratedKey, userKey]);

  useEffect(() => {
    if (hydratedKey !== userKey) return;
    try {
      localStorage.setItem(
        getUserStorageKey(userKey, "summary"),
        JSON.stringify(importedSummary)
      );
    } catch {
      // ignore
    }
  }, [importedSummary, hydratedKey, userKey]);

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) ?? null,
    [contacts, selectedContactId]
  );

  const checkedContacts = useMemo(() => {
    const set = new Set(checkedContactIds);
    return contacts.filter((c) => set.has(c.id));
  }, [contacts, checkedContactIds]);

  const handleFilteredContactsChange = useCallback((filtered: HrContact[]) => {
    setFilteredContacts(filtered);
  }, []);

  function handleSelectContact(contact: HrContact) {
    setSelectedContactId(contact.id);
  }

  function handleComposeContact(contact: HrContact) {
    setSelectedContactId(contact.id);
    setFollowUpContext(null);
    const saved = tailoredResumes.find(
      (r) =>
        r.contactId === contact.id ||
        r.companyName.trim().toLowerCase() ===
          contact.companyName.trim().toLowerCase()
    );
    if (saved?.result?.outreachHighlights) {
      setTailoredNotes(saved.result.outreachHighlights);
    }
    setActiveTab("compose");
  }

  function handleFollowUpContact(contact: HrContact) {
    setSelectedContactId(contact.id);
    const formattedDate = contact.sentAt
      ? new Date(contact.sentAt).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "earlier";
    setFollowUpContext({
      contactId: contact.id,
      previousSentDate: formattedDate,
      previousRole: contact.role || userProfile?.defaultRole || "",
    });
    setActiveTab("compose");
  }

  const handleClearFollowUpContext = useCallback(() => {
    setFollowUpContext(null);
  }, []);

  function handleTailorForContact(contact: HrContact) {
    setSelectedContactId(contact.id);
    setActiveTab("tailor");
  }

  function handleUseTailoredInEmail(resume: SavedTailoredResumeMeta) {
    const matchedContact = contacts.find(
      (c) =>
        c.id === resume.contactId ||
        c.companyName.trim().toLowerCase() ===
          resume.companyName.trim().toLowerCase()
    );
    if (matchedContact) {
      setSelectedContactId(matchedContact.id);
    }
    if (resume.result?.outreachHighlights) {
      setTailoredNotes(resume.result.outreachHighlights);
    }
    setActiveTab("compose");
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

  const handleAddCredits = useCallback(
    async (creditsToAdd: number) => {
      const next = Math.max(0, creditsRef.current + Math.floor(creditsToAdd));
      creditsRef.current = next;
      setCredits(next);
      await saveUserCredits(userKey, next, creditsUsedRef.current);
    },
    [userKey]
  );

  const handleDeductCredits = useCallback(
    async (cost: number) => {
      const safeCost = Math.max(0, Math.floor(cost));
      const next = Math.max(0, creditsRef.current - safeCost);
      const nextUsed = creditsUsedRef.current + safeCost;
      creditsRef.current = next;
      creditsUsedRef.current = nextUsed;
      setCredits(next);
      setCreditsUsed(nextUsed);
      await saveUserCredits(userKey, next, nextUsed);
    },
    [userKey]
  );

  const handleRecordSentEmail = useCallback(async () => {
    const today = getTodayDateKey();
    const prev = dailyStatsRef.current;
    const baseCount = prev.date === today ? prev.sentCount : 0;
    const nextSentCount = baseCount + 1;
    const nextHistory = {
      ...(prev.history ?? {}),
      [today]: (prev.history?.[today] ?? 0) + 1,
    };
    const nextStats: DailySendStats = {
      date: today,
      sentCount: nextSentCount,
      dailyLimit: prev.dailyLimit,
      history: nextHistory,
    };
    dailyStatsRef.current = nextStats;
    setDailyStats(nextStats);
    await saveDailySendStats(userKey, nextStats);
  }, [userKey]);

  const handleUpdateDailyLimit = useCallback(
    async (limit: number) => {
      const safeLimit = Math.min(50, Math.max(10, Math.floor(limit || 25)));
      const nextStats: DailySendStats = {
        ...dailyStatsRef.current,
        dailyLimit: safeLimit,
      };
      dailyStatsRef.current = nextStats;
      setDailyStats(nextStats);
      await saveDailySendStats(userKey, nextStats);
    },
    [userKey]
  );

  const handleRestoreBackup = useCallback(
    async (payload: WorkspaceBackupPayload) => {
      setContacts(payload.contacts);
      if (payload.contacts[0]) {
        setSelectedContactId(payload.contacts[0].id);
      }
      setCheckedContactIds([]);
      setImportedSummary(payload.importedSummary);
      setTailoredNotes(payload.outreachNotes || "");

      if (payload.userProfile) {
        setUserProfile(payload.userProfile);
        await saveUserProfile(userKey, payload.userProfile);
      }

      const savedStats = await saveDailySendStats(userKey, payload.dailyStats);
      dailyStatsRef.current = savedStats;
      setDailyStats(savedStats);

      try {
        localStorage.setItem(
          getUserStorageKey(userKey, "contacts"),
          JSON.stringify(payload.contacts)
        );
        localStorage.setItem(
          getUserStorageKey(userKey, "summary"),
          JSON.stringify(payload.importedSummary)
        );
      } catch {
        // ignore quota errors
      }
    },
    [userKey]
  );

  function handleConnectGoogle() {
    void signIn(
      "google",
      { callbackUrl: window.location.href },
      { prompt: "select_account consent" }
    );
  }

  async function handleLockWorkspace() {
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
              Prepare Resume ({tailoredResumes.length})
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
            <button
              type="button"
              onClick={() => setActiveTab("analytics")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === "analytics"
                  ? "bg-white text-slate-950 shadow-2xs"
                  : "text-slate-600 hover:text-slate-950"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Analytics
            </button>
          </nav>

          {/* Right Controls: Credit Wallet, Backup, Google OAuth & PIN Lock */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBackupOpen(true)}
              title="Export or import workspace backup"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
            >
              <Database className="h-3.5 w-3.5 text-indigo-600" />
              Backup
            </button>
            {/* Credit Wallet Badge + Buy Credits */}
            <div className="inline-flex items-center overflow-hidden rounded-xl border border-amber-200 bg-amber-50/90">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-xs font-bold text-amber-950 tabular-nums">
                <Coins className="h-3.5 w-3.5 text-amber-600" />
                Credits: {credits}
              </span>
              <button
                type="button"
                onClick={() => setBuyCreditsOpen(true)}
                className="inline-flex items-center gap-1 border-l border-amber-200 bg-amber-100/80 px-2.5 py-1.5 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-200/80"
              >
                <Plus className="h-3 w-3" />
                Buy Credits
              </button>
            </div>

            {googleConnected ? (
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="max-w-[160px] truncate">
                    Connected: {session?.user?.email}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => signOut({ redirect: false })}
                  title="Disconnect Google account"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleConnectGoogle}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12S6.6 21.8 12 21.8c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z"
                  />
                </svg>
                Connect Gmail with Google
              </button>
            )}

            <button
              type="button"
              onClick={handleLockWorkspace}
              title="Lock workspace behind PIN"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
            >
              <Lock className="h-3.5 w-3.5" />
              Lock
            </button>
          </div>
        </div>

        {/* Selected Contact Quick-Context Strip (Masked Email) */}
        {selectedContact && (
          <div className="border-t border-slate-100 bg-slate-50/90">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6 lg:px-8">
              <div className="flex flex-wrap items-center gap-2 text-slate-700">
                <span className="font-semibold text-slate-500">Active:</span>
                <span className="font-bold text-slate-950">
                  {selectedContact.companyName}
                </span>
                <span className="font-mono text-slate-600">
                  ({maskEmail(selectedContact.hrEmail)})
                </span>
                {selectedContact.corporateOfficeLocation && (
                  <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[11px] text-slate-700">
                    {selectedContact.corporateOfficeLocation}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                {activeTab !== "tailor" && (
                  <button
                    type="button"
                    onClick={() => handleTailorForContact(selectedContact)}
                    className="text-[11px] font-semibold text-indigo-700 hover:underline"
                  >
                    Prepare &amp; Rename Resume →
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
        {/* Public Landing & Trust Hero (Shown when Google is not yet connected) */}
        {!googleConnected && !heroDismissed && sessionStatus !== "loading" && (
          <div className="mb-6">
            <PublicTrustHero
              onConnectGoogle={handleConnectGoogle}
              onDismiss={() => setHeroDismissed(true)}
            />
          </div>
        )}

        {activeTab === "contacts" && (
          <ContactManagerPanel
            contacts={contacts}
            setContacts={setContacts}
            importedSummary={importedSummary}
            setImportedSummary={setImportedSummary}
            loadingDefaultData={loadingDefaultData}
            defaultDataError={defaultDataError}
            onReloadPreloaded={loadPreloadedDataset}
            selectedContactId={selectedContactId}
            checkedContactIds={checkedContactIds}
            setCheckedContactIds={setCheckedContactIds}
            onFilteredContactsChange={handleFilteredContactsChange}
            tailoredResumes={tailoredResumes}
            onSelectContact={handleSelectContact}
            onComposeContact={handleComposeContact}
            onFollowUpContact={handleFollowUpContact}
            onTailorForContact={handleTailorForContact}
            onOpenBatchTailor={() => setActiveTab("tailor")}
            onOpenBulkSend={() => setBulkSendOpen(true)}
            onUpdateContactStatus={handleUpdateContactStatus}
          />
        )}

        {activeTab === "tailor" && (
          <ResumeTailorPanel
            userKey={userKey}
            activeGmailEmail={activeGmailEmail}
            userProfile={userProfile}
            onUserProfileUpdated={setUserProfile}
            baseResumeMeta={baseResumeMeta}
            baseResumeBytes={baseResumeBytes}
            onBaseResumeUpdated={(meta, bytes) => {
              setBaseResumeMeta(meta);
              setBaseResumeBytes(bytes);
            }}
            selectedContact={selectedContact}
            checkedContacts={checkedContacts}
            filteredContacts={filteredContacts}
            tailoredResumes={tailoredResumes}
            setTailoredResumes={setTailoredResumes}
            onJumpToContacts={() => setActiveTab("contacts")}
            onUseTailoredInEmail={handleUseTailoredInEmail}
          />
        )}

        {activeTab === "compose" && (
          <EmailComposerPanel
            selectedContact={selectedContact}
            contacts={contacts}
            onSelectContactId={setSelectedContactId}
            tailoredNotes={tailoredNotes}
            setTailoredNotes={setTailoredNotes}
            userProfile={userProfile}
            baseResumeText={baseResumeMeta?.text ?? ""}
            tailoredResumes={tailoredResumes}
            credits={credits}
            followUpContext={followUpContext}
            onClearFollowUpContext={handleClearFollowUpContext}
            onRecordSentEmail={handleRecordSentEmail}
            onDeductCredits={handleDeductCredits}
            onOpenBuyCredits={() => setBuyCreditsOpen(true)}
            onUpdateContactStatus={handleUpdateContactStatus}
          />
        )}

        {activeTab === "analytics" && (
          <AnalyticsPanel
            contacts={contacts}
            credits={credits}
            creditsUsed={creditsUsed}
            dailyStats={dailyStats}
            onOpenBuyCredits={() => setBuyCreditsOpen(true)}
          />
        )}
      </main>

      <BulkSendModal
        open={bulkSendOpen}
        onClose={() => setBulkSendOpen(false)}
        allContacts={contacts}
        selectedContacts={checkedContacts}
        credits={credits}
        dailyStats={dailyStats}
        userKey={userKey}
        userProfile={userProfile}
        baseResumeMeta={baseResumeMeta}
        baseResumeBytes={baseResumeBytes}
        senderName={userProfile?.fullName || session?.user?.name || ""}
        onUpdateDailyLimit={handleUpdateDailyLimit}
        onRecordSentEmail={handleRecordSentEmail}
        onDeductCredits={handleDeductCredits}
        onOpenBuyCredits={() => setBuyCreditsOpen(true)}
        onUpdateContactStatus={handleUpdateContactStatus}
        onPreparedResumeSaved={(meta) =>
          setTailoredResumes((prev) => [
            meta,
            ...prev.filter((item) => item.id !== meta.id),
          ])
        }
      />

      <DataBackupModal
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        activeGmailEmail={activeGmailEmail}
        contacts={contacts}
        importedSummary={importedSummary}
        userProfile={userProfile}
        outreachNotes={tailoredNotes}
        dailyStats={dailyStats}
        onRestoreBackup={handleRestoreBackup}
      />

      <BuyCreditsModal
        open={buyCreditsOpen}
        onClose={() => setBuyCreditsOpen(false)}
        currentCredits={credits}
        userEmail={activeGmailEmail}
        userName={userProfile?.fullName || session?.user?.name || ""}
        onCreditsAdded={handleAddCredits}
      />

      {/* Minimal Support & Razorpay Compliance Footer */}
      <footer className="border-t border-slate-200 bg-white py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-3">
            <span>HR Outreach Workspace</span>
            <span>·</span>
            <Link
              href="/privacy"
              className="font-medium text-slate-600 hover:text-slate-950 hover:underline"
            >
              Privacy Policy
            </Link>
            <span>·</span>
            <Link
              href="/terms"
              className="font-medium text-slate-600 hover:text-slate-950 hover:underline"
            >
              Terms
            </Link>
            <span>·</span>
            <Link
              href="/refunds"
              className="font-medium text-slate-600 hover:text-slate-950 hover:underline"
            >
              Refund Policy
            </Link>
            <span>·</span>
            <Link
              href="/contact"
              className="font-medium text-slate-600 hover:text-slate-950 hover:underline"
            >
              Contact
            </Link>
          </div>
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
