import JSZip from "jszip";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { formatResumeFilename } from "@/lib/format";
import { BaseResumeFormat, TailoredResumeResult } from "@/lib/types";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizeForPdfWinAnsi(text: string): string {
  return text
    .replace(/₹/g, "Rs. ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2022\u25CF\u25AA\u2023]/g, "-")
    .replace(/\u00A0/g, " ")
    .replace(/\t/g, "  ")
    .replace(/[^\x20-\x7E\xA1-\xFF\n]/g, "");
}

function filterNewSafeSkills(
  resumeText: string,
  safeSkillsAdded: string[]
): string[] {
  const lowerResume = resumeText.toLowerCase();
  const seen = new Set<string>();
  const fresh: string[] = [];

  for (const skill of safeSkillsAdded) {
    const cleaned = skill.trim();
    if (!cleaned) continue;
    const norm = cleaned.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    if (!lowerResume.includes(norm)) {
      fresh.push(cleaned);
    }
  }
  return fresh;
}

/**
 * STRICT SKILLS-ONLY DOCX PATCHER:
 * Loads the exact uploaded .docx ZIP via JSZip and patches ONLY the Skills
 * paragraph text inside word/document.xml, preserving every original font,
 * table, margin, header, work history bullet, date, and degree 100% untouched.
 */
async function buildSkillsOnlyDocx(
  baseDocxBytes: Uint8Array,
  baseResumeText: string,
  tailor: TailoredResumeResult
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(baseDocxBytes);
  const docFile = zip.file("word/document.xml");
  if (!docFile) {
    return baseDocxBytes;
  }

  const xml = await docFile.async("string");
  const newSkills = filterNewSafeSkills(baseResumeText, tailor.safeSkillsAdded);

  if (newSkills.length === 0) {
    return baseDocxBytes;
  }

  const skillsAdditionText = newSkills.join(", ");

  const paragraphRegex = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
  const paragraphs: Array<{
    full: string;
    start: number;
    end: number;
    plainText: string;
  }> = [];

  let match: RegExpExecArray | null;
  while ((match = paragraphRegex.exec(xml)) !== null) {
    const full = match[0];
    const textMatches = Array.from(
      full.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)
    );
    const plainText = textMatches
      .map((m) => m[1])
      .join("")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .trim();

    paragraphs.push({
      full,
      start: match.index,
      end: match.index + full.length,
      plainText,
    });
  }

  const skillsHeadingRegex =
    /\b(skills|core competencies|key skills|technical skills|competencies|proficiencies|skills\s*&\s*tools)\b/i;

  let targetIdx = -1;
  for (let i = 0; i < paragraphs.length; i++) {
    const txt = paragraphs[i].plainText;
    if (!txt) continue;

    if (skillsHeadingRegex.test(txt)) {
      if (txt.includes(":") && txt.split(":")[1].trim().length > 4) {
        targetIdx = i;
        break;
      }
      for (let j = i + 1; j < Math.min(i + 4, paragraphs.length); j++) {
        if (paragraphs[j].plainText.length > 4) {
          targetIdx = j;
          break;
        }
      }
      if (targetIdx !== -1) break;
    }
  }

  let updatedXml = xml;

  if (targetIdx !== -1) {
    const targetP = paragraphs[targetIdx];
    const rPrMatches = Array.from(
      targetP.full.matchAll(/<w:rPr>[\s\S]*?<\/w:rPr>/g)
    );
    const lastRPr =
      rPrMatches.length > 0 ? rPrMatches[rPrMatches.length - 1][0] : "";

    const separator = /[,;|•]\s*$/.test(targetP.plainText) ? " " : ", ";
    const appendedRun = `<w:r>${lastRPr}<w:t xml:space="preserve">${escapeXml(
      separator + skillsAdditionText
    )}</w:t></w:r>`;

    const closeIdx = targetP.full.lastIndexOf("</w:p>");
    const patchedParagraph =
      targetP.full.slice(0, closeIdx) + appendedRun + "</w:p>";

    updatedXml =
      xml.slice(0, targetP.start) + patchedParagraph + xml.slice(targetP.end);
  } else {
    // Fallback if no explicit Skills paragraph exists: append a clean Skills paragraph before sectPr/body close
    const fallbackP = `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Skills: </w:t></w:r><w:r><w:t xml:space="preserve">${escapeXml(
      (tailor.updatedSkillsSection.length > 0
        ? tailor.updatedSkillsSection
        : newSkills
      ).join(", ")
    )}</w:t></w:r></w:p>`;
    const sectIdx = xml.lastIndexOf("<w:sectPr");
    const bodyEndIdx = xml.lastIndexOf("</w:body>");
    const insertAt = sectIdx !== -1 ? sectIdx : bodyEndIdx;
    if (insertAt !== -1) {
      updatedXml = xml.slice(0, insertAt) + fallbackP + xml.slice(insertAt);
    }
  }

  zip.file("word/document.xml", updatedXml);
  return zip.generateAsync({ type: "uint8array" });
}

/**
 * STRICT SKILLS-ONLY PDF EXPORTER:
 * Preserves the exact extracted line order, headings, employers, dates, degrees,
 * and experience wording verbatim — modifying ONLY the Skills section text.
 */
async function buildSkillsOnlyPdf(
  baseResumeText: string,
  companyName: string,
  tailor: TailoredResumeResult
): Promise<Uint8Array> {
  const newSkills = filterNewSafeSkills(baseResumeText, tailor.safeSkillsAdded);
  const rawLines = baseResumeText.replace(/\r\n/g, "\n").split("\n");

  const skillsHeadingRegex =
    /^(?:skills|core competencies|key skills|technical skills|competencies|proficiencies|skills\s*&\s*tools)\b/i;
  const nextSectionRegex =
    /^(?:summary|profile|objective|experience|work experience|professional experience|internships|education|certifications|projects|achievements|awards|publications|languages|references)\b/i;

  let skillsUpdated = false;
  const outputLines: string[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const trimmed = line.trim();

    if (!skillsUpdated && skillsHeadingRegex.test(trimmed)) {
      // Case 1: Inline "Skills: Excel, Financial Modeling, ..."
      if (trimmed.includes(":") && trimmed.split(":")[1].trim().length > 4) {
        if (newSkills.length > 0) {
          const sep = /[,;|]\s*$/.test(trimmed) ? " " : ", ";
          outputLines.push(`${trimmed}${sep}${newSkills.join(", ")}`);
        } else {
          outputLines.push(line);
        }
        skillsUpdated = true;
        continue;
      }

      // Case 2: Standalone "SKILLS" heading followed by skill lines until next section
      outputLines.push(line);
      let j = i + 1;
      let lastSkillLineIdx = -1;
      const skillBodyLines: string[] = [];

      while (j < rawLines.length) {
        const candidate = rawLines[j].trim();
        if (
          candidate &&
          candidate.length <= 42 &&
          ((candidate === candidate.toUpperCase() &&
            /[A-Z]{3,}/.test(candidate) &&
            !candidate.includes(",") &&
            !candidate.includes("@")) ||
            (nextSectionRegex.test(candidate) && !candidate.includes(":")))
        ) {
          break;
        }
        skillBodyLines.push(rawLines[j]);
        if (candidate) lastSkillLineIdx = skillBodyLines.length - 1;
        j++;
      }

      if (lastSkillLineIdx !== -1 && newSkills.length > 0) {
        const targetLine = skillBodyLines[lastSkillLineIdx].trimEnd();
        const sep = /[,;|]\s*$/.test(targetLine) ? " " : ", ";
        skillBodyLines[lastSkillLineIdx] = `${targetLine}${sep}${newSkills.join(
          ", "
        )}`;
      } else if (lastSkillLineIdx === -1 && tailor.updatedSkillsSection.length > 0) {
        skillBodyLines.push(tailor.updatedSkillsSection.join(", "));
      }

      outputLines.push(...skillBodyLines);
      skillsUpdated = true;
      i = j - 1;
      continue;
    }

    outputLines.push(line);
  }

  if (!skillsUpdated && (newSkills.length > 0 || tailor.updatedSkillsSection.length > 0)) {
    outputLines.push("");
    outputLines.push("SKILLS");
    outputLines.push(
      (tailor.updatedSkillsSection.length > 0
        ? tailor.updatedSkillsSection
        : newSkills
      ).join(", ")
    );
  }

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${companyName} - Resume`);
  pdfDoc.setSubject(tailor.domainFocus || `Application for ${companyName}`);
  pdfDoc.setKeywords(
    [...tailor.updatedSkillsSection, ...tailor.safeSkillsAdded].slice(0, 20)
  );

  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4 width
  const pageHeight = 841.89; // A4 height
  const marginX = 44;
  const marginTop = 44;
  const marginBottom = 42;
  const maxWidth = pageWidth - marginX * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - marginTop;

  const sectionHeaderRegex =
    /^(?:summary|profile|objective|experience|work experience|professional experience|internships|education|certifications|skills|core competencies|key skills|technical skills|projects|achievements|awards|publications|languages)\b/i;

  function ensureSpace(neededHeight: number) {
    if (cursorY - neededHeight < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - marginTop;
    }
  }

  function wrapWords(
    text: string,
    font: typeof regularFont,
    size: number,
    widthLimit: number
  ): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length === 0) return [""];
    const lines: string[] = [];
    let current = words[0];

    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, size) <= widthLimit) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
    return lines;
  }

  let firstNonEmptySeen = false;

  for (const rawLine of outputLines) {
    const clean = sanitizeForPdfWinAnsi(rawLine).trim();

    if (!clean) {
      cursorY -= 6;
      continue;
    }

    const isTitleLine = !firstNonEmptySeen;
    firstNonEmptySeen = true;

    const isAllCapsHeading =
      clean.length <= 42 &&
      clean === clean.toUpperCase() &&
      /[A-Z]{3,}/.test(clean) &&
      !clean.includes("@") &&
      !clean.includes(",");
    const isKnownHeading =
      clean.length <= 42 &&
      sectionHeaderRegex.test(clean) &&
      !clean.includes(":");

    if (isTitleLine) {
      const fontSize = 15;
      const wrapped = wrapWords(clean, boldFont, fontSize, maxWidth);
      for (const wLine of wrapped) {
        ensureSpace(20);
        page.drawText(wLine, {
          x: marginX,
          y: cursorY,
          size: fontSize,
          font: boldFont,
          color: rgb(0.06, 0.09, 0.16),
        });
        cursorY -= 19;
      }
      cursorY -= 2;
      continue;
    }

    if (isAllCapsHeading || isKnownHeading) {
      cursorY -= 5;
      ensureSpace(22);
      const fontSize = 10.5;
      page.drawText(clean.toUpperCase(), {
        x: marginX,
        y: cursorY,
        size: fontSize,
        font: boldFont,
        color: rgb(0.08, 0.12, 0.22),
      });
      cursorY -= 4;
      page.drawLine({
        start: { x: marginX, y: cursorY },
        end: { x: pageWidth - marginX, y: cursorY },
        thickness: 0.6,
        color: rgb(0.78, 0.82, 0.88),
      });
      cursorY -= 12;
      continue;
    }

    const isBullet = /^[-*]\s+/.test(clean);
    const bodyText = isBullet ? clean.replace(/^[-*]\s+/, "") : clean;
    const indent = isBullet ? 12 : 0;
    const fontSize = 9.5;
    const lineHeight = 13;

    const wrapped = wrapWords(bodyText, regularFont, fontSize, maxWidth - indent);
    wrapped.forEach((wLine, idx) => {
      ensureSpace(lineHeight + 2);
      if (isBullet && idx === 0) {
        page.drawText("-", {
          x: marginX + 2,
          y: cursorY,
          size: fontSize,
          font: boldFont,
          color: rgb(0.2, 0.25, 0.33),
        });
      }
      page.drawText(wLine, {
        x: marginX + indent,
        y: cursorY,
        size: fontSize,
        font: regularFont,
        color: rgb(0.12, 0.16, 0.23),
      });
      cursorY -= lineHeight;
    });
  }

  return pdfDoc.save();
}

export interface BuiltTailoredResumeFile {
  fileName: string;
  format: "pdf" | "docx";
  mimeType: string;
  bytes: Uint8Array;
}

export async function buildCompanyTailoredResumeFile(params: {
  firstName: string;
  lastName: string;
  companyName: string;
  baseFormat: BaseResumeFormat;
  baseBytes: Uint8Array | null;
  baseResumeText: string;
  tailor: TailoredResumeResult;
}): Promise<BuiltTailoredResumeFile> {
  const {
    firstName,
    lastName,
    companyName,
    baseFormat,
    baseBytes,
    baseResumeText,
    tailor,
  } = params;

  if (baseFormat === "docx" && baseBytes && baseBytes.byteLength > 0) {
    const docxBytes = await buildSkillsOnlyDocx(
      baseBytes,
      baseResumeText,
      tailor
    );
    return {
      fileName: formatResumeFilename(firstName, lastName, companyName, "docx"),
      format: "docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      bytes: docxBytes,
    };
  }

  const pdfBytes = await buildSkillsOnlyPdf(baseResumeText, companyName, tailor);
  return {
    fileName: formatResumeFilename(firstName, lastName, companyName, "pdf"),
    format: "pdf",
    mimeType: "application/pdf",
    bytes: pdfBytes,
  };
}

export async function buildTailoredResumesZip(
  files: Array<{ fileName: string; bytes: Uint8Array }>
): Promise<Blob> {
  const zip = new JSZip();
  for (const f of files) {
    zip.file(f.fileName, f.bytes);
  }
  return zip.generateAsync({ type: "blob" });
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
