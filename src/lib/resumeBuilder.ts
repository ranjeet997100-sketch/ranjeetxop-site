import JSZip from "jszip";
import { PDFDocument, PDFFont, StandardFonts, rgb } from "pdf-lib";
import { formatResumeFilename } from "./format";
import type {
  BaseResumeFormat,
  PdfLayoutInfo,
  TailoredResumeResult,
} from "./types";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Sanitizes text for pdf-lib StandardFonts (WinAnsi) while PRESERVING
 * bullet (`•` U+2022), en-dash (`–` U+2013), em-dash (`—` U+2014), and hyphens (`-`)
 * so date ranges like "April 2024 – June 2025" never collapse or lose dashes.
 */
function sanitizeForPdfWinAnsi(text: string): string {
  return text
    .replace(/₹/g, "Rs. ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u25CF\u25AA\u2023\uF0B7]/g, "\u2022")
    .replace(/\u00A0/g, " ")
    .replace(/\t/g, "  ")
    .replace(/[^\x20-\x7E\xA1-\xFF\u2013\u2014\u2022\n]/g, "");
}

function cleanSkillPhrase(skill: string): string {
  return skill
    .trim()
    .replace(/^[-•*,.;:\s]+/, "")
    .replace(/[,.;:\s]+$/, "")
    .trim();
}

function filterNewSafeSkills(
  resumeText: string,
  safeSkillsAdded: string[]
): string[] {
  const lowerResume = resumeText.toLowerCase();
  const seen = new Set<string>();
  const fresh: string[] = [];

  for (const raw of safeSkillsAdded) {
    const cleaned = cleanSkillPhrase(raw);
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

function wrapTextToWidth(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Wraps a bold prefix ("• Role-Relevant Skills: ") followed by bullet-separated skills
 * ("Skill 1 • Skill 2 • ...") cleanly inside maxWidth, returning lines with prefix on line 0.
 */
function layoutLabeledSkillsBlock(params: {
  prefix: string;
  skills: string[];
  boldFont: PDFFont;
  regularFont: PDFFont;
  fontSize: number;
  maxWidth: number;
}): { firstLineRemainder: string; extraLines: string[] } {
  const { prefix, skills, boldFont, regularFont, fontSize, maxWidth } = params;
  const prefixWidth = boldFont.widthOfTextAtSize(prefix, fontSize);
  const firstLineAvail = Math.max(40, maxWidth - prefixWidth);
  const joined = sanitizeForPdfWinAnsi(skills.join(" \u2022 "));

  const words = joined.split(/\s+/).filter(Boolean);
  let firstLine = "";
  let wordIdx = 0;

  while (wordIdx < words.length) {
    const next = firstLine ? `${firstLine} ${words[wordIdx]}` : words[wordIdx];
    if (regularFont.widthOfTextAtSize(next, fontSize) <= firstLineAvail) {
      firstLine = next;
      wordIdx++;
    } else {
      break;
    }
  }

  const remainingText = words.slice(wordIdx).join(" ");
  const extraLines = remainingText
    ? wrapTextToWidth(remainingText, regularFont, fontSize, maxWidth)
    : [];

  return { firstLineRemainder: firstLine, extraLines };
}

/**
 * TRUE FORMAT-PRESERVING PDF TAILORING:
 * Loads the EXACT original uploaded PDF bytes via PDFDocument.load(basePdfBytes),
 * preserving 100% of original tables, two-column headers, borders, shading, fonts,
 * contact headers, and date hyphens. Draws ONLY the newly added safe skills either:
 * - Option A: In-place inside the Skills / Certifications & Skills block whitespace
 * - Option B: Cleanly below the bottom border / in the bottom whitespace margin (never overlapping)
 */
async function buildFormatPreservingPdf(params: {
  basePdfBytes: Uint8Array;
  baseResumeText: string;
  companyName: string;
  tailor: TailoredResumeResult;
  pdfLayout?: PdfLayoutInfo | null;
}): Promise<Uint8Array> {
  const { basePdfBytes, baseResumeText, companyName, tailor, pdfLayout } =
    params;

  const safeCopy = new Uint8Array(basePdfBytes.byteLength);
  safeCopy.set(basePdfBytes);
  const pdfDoc = await PDFDocument.load(safeCopy, {
    ignoreEncryption: true,
  });

  const newSkills = filterNewSafeSkills(
    baseResumeText,
    tailor.safeSkillsAdded.length > 0
      ? tailor.safeSkillsAdded
      : tailor.updatedSkillsSection
  ).slice(0, 8);

  // Always enrich PDF metadata for ATS indexers
  pdfDoc.setSubject(tailor.domainFocus || `Application for ${companyName}`);
  pdfDoc.setKeywords(
    [...tailor.updatedSkillsSection, ...newSkills]
      .map(cleanSkillPhrase)
      .filter(Boolean)
      .slice(0, 20)
  );

  if (newSkills.length === 0) {
    return pdfDoc.save();
  }

  const pages = pdfDoc.getPages();
  if (pages.length === 0) {
    return pdfDoc.save();
  }

  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const darkInk = rgb(0.08, 0.09, 0.12);

  // Option A: True In-Place placement inside existing Skills / Certifications & Skills whitespace
  const anchor = pdfLayout?.skillsAnchor ?? null;
  if (anchor && anchor.pageIndex >= 0 && anchor.pageIndex < pages.length) {
    const targetPage = pages[anchor.pageIndex];
    const fontSize = Math.min(9.2, Math.max(7.8, anchor.fontSize));
    const lineHeight = fontSize * 1.32;
    const maxWidth = Math.max(140, anchor.contentRightX - anchor.contentX);
    const prefix = "\u2022 Role-Relevant Skills: ";

    const { firstLineRemainder, extraLines } = layoutLabeledSkillsBlock({
      prefix,
      skills: newSkills,
      boldFont,
      regularFont,
      fontSize,
      maxWidth,
    });

    const totalLines = 1 + extraLines.length;
    const neededHeight = totalLines * lineHeight;

    // Require >= 10 pt vertical clearance above next section / divider so we NEVER collide with a border
    if (anchor.availableGapPt >= neededHeight + 10) {
      let y = anchor.lastLineY - lineHeight - 3;
      const x = anchor.contentX;

      targetPage.drawText(prefix, {
        x,
        y,
        size: fontSize,
        font: boldFont,
        color: darkInk,
      });

      if (firstLineRemainder) {
        const prefixWidth = boldFont.widthOfTextAtSize(prefix, fontSize);
        targetPage.drawText(firstLineRemainder, {
          x: x + prefixWidth,
          y,
          size: fontSize,
          font: regularFont,
          color: darkInk,
        });
      }

      for (const extra of extraLines) {
        y -= lineHeight;
        targetPage.drawText(extra, {
          x: x + 8,
          y,
          size: fontSize,
          font: regularFont,
          color: darkInk,
        });
      }

      return pdfDoc.save();
    }
  }

  // Option B: Clean Bottom-of-Page Whitespace Block (zero overlap with existing tables/columns)
  const lastPageIndex =
    pdfLayout && pdfLayout.lastPageIndex < pages.length
      ? pdfLayout.lastPageIndex
      : pages.length - 1;
  const lastPage = pages[lastPageIndex];
  const { width: pageWidth } = lastPage.getSize();

  const leftMargin = pdfLayout
    ? Math.max(18, Math.min(pdfLayout.leftMargin, pageWidth * 0.2))
    : 28;
  const rightMargin = pdfLayout
    ? Math.min(pageWidth - 18, Math.max(pdfLayout.rightMargin, pageWidth * 0.8))
    : pageWidth - 28;
  const maxWidth = Math.max(200, rightMargin - leftMargin);
  const lowestTextY = pdfLayout?.lowestTextY ?? 60;
  const bottomWhitespace = Math.max(0, lowestTextY - 14);

  const fontSize = Math.min(
    8.8,
    Math.max(7.6, pdfLayout?.medianFontSize ?? 8.5)
  );
  const lineHeight = fontSize * 1.35;
  const prefix = "Additional Role-Relevant Skills: ";

  const { firstLineRemainder, extraLines } = layoutLabeledSkillsBlock({
    prefix,
    skills: newSkills,
    boldFont,
    regularFont,
    fontSize,
    maxWidth,
  });

  const blockHeight = (1 + extraLines.length) * lineHeight;

  if (bottomWhitespace >= blockHeight + 22) {
    // Generous clean whitespace below the bottom section (e.g., below Projects)
    const ruleY = lowestTextY - 14;
    lastPage.drawLine({
      start: { x: leftMargin, y: ruleY },
      end: { x: rightMargin, y: ruleY },
      thickness: 0.5,
      color: rgb(0.78, 0.82, 0.86),
    });

    let y = ruleY - 13;
    lastPage.drawText(prefix, {
      x: leftMargin,
      y,
      size: fontSize,
      font: boldFont,
      color: darkInk,
    });

    if (firstLineRemainder) {
      const prefixWidth = boldFont.widthOfTextAtSize(prefix, fontSize);
      lastPage.drawText(firstLineRemainder, {
        x: leftMargin + prefixWidth,
        y,
        size: fontSize,
        font: regularFont,
        color: darkInk,
      });
    }

    for (const extra of extraLines) {
      y -= lineHeight;
      lastPage.drawText(extra, {
        x: leftMargin,
        y,
        size: fontSize,
        font: regularFont,
        color: darkInk,
      });
    }
  } else if (bottomWhitespace >= 10) {
    // Tightly packed page: draw a compact single-line footer strip strictly inside the bottom margin
    const footerSize = 7.2;
    const footerY = Math.max(9, Math.min(16, lowestTextY - 11));
    const compactPrefix = "Role-Relevant Skills: ";
    const compactPrefixWidth = boldFont.widthOfTextAtSize(
      compactPrefix,
      footerSize
    );
    const availWidth = Math.max(80, maxWidth - compactPrefixWidth);

    // Fit as many clean bullet-separated skills as fit on 1 line without clipping
    const fittedSkills: string[] = [];
    for (const s of newSkills) {
      const candidate = sanitizeForPdfWinAnsi(
        [...fittedSkills, s].join(" \u2022 ")
      );
      if (regularFont.widthOfTextAtSize(candidate, footerSize) <= availWidth) {
        fittedSkills.push(s);
      } else {
        break;
      }
    }

    if (fittedSkills.length > 0) {
      lastPage.drawText(compactPrefix, {
        x: leftMargin,
        y: footerY,
        size: footerSize,
        font: boldFont,
        color: rgb(0.18, 0.21, 0.26),
      });
      lastPage.drawText(
        sanitizeForPdfWinAnsi(fittedSkills.join(" \u2022 ")),
        {
          x: leftMargin + compactPrefixWidth,
          y: footerY,
          size: footerSize,
          font: regularFont,
          color: rgb(0.18, 0.21, 0.26),
        }
      );
    }
  }

  return pdfDoc.save();
}

/**
 * STRICT SKILLS-ONLY DOCX PATCHER:
 * Loads the exact uploaded .docx ZIP via JSZip and inserts ONLY a clean new
 * bulleted paragraph for Role-Relevant Skills right inside the existing
 * CERTIFICATIONS & SKILLS / Skills cell/section — NEVER modifying <w:tbl>,
 * <w:tc> columns, borders, fonts, or gluing commas onto existing sentences.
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
  const newSkills = filterNewSafeSkills(
    baseResumeText,
    tailor.safeSkillsAdded
  ).slice(0, 8);

  if (newSkills.length === 0) {
    return baseDocxBytes;
  }

  const skillsDisplay = newSkills.join(" \u2022 ");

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
    /\b(certifications\s*&\s*skills|skills\s*&\s*certifications|skills|core competencies|key skills|technical skills|competencies|proficiencies)\b/i;
  const bannerExclusion = /extra-curricular|awards\s*,?\s*and\s*projects/i;
  const nextSectionRegex =
    /^(projects|education|academic\s+history|experience|work\s+experience|awards|languages|references)\b/i;

  let insertAfterIdx = -1;
  for (let i = 0; i < paragraphs.length; i++) {
    const txt = paragraphs[i].plainText;
    if (!txt || bannerExclusion.test(txt)) continue;

    if (skillsHeadingRegex.test(txt)) {
      // Walk forward to the last paragraph of this Skills block/table cell before the next section
      let lastBodyIdx = i;
      for (let j = i + 1; j < Math.min(i + 12, paragraphs.length); j++) {
        const nextTxt = paragraphs[j].plainText;
        if (!nextTxt) continue;
        if (nextSectionRegex.test(nextTxt)) break;
        // Stop if we crossed out of the current table row (</w:tr> between paragraphs)
        const between = xml.slice(paragraphs[j - 1].end, paragraphs[j].start);
        if (between.includes("</w:tr>")) break;
        lastBodyIdx = j;
      }
      insertAfterIdx = lastBodyIdx;
      break;
    }
  }

  let updatedXml = xml;

  if (insertAfterIdx !== -1) {
    const anchorP = paragraphs[insertAfterIdx];
    const pPrMatch = anchorP.full.match(/<w:pPr>[\s\S]*?<\/w:pPr>/);
    const pPr = pPrMatch ? pPrMatch[0] : "";
    const rPrMatches = Array.from(
      anchorP.full.matchAll(/<w:rPr>[\s\S]*?<\/w:rPr>/g)
    );
    const baseRPr =
      rPrMatches.length > 0 ? rPrMatches[rPrMatches.length - 1][0] : "";
    const boldRPr = baseRPr
      ? baseRPr.includes("<w:b")
        ? baseRPr
        : baseRPr.replace("</w:rPr>", "<w:b/></w:rPr>")
      : "<w:rPr><w:b/></w:rPr>";

    // Clean standalone paragraph inside the exact same table cell / section — never gluing ", " onto a period
    const newParagraph = `<w:p>${pPr}<w:r>${boldRPr}<w:t xml:space="preserve">\u2022 Role-Relevant Skills: </w:t></w:r><w:r>${baseRPr}<w:t xml:space="preserve">${escapeXml(
      skillsDisplay
    )}</w:t></w:r></w:p>`;

    updatedXml =
      xml.slice(0, anchorP.end) + newParagraph + xml.slice(anchorP.end);
  } else {
    const fallbackP = `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Role-Relevant Skills: </w:t></w:r><w:r><w:t xml:space="preserve">${escapeXml(
      skillsDisplay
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
 * Plain-text (.txt) upload fallback ONLY (never called when original .pdf bytes exist).
 * Preserves date hyphens/dashes verbatim and appends new skills on a clean bulleted line.
 */
async function buildSkillsOnlyPdfFromPlainText(
  baseResumeText: string,
  companyName: string,
  tailor: TailoredResumeResult
): Promise<Uint8Array> {
  const newSkills = filterNewSafeSkills(
    baseResumeText,
    tailor.safeSkillsAdded
  ).slice(0, 8);
  const rawLines = baseResumeText.replace(/\r\n/g, "\n").split("\n");

  const outputLines = [...rawLines];
  if (newSkills.length > 0) {
    outputLines.push("");
    outputLines.push(
      `\u2022 Role-Relevant Skills: ${newSkills.join(" \u2022 ")}`
    );
  }

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${companyName} - Resume`);
  pdfDoc.setSubject(tailor.domainFocus || `Application for ${companyName}`);
  pdfDoc.setKeywords(
    [...tailor.updatedSkillsSection, ...newSkills].slice(0, 20)
  );

  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 44;
  const marginTop = 44;
  const marginBottom = 42;
  const maxWidth = pageWidth - marginX * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - marginTop;

  function ensureSpace(neededHeight: number) {
    if (cursorY - neededHeight < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - marginTop;
    }
  }

  let firstNonEmpty = false;
  for (const rawLine of outputLines) {
    const clean = sanitizeForPdfWinAnsi(rawLine).trim();
    if (!clean) {
      cursorY -= 6;
      continue;
    }
    const fontSize = !firstNonEmpty ? 14 : 9.5;
    const font = !firstNonEmpty ? boldFont : regularFont;
    firstNonEmpty = true;

    const wrapped = wrapTextToWidth(clean, font, fontSize, maxWidth);
    for (const wLine of wrapped) {
      ensureSpace(fontSize * 1.45);
      page.drawText(wLine, {
        x: marginX,
        y: cursorY,
        size: fontSize,
        font,
        color: rgb(0.1, 0.13, 0.19),
      });
      cursorY -= fontSize * 1.4;
    }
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
  pdfLayout?: PdfLayoutInfo | null;
}): Promise<BuiltTailoredResumeFile> {
  const {
    firstName,
    lastName,
    companyName,
    baseFormat,
    baseBytes,
    baseResumeText,
    tailor,
    pdfLayout,
  } = params;

  // 1. Original .docx -> surgical XML patch preserving all Word tables, columns & styles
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

  // 2. Original .pdf -> TRUE format-preserving PDFDocument.load(baseBytes) with surgical Skills-only overlay
  if (baseFormat === "pdf") {
    if (!baseBytes || baseBytes.byteLength === 0) {
      throw new Error(
        "Original PDF file bytes are missing from browser storage. Please click 'Replace Resume' to re-upload your PDF so formatting can be preserved."
      );
    }
    const pdfBytes = await buildFormatPreservingPdf({
      basePdfBytes: baseBytes,
      baseResumeText,
      companyName,
      tailor,
      pdfLayout,
    });
    return {
      fileName: formatResumeFilename(firstName, lastName, companyName, "pdf"),
      format: "pdf",
      mimeType: "application/pdf",
      bytes: pdfBytes,
    };
  }

  // 3. Plain-text (.txt) upload fallback ONLY
  const pdfBytes = await buildSkillsOnlyPdfFromPlainText(
    baseResumeText,
    companyName,
    tailor
  );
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
