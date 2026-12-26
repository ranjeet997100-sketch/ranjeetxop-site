export type ContactStatus = "Draft" | "Sending" | "Sent" | "Failed";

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

export interface StoredBaseResumeMeta {
  fileName: string;
  format: BaseResumeFormat;
  mimeType: string;
  text: string;
  uploadedAt: string;
  sizeBytes: number;
}

export interface SavedTailoredResumeMeta {
  id: string;
  userKey: string;
  contactId: string;
  companyName: string;
  fileName: string;
  format: "pdf" | "docx";
  mimeType: string;
  role: string;
  category: string;
  generatedAt: string;
  sizeBytes: number;
  result: TailoredResumeResult;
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
