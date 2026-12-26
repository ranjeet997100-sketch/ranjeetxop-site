/**
 * Masks an email address for UI display while keeping the domain readable.
 * Examples:
 * - "harsh@companyname.com" -> "h***h@companyname.com"
 * - "harshita.thapa@airtelbank.com" -> "h*****a@airtelbank.com"
 * - "hr@company.com" -> "h***@company.com"
 */
export function maskEmail(email: string): string {
  const trimmed = email.trim();
  if (!trimmed) return "";

  const atIndex = trimmed.indexOf("@");
  if (atIndex === -1) return trimmed;

  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);

  if (!domain) return trimmed;
  if (local.length <= 2) {
    return `${local[0] ?? "*"}***@${domain}`;
  }

  const starsCount = Math.min(Math.max(local.length - 2, 3), 5);
  return `${local[0]}${"*".repeat(starsCount)}${local[local.length - 1]}@${domain}`;
}

const GENERIC_HR_LOCAL_PARTS = new Set([
  "hr",
  "hrs",
  "hiring",
  "career",
  "careers",
  "jobs",
  "job",
  "recruit",
  "recruiter",
  "recruiting",
  "recruitment",
  "talent",
  "ta",
  "people",
  "info",
  "contact",
  "hello",
  "admin",
  "support",
  "team",
  "office",
  "campus",
  "intern",
  "internships",
  "apply",
  "resume",
  "resumes",
  "cv",
  "india",
  "mail",
  "noreply",
]);

/**
 * Extracts a polite first name from a personal HR email (e.g. "neha.dalvi@5paisa.com" -> "Neha"),
 * or falls back cleanly to "Hiring Team" for generic/team inboxes.
 */
export function extractHrFirstName(email: string): string {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || !trimmed.includes("@")) return "Hiring Team";

  const local = trimmed.slice(0, trimmed.indexOf("@"));
  // Ignore masked emails if passed accidentally
  if (local.includes("*")) return "Hiring Team";

  const firstToken = local.split(/[._+-]+/)[0] ?? "";
  if (
    firstToken.length < 3 ||
    firstToken.length > 20 ||
    !/^[a-z]+$/.test(firstToken) ||
    GENERIC_HR_LOCAL_PARTS.has(firstToken) ||
    GENERIC_HR_LOCAL_PARTS.has(local.replace(/[._+-]+/g, ""))
  ) {
    return "Hiring Team";
  }

  return firstToken.charAt(0).toUpperCase() + firstToken.slice(1);
}

function normalizeSlugPart(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Formats a standardized, lowercase, underscore-separated resume filename:
 * `${first}_${last}_${company}_resume.${ext}`
 * Example: ("Ranjeet", "Sharma", "5paisa", "pdf") -> "ranjeet_sharma_5paisa_resume.pdf"
 */
export function formatResumeFilename(
  firstName: string,
  lastName: string,
  companyName: string,
  ext = "pdf"
): string {
  const first = normalizeSlugPart(firstName) || "candidate";
  const last = normalizeSlugPart(lastName);
  const company = normalizeSlugPart(companyName) || "company";
  const cleanExt = ext.trim().replace(/^\.+/, "").toLowerCase() || "pdf";

  const base = [first, last, company, "resume"]
    .filter(Boolean)
    .join("_")
    .replace(/_+/g, "_");

  return `${base}.${cleanExt}`;
}

/**
 * Splits a full name string into clean normalized firstName and lastName.
 */
export function splitFullName(fullName: string): {
  firstName: string;
  lastName: string;
} {
  const tokens = fullName
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/[^a-zA-Z0-9'-]/g, ""))
    .filter(Boolean);

  if (tokens.length === 0) {
    return { firstName: "", lastName: "" };
  }
  if (tokens.length === 1) {
    return { firstName: tokens[0], lastName: "" };
  }
  return {
    firstName: tokens[0],
    lastName: tokens[tokens.length - 1],
  };
}
