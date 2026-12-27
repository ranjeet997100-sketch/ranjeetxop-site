import * as XLSX from "xlsx";
import { ContactStatus, HrContact, ImportedSummaryMetrics } from "@/lib/types";

export const CONTACTS_SHEET_NAME = "Sent HR Contacts";
export const SUMMARY_SHEET_NAME = "Summary";
export const DEFAULT_EXCEL_FILENAME = "sent_job_applications_hr_contacts.xlsx";
export const PRELOADED_EXCEL_URL = "/data/sent_job_applications_hr_contacts.xlsx";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function computeDuplicateEmailSet(contacts: HrContact[]): Set<string> {
  const counts = new Map<string, number>();
  for (const c of contacts) {
    const norm = normalizeEmail(c.hrEmail);
    if (!norm) continue;
    counts.set(norm, (counts.get(norm) ?? 0) + 1);
  }
  const duplicates = new Set<string>();
  for (const [email, count] of counts.entries()) {
    if (count > 1) duplicates.add(email);
  }
  return duplicates;
}

export function computeContactMetrics(contacts: HrContact[]) {
  const uniqueEmails = new Set<string>();
  const uniqueCompanies = new Set<string>();
  let sentCount = 0;
  let draftCount = 0;
  let failedCount = 0;
  let repliedCount = 0;
  let interviewCount = 0;
  let bouncedCount = 0;
  let followUpDueCount = 0;

  for (const c of contacts) {
    const email = normalizeEmail(c.hrEmail);
    if (email) uniqueEmails.add(email);
    const company = c.companyName.trim().toLowerCase();
    if (company) uniqueCompanies.add(company);

    if (c.status === "Sent") {
      sentCount++;
      if (isFollowUpDue(c)) followUpDueCount++;
    } else if (c.status === "Failed") failedCount++;
    else if (c.status === "Replied") repliedCount++;
    else if (c.status === "Interview") interviewCount++;
    else if (c.status === "Bounced") bouncedCount++;
    else draftCount++;
  }

  const duplicateEmailSet = computeDuplicateEmailSet(contacts);
  const duplicateRowCount = contacts.filter((c) =>
    duplicateEmailSet.has(normalizeEmail(c.hrEmail))
  ).length;

  return {
    totalRows: contacts.length,
    totalUniqueEmails: uniqueEmails.size,
    totalUniqueCompanies: uniqueCompanies.size,
    duplicateEmailCount: duplicateEmailSet.size,
    duplicateRowCount,
    sentCount,
    draftCount,
    failedCount,
    repliedCount,
    interviewCount,
    bouncedCount,
    followUpDueCount,
  };
}

export function getDaysSinceSent(sentAt: string): number | null {
  if (!sentAt?.trim()) return null;
  const parsed = Date.parse(sentAt);
  if (Number.isNaN(parsed)) return null;
  const diffMs = Date.now() - parsed;
  if (diffMs < 0) return 0;
  return Math.floor(diffMs / (24 * 60 * 60 * 1000));
}

export function isFollowUpDue(contact: HrContact): boolean {
  if (contact.status !== "Sent") return false;
  const days = getDaysSinceSent(contact.sentAt);
  return days !== null && days >= 7;
}

/**
 * Maps normalized companyName -> days since most recent Sent email at that company
 * within the last 14 days (used to warn and prevent double-emailing the same company).
 */
export function getRecentCompanyContactDays(
  contacts: HrContact[],
  windowDays = 14
): Map<string, number> {
  const map = new Map<string, number>();
  for (const c of contacts) {
    if (
      c.status !== "Sent" &&
      c.status !== "Replied" &&
      c.status !== "Interview"
    ) {
      continue;
    }
    const companyKey = c.companyName.trim().toLowerCase();
    if (!companyKey) continue;

    const days = getDaysSinceSent(c.sentAt);
    // If marked Sent/Replied/Interview without a timestamp, treat as 0d (recently contacted)
    const effectiveDays = days === null ? 0 : days;
    if (effectiveDays <= windowDays) {
      const existing = map.get(companyKey);
      if (existing === undefined || effectiveDays < existing) {
        map.set(companyKey, effectiveDays);
      }
    }
  }
  return map;
}

function getColumnValue(
  row: Record<string, unknown>,
  candidates: string[]
): string {
  const normalizedKeys = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    normalizedKeys.set(k.trim().toLowerCase().replace(/\s+/g, " "), v);
  }
  for (const candidate of candidates) {
    const found = normalizedKeys.get(candidate.toLowerCase());
    if (found !== undefined && found !== null && String(found).trim() !== "") {
      return String(found).trim();
    }
  }
  return "";
}

function parseStatus(raw: string): ContactStatus {
  const lower = raw.trim().toLowerCase();
  if (lower === "sent") return "Sent";
  if (lower === "replied") return "Replied";
  if (lower === "interview") return "Interview";
  if (lower === "bounced") return "Bounced";
  if (lower === "failed") return "Failed";
  if (lower === "sending") return "Sending";
  return "Draft";
}

function parseSummarySheet(sheet: XLSX.WorkSheet): ImportedSummaryMetrics {
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
  });

  let totalUniqueEmails: number | undefined;
  let totalUniqueCompanies: number | undefined;
  const rawSummaryRows: Array<{ label: string; value: string }> = [];

  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const label = String(row[0] ?? "").trim();
    const value = String(row[1] ?? "").trim();
    if (!label && !value) continue;

    rawSummaryRows.push({ label, value });

    const lower = label.toLowerCase();
    const numericVal = Number(value.replace(/[^0-9.-]/g, ""));
    if (!Number.isNaN(numericVal) && value !== "") {
      if (lower.includes("unique") && lower.includes("email")) {
        totalUniqueEmails = numericVal;
      } else if (lower.includes("unique") && lower.includes("compan")) {
        totalUniqueCompanies = numericVal;
      }
    }
  }

  return {
    totalUniqueEmails,
    totalUniqueCompanies,
    rawSummaryRows,
  };
}

export interface ParsedWorkbookResult {
  contacts: HrContact[];
  summary: ImportedSummaryMetrics | null;
  sourceSheetName: string;
}

export function parseContactsArrayBuffer(
  buffer: ArrayBuffer
): ParsedWorkbookResult {
  const workbook = XLSX.read(buffer, { type: "array" });

  // Locate Sheet 1 ("Sent HR Contacts") and explicitly ignore "Summary" when reading contacts
  const exactContactsSheet = workbook.SheetNames.find(
    (name) => name.trim().toLowerCase() === CONTACTS_SHEET_NAME.toLowerCase()
  );
  const summarySheetName = workbook.SheetNames.find(
    (name) => name.trim().toLowerCase() === SUMMARY_SHEET_NAME.toLowerCase()
  );

  const nonSummaryFirstSheet = workbook.SheetNames.find(
    (name) => name.trim().toLowerCase() !== SUMMARY_SHEET_NAME.toLowerCase()
  );

  const targetSheetName =
    exactContactsSheet ?? nonSummaryFirstSheet ?? workbook.SheetNames[0];

  if (!targetSheetName) {
    throw new Error("The workbook does not contain any readable sheets.");
  }

  const contactsSheet = workbook.Sheets[targetSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    contactsSheet,
    { defval: "" }
  );

  const contacts: HrContact[] = [];
  rawRows.forEach((row, index) => {
    const companyName = getColumnValue(row, [
      "Company Name",
      "Company",
      "Organization",
    ]);
    const hrEmail = getColumnValue(row, [
      "HR Email",
      "Email",
      "HR Contact Email",
      "Recruiter Email",
    ]);
    const corporateOfficeLocation = getColumnValue(row, [
      "Corporate Office Location",
      "Location",
      "Office Location",
      "City",
    ]);

    if (!companyName && !hrEmail && !corporateOfficeLocation) {
      return;
    }

    const sNoRaw = getColumnValue(row, ["S.No.", "S.No", "Sr. No.", "No."]);
    const parsedSNo = Number(sNoRaw);
    const sNo =
      Number.isFinite(parsedSNo) && parsedSNo > 0
        ? parsedSNo
        : contacts.length + 1;

    const role = getColumnValue(row, ["Role", "Target Role", "Position"]);
    const category = getColumnValue(row, ["Category", "Sector", "Domain"]);
    const statusRaw = getColumnValue(row, ["Status", "Outreach Status"]);
    const sentAt = getColumnValue(row, ["Sent At", "Sent Date", "Timestamp"]);

    // Stable deterministic-friendly ID for preloaded & imported rows
    const stableSlug = `${companyName}-${hrEmail}-${index}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 48);

    contacts.push({
      id: `hr-${sNo}-${stableSlug}`,
      sNo,
      companyName,
      hrEmail,
      corporateOfficeLocation,
      role,
      category,
      status: statusRaw ? parseStatus(statusRaw) : "Draft",
      sentAt,
    });
  });

  const summary =
    summarySheetName && workbook.Sheets[summarySheetName]
      ? parseSummarySheet(workbook.Sheets[summarySheetName])
      : null;

  return {
    contacts,
    summary,
    sourceSheetName: targetSheetName,
  };
}

export async function parseContactsFile(
  file: File
): Promise<ParsedWorkbookResult> {
  const buffer = await file.arrayBuffer();
  return parseContactsArrayBuffer(buffer);
}

export async function fetchPreloadedContacts(): Promise<ParsedWorkbookResult> {
  const res = await fetch(PRELOADED_EXCEL_URL, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(
      `Unable to load default contact list (${res.status} ${res.statusText}).`
    );
  }
  const buffer = await res.arrayBuffer();
  return parseContactsArrayBuffer(buffer);
}

export function exportContactsToExcel(
  contacts: HrContact[],
  filename = DEFAULT_EXCEL_FILENAME,
  includeFullReportColumns = false
): void {
  const metrics = computeContactMetrics(contacts);

  const contactRows = contacts.map((c, idx) => {
    const baseRow: Record<string, string | number> = {
      "S.No.": idx + 1,
      "Company Name": c.companyName,
      "HR Email": c.hrEmail,
      "Corporate Office Location": c.corporateOfficeLocation,
      Role: c.role,
      Category: c.category,
      Status: c.status,
      "Sent At": c.sentAt,
    };

    if (includeFullReportColumns) {
      const days = c.status === "Sent" ? getDaysSinceSent(c.sentAt) : null;
      baseRow["Follow-up Due"] = isFollowUpDue(c) ? "Yes (7d+)" : "No";
      baseRow["Days Since Sent"] = days !== null ? days : "";
    }

    return baseRow;
  });

  const contactsSheet = XLSX.utils.json_to_sheet(
    contactRows.length > 0
      ? contactRows
      : [
          {
            "S.No.": "",
            "Company Name": "",
            "HR Email": "",
            "Corporate Office Location": "",
            Role: "",
            Category: "",
            Status: "",
            "Sent At": "",
          },
        ]
  );

  contactsSheet["!cols"] = [
    { wch: 8 },
    { wch: 28 },
    { wch: 32 },
    { wch: 26 },
    { wch: 22 },
    { wch: 18 },
    { wch: 14 },
    { wch: 24 },
    ...(includeFullReportColumns ? [{ wch: 16 }, { wch: 16 }] : []),
  ];

  const summaryRows = [
    { Metric: "Total Unique Emails", Value: metrics.totalUniqueEmails },
    { Metric: "Total Unique Companies", Value: metrics.totalUniqueCompanies },
    { Metric: "Total Contact Rows", Value: metrics.totalRows },
    { Metric: "Duplicate Emails Detected", Value: metrics.duplicateEmailCount },
    { Metric: "Emails Sent", Value: metrics.sentCount },
    { Metric: "Follow-up Due (7d+)", Value: metrics.followUpDueCount },
    { Metric: "Replied", Value: metrics.repliedCount },
    { Metric: "Interview", Value: metrics.interviewCount },
    { Metric: "Bounced", Value: metrics.bouncedCount },
    { Metric: "Draft / Pending", Value: metrics.draftCount },
    { Metric: "Failed", Value: metrics.failedCount },
    { Metric: "Last Exported At", Value: new Date().toISOString() },
  ];

  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet["!cols"] = [{ wch: 28 }, { wch: 26 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, contactsSheet, CONTACTS_SHEET_NAME);
  XLSX.utils.book_append_sheet(workbook, summarySheet, SUMMARY_SHEET_NAME);

  XLSX.writeFile(workbook, filename);
}
