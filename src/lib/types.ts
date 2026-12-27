export type ContactStatus =
  | "Draft"
  | "Sending"
  | "Sent"
  | "Failed"
  | "Replied"
  | "Interview"
  | "Bounced";

export interface JdMatchResult {
  matchScore: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  verdict: string;
}

export interface SubjectLineOption {
  style: "Direct & Formal" | "Achievement-Led" | "Short & Punchy";
  subject: string;
}

export interface DailySendStats {
  date: string; // YYYY-MM-DD
  sentCount: number;
  dailyLimit: number; // default 25, editable up to 50
  history: Record<string, number>; // YYYY-MM-DD -> sent count
}

export interface WorkspaceBackupPayload {
  version: 1;
  exportedAt: string;
  userEmail: string | null;
  contacts: HrContact[];
  importedSummary: ImportedSummaryMetrics | null;
  userProfile: UserResumeProfile | null;
  outreachNotes: string;
  dailyStats: DailySendStats;
}

export type EmailTone = "Formal" | "Concise" | "Follow-up";

export type BaseResumeFormat = "pdf" | "docx" | "txt";

export interface HrContact {
  id: string;
  sNo: number;
  companyName: string;
  hrEmail: string;
  corporateOfficeLocation: string;
  role: string;
  category: string;
  status: ContactStatus;
  sentAt: string;
  lastError?: string;
}

export interface ImportedSummaryMetrics {
  totalUniqueEmails?: number;
  totalUniqueCompanies?: number;
  rawSummaryRows: Array<{ label: string; value: string }>;
}

export interface UserResumeProfile {
  firstName: string;
  lastName: string;
  fullName: string;
  defaultRole: string;
  skills: string[];
  summary: string;
  updatedAt: string;
}

export interface TailoredResumeResult {
  domainFocus: string;
  updatedSkillsSection: string[];
  safeSkillsAdded: string[];
  skillsRationale: string;
  outreachHighlights: string;
}

export interface PdfSkillsAnchor {
  pageIndex: number;
  contentX: number;
  contentRightX: number;
  lastLineY: number;
  nextSectionTopY: number | null;
  availableGapPt: number;
  fontSize: number;
  isTwoColumn: boolean;
}

export interface PdfLayoutInfo {
  pageCount: number;
  lastPageIndex: number;
  pageWidth: number;
  pageHeight: number;
  leftMargin: number;
  rightMargin: number;
  lowestTextY: number;
  medianFontSize: number;
  skillsAnchor: PdfSkillsAnchor | null;
}

export interface StoredBaseResumeMeta {
  fileName: string;
  format: BaseResumeFormat;
  mimeType: string;
  text: string;
  uploadedAt: string;
  sizeBytes: number;
  pdfLayout?: PdfLayoutInfo | null;
}

export interface SavedTailoredResumeMeta {
  id: string;
  userKey: string;
  contactId: string;
  companyName: string;
  fileName: string;
  format: BaseResumeFormat;
  mimeType: string;
  role: string;
  category: string;
  generatedAt: string;
  sizeBytes: number;
  result?: TailoredResumeResult;
}

export interface GeneratedEmailResult {
  subject: string;
  body: string;
}

export const DEFAULT_CATEGORIES = [
  "FinTech",
  "Finance",
  "Equity Research",
  "Banking Ops",
  "KYC / Compliance",
  "Analytics",
  "Consulting",
  "Other",
] as const;

export const SUPPORT_EMAIL = "ranjeet997100@gmail.com";
