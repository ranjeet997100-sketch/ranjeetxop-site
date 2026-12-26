import JSZip from "jszip";
import { formatResumeFilename } from "./format";
import type { BaseResumeFormat } from "./types";

export interface PreparedResumeFile {
  fileName: string;
  format: BaseResumeFormat;
  mimeType: string;
  bytes: Uint8Array;
}

function defaultMimeForFormat(format: BaseResumeFormat): string {
  if (format === "pdf") return "application/pdf";
  if (format === "docx") {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  return "text/plain";
}

/**
 * Forwards the EXACT untouched uploaded resume bytes (PDF, DOCX, or TXT)
 * without modifying, patching, or redrawing a single byte — renaming ONLY
 * the filename to `firstname_lastname_companyname_resume.<originalExt>`.
 */
export function buildRenamedOriginalResumeFile(params: {
  firstName: string;
  lastName: string;
  companyName: string;
  baseFormat: BaseResumeFormat;
  baseMimeType?: string;
  baseBytes: Uint8Array | null;
  baseResumeText?: string;
}): PreparedResumeFile {
  const {
    firstName,
    lastName,
    companyName,
    baseFormat,
    baseMimeType,
    baseBytes,
    baseResumeText,
  } = params;

  const fileName = formatResumeFilename(
    firstName,
    lastName,
    companyName,
    baseFormat
  );
  const mimeType = baseMimeType || defaultMimeForFormat(baseFormat);

  if (baseBytes && baseBytes.byteLength > 0) {
    const untouchedCopy = new Uint8Array(baseBytes.byteLength);
    untouchedCopy.set(baseBytes);
    return {
      fileName,
      format: baseFormat,
      mimeType,
      bytes: untouchedCopy,
    };
  }

  if (baseFormat === "txt" && baseResumeText) {
    return {
      fileName,
      format: "txt",
      mimeType: "text/plain",
      bytes: new TextEncoder().encode(baseResumeText),
    };
  }

  throw new Error(
    "Original resume file bytes were not found in browser storage. Please click 'Replace Resume' to upload your resume once."
  );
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
