import { getDocumentProxy } from "unpdf";
import type { PdfLayoutInfo, PdfSkillsAnchor } from "./types";

interface TextBox {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rightX: number;
}

interface VisualLine {
  y: number;
  minX: number;
  maxX: number;
  height: number;
  text: string;
  items: TextBox[];
}

const SKILLS_LABEL_REGEX =
  /\b(certifications\s*&\s*skills|skills\s*&\s*certifications|core\s+competencies|technical\s+skills|key\s+skills|skills\s*&\s*tools|skills)\b/i;

const BANNER_EXCLUSION_REGEX =
  /extra-curricular|awards\s*,?\s*and\s*projects/i;

const NEXT_SECTION_REGEX =
  /^(projects|education|academic\s+history|experience|work\s+experience|professional\s+background|awards|achievements|languages|references|publications|interests|hobbies)\b/i;

function groupIntoVisualLines(items: TextBox[]): VisualLine[] {
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 2.5) return b.y - a.y;
    return a.x - b.x;
  });

  const lines: VisualLine[] = [];
  for (const item of sorted) {
    const existing = lines.find((l) => Math.abs(l.y - item.y) <= 2.8);
    if (existing) {
      existing.items.push(item);
      existing.minX = Math.min(existing.minX, item.x);
      existing.maxX = Math.max(existing.maxX, item.rightX);
      existing.height = Math.max(existing.height, item.height);
    } else {
      lines.push({
        y: item.y,
        minX: item.x,
        maxX: item.rightX,
        height: item.height,
        text: item.str,
        items: [item],
      });
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    let joined = "";
    let prevRight = -1;
    for (const it of line.items) {
      const s = it.str;
      if (!s) continue;
      if (joined && prevRight >= 0 && it.x - prevRight > 1.5 && !joined.endsWith(" ") && !s.startsWith(" ")) {
        joined += " ";
      }
      joined += s;
      prevRight = it.rightX;
    }
    line.text = joined.replace(/\s+/g, " ").trim();
  }

  return lines.sort((a, b) => b.y - a.y);
}

function median(values: number[], fallback: number): number {
  const valid = values
    .filter((v) => Number.isFinite(v) && v >= 6 && v <= 16)
    .sort((a, b) => a - b);
  if (valid.length === 0) return fallback;
  return valid[Math.floor(valid.length / 2)];
}

function findSkillsAnchorOnPage(
  pageIndex: number,
  pageWidth: number,
  pageHeight: number,
  items: TextBox[],
  leftMargin: number,
  rightMargin: number,
  medianFontSize: number
): PdfSkillsAnchor | null {
  if (items.length === 0) return null;

  // 1. Check for two-column sidebar label (e.g., "Certifications &" stacked above "Skills" in left column)
  const sidebarItems = items
    .filter((it) => it.x < pageWidth * 0.28)
    .sort((a, b) => b.y - a.y);

  let sidebarMatch: {
    labelTopY: number;
    labelBottomY: number;
    labelRightX: number;
    isTwoColumn: boolean;
  } | null = null;

  for (let i = 0; i < sidebarItems.length; i++) {
    const curr = sidebarItems[i];
    if (BANNER_EXCLUSION_REGEX.test(curr.str)) continue;

    // Check single item or two vertically adjacent sidebar items (e.g. "Certifications &" + "Skills")
    const next = sidebarItems[i + 1];
    const combinedWithNext =
      next && Math.abs(curr.y - next.y) <= 18 && Math.abs(curr.x - next.x) <= 20
        ? `${curr.str} ${next.str}`
        : "";

    const matchedCombined =
      combinedWithNext &&
      !BANNER_EXCLUSION_REGEX.test(combinedWithNext) &&
      SKILLS_LABEL_REGEX.test(combinedWithNext);

    const matchedSingle =
      !matchedCombined &&
      SKILLS_LABEL_REGEX.test(curr.str) &&
      curr.str.length <= 40;

    if (matchedCombined || matchedSingle) {
      const labelRightX = matchedCombined
        ? Math.max(curr.rightX, next.rightX)
        : curr.rightX;
      const labelTopY = curr.y + curr.height;
      const labelBottomY = matchedCombined ? next.y : curr.y;

      // Check if there are body items in a right column aligned near this sidebar label
      const rightColNear = items.filter(
        (it) =>
          it.x >= labelRightX + 4 &&
          it.y <= labelTopY + 95 &&
          it.y >= labelBottomY - 95
      );

      if (rightColNear.length >= 2) {
        sidebarMatch = {
          labelTopY,
          labelBottomY,
          labelRightX,
          isTwoColumn: true,
        };
        break;
      }
    }
  }

  if (sidebarMatch) {
    // Find the next sidebar section label below this label (e.g., "Projects")
    const nextSidebarHeading = sidebarItems.find(
      (it) =>
        it.y < sidebarMatch!.labelBottomY - 12 &&
        NEXT_SECTION_REGEX.test(it.str.trim())
    );

    // Find upper boundary (e.g., banner line like "EXTRA-CURRICULAR: ...")
    const upperBanner = items
      .filter(
        (it) =>
          it.y > sidebarMatch!.labelTopY + 4 &&
          (BANNER_EXCLUSION_REGEX.test(it.str) ||
            (it.x < pageWidth * 0.25 && it.width > pageWidth * 0.4))
      )
      .sort((a, b) => a.y - b.y)[0];

    const upperBoundY = upperBanner
      ? upperBanner.y - 2
      : sidebarMatch.labelTopY + 140;

    // Also look for any next-section heading in the right column below the sidebar label
    let lowerBoundY = nextSidebarHeading
      ? nextSidebarHeading.y + nextSidebarHeading.height + 8
      : 28;

    // Right column items that belong to this Certifications & Skills row
    const rightColCandidates = items
      .filter(
        (it) =>
          it.x >= sidebarMatch!.labelRightX + 4 &&
          it.y < upperBoundY &&
          it.y > lowerBoundY
      )
      .sort((a, b) => b.y - a.y);

    // If a next sidebar heading like "Projects" is vertically centered in its own row,
    // its right-column title ("Financial Modelling & Valuation Project...") sits slightly ABOVE the sidebar label!
    // Detect a noticeable vertical gap (> 16 pt) right above the next sidebar heading and cut before that row.
    if (nextSidebarHeading && rightColCandidates.length > 1) {
      const rightLines = groupIntoVisualLines(rightColCandidates);
      for (let idx = rightLines.length - 1; idx > 0; idx--) {
        const lineAbove = rightLines[idx - 1];
        const lineBelow = rightLines[idx];
        const gap = lineAbove.y - (lineBelow.y + lineBelow.height);
        if (
          gap >= 14 &&
          lineBelow.y <= nextSidebarHeading.y + 42
        ) {
          lowerBoundY = lineBelow.y + lineBelow.height + 6;
          break;
        }
      }
    }

    const skillsBodyItems = rightColCandidates.filter(
      (it) => it.y >= lowerBoundY
    );

    if (skillsBodyItems.length > 0) {
      const contentX = Math.min(...skillsBodyItems.map((it) => it.x));
      const contentRightX = Math.max(
        rightMargin,
        ...skillsBodyItems.map((it) => it.rightX)
      );
      const lastLineY = Math.min(...skillsBodyItems.map((it) => it.y));
      const nextSectionTopY = nextSidebarHeading ? lowerBoundY : null;
      const availableGapPt =
        nextSectionTopY !== null
          ? Math.max(0, lastLineY - nextSectionTopY)
          : Math.max(0, lastLineY - 28);

      return {
        pageIndex,
        contentX,
        contentRightX: Math.min(pageWidth - 20, contentRightX),
        lastLineY,
        nextSectionTopY,
        availableGapPt,
        fontSize: Math.min(
          10,
          Math.max(7.5, median(skillsBodyItems.map((it) => it.height), medianFontSize))
        ),
        isTwoColumn: true,
      };
    }
  }

  // 2. Fallback: single-column stacked Skills heading
  const lines = groupIntoVisualLines(items);
  const headingIdx = lines.findIndex(
    (l) =>
      l.text.length <= 45 &&
      !BANNER_EXCLUSION_REGEX.test(l.text) &&
      SKILLS_LABEL_REGEX.test(l.text)
  );

  if (headingIdx === -1) return null;

  const headingLine = lines[headingIdx];
  let nextSectionLine: VisualLine | null = null;
  const bodyLines: VisualLine[] = [];

  for (let i = headingIdx + 1; i < lines.length; i++) {
    const candidate = lines[i];
    if (
      candidate.text.length <= 45 &&
      NEXT_SECTION_REGEX.test(candidate.text) &&
      !candidate.text.includes(":")
    ) {
      nextSectionLine = candidate;
      break;
    }
    bodyLines.push(candidate);
  }

  const lastLineY =
    bodyLines.length > 0
      ? Math.min(...bodyLines.map((l) => l.y))
      : headingLine.y;
  const contentX =
    bodyLines.length > 0
      ? Math.min(...bodyLines.map((l) => l.minX))
      : Math.max(leftMargin, headingLine.minX);
  const nextSectionTopY = nextSectionLine
    ? nextSectionLine.y + nextSectionLine.height + 6
    : null;
  const availableGapPt =
    nextSectionTopY !== null
      ? Math.max(0, lastLineY - nextSectionTopY)
      : Math.max(0, lastLineY - 28);

  return {
    pageIndex,
    contentX,
    contentRightX: Math.min(pageWidth - 20, rightMargin),
    lastLineY,
    nextSectionTopY,
    availableGapPt,
    fontSize: Math.min(
      10,
      Math.max(
        7.5,
        median(
          bodyLines.map((l) => l.height),
          medianFontSize
        )
      )
    ),
    isTwoColumn: false,
  };
}

/**
 * Extracts both clean line-preserved resume text (preserving date hyphens/dashes)
 * AND exact PDF layout coordinates using unpdf's getDocumentProxy (Vercel serverless safe).
 */
export async function analyzePdfResume(bytes: Uint8Array): Promise<{
  text: string;
  layout: PdfLayoutInfo;
}> {
  // Always clone before passing to pdfjs/unpdf so the caller's ArrayBuffer is never detached
  const cloned = new Uint8Array(bytes.byteLength);
  cloned.set(bytes);
  const proxy = await getDocumentProxy(cloned);
  const pageCount = proxy.numPages;

  const pageTextBlocks: string[] = [];
  let skillsAnchor: PdfSkillsAnchor | null = null;

  let lastPageWidth = 595.28;
  let lastPageHeight = 841.89;
  let lastLeftMargin = 36;
  let lastRightMargin = 559;
  let lastLowestTextY = 120;
  let lastMedianFontSize = 9;

  for (let p = 1; p <= pageCount; p++) {
    const page = await proxy.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();

    const boxes: TextBox[] = [];
    for (const rawItem of textContent.items) {
      if (!("str" in rawItem)) continue;
      const str = rawItem.str;
      if (!str || !str.trim()) continue;

      const x = Number(rawItem.transform?.[4] ?? 0);
      const y = Number(rawItem.transform?.[5] ?? 0);
      const height = Math.abs(
        Number(rawItem.height || rawItem.transform?.[3] || rawItem.transform?.[0] || 9)
      );
      const width = Math.abs(Number(rawItem.width || str.length * height * 0.5));

      boxes.push({
        str,
        x,
        y,
        width,
        height,
        rightX: x + width,
      });
    }

    const lines = groupIntoVisualLines(boxes);
    // Preserve dashes and hyphens cleanly (e.g., "April 2024 – June 2025")
    const pageText = lines.map((l) => l.text).join("\n");
    pageTextBlocks.push(pageText);

    const leftMargin =
      boxes.length > 0
        ? Math.max(16, Math.min(...boxes.map((b) => b.x)))
        : 36;
    const rightMargin =
      boxes.length > 0
        ? Math.min(viewport.width - 16, Math.max(...boxes.map((b) => b.rightX)))
        : viewport.width - 36;
    const lowestTextY =
      boxes.length > 0 ? Math.min(...boxes.map((b) => b.y)) : 120;
    const medianFontSize = median(
      boxes.map((b) => b.height),
      9
    );

    if (!skillsAnchor) {
      skillsAnchor = findSkillsAnchorOnPage(
        p - 1,
        viewport.width,
        viewport.height,
        boxes,
        leftMargin,
        rightMargin,
        medianFontSize
      );
    }

    if (p === pageCount) {
      lastPageWidth = viewport.width;
      lastPageHeight = viewport.height;
      lastLeftMargin = leftMargin;
      lastRightMargin = rightMargin;
      lastLowestTextY = lowestTextY;
      lastMedianFontSize = medianFontSize;
    }
  }

  return {
    text: pageTextBlocks.join("\n\n").trim(),
    layout: {
      pageCount,
      lastPageIndex: Math.max(0, pageCount - 1),
      pageWidth: lastPageWidth,
      pageHeight: lastPageHeight,
      leftMargin: lastLeftMargin,
      rightMargin: lastRightMargin,
      lowestTextY: lastLowestTextY,
      medianFontSize: lastMedianFontSize,
      skillsAnchor,
    },
  };
}
