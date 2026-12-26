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
