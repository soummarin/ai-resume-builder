import type { FileMethod } from "@/features/analytics/analytics";
import { UserError } from "@/lib/errors/user-error";

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_FILES = ".pdf,.docx,.txt,.png,.jpg,.jpeg";
const MAX_XML_BYTES = 30 * 1024 * 1024;

export type ScanMime = "application/pdf" | "image/png" | "image/jpeg";
type FileKind = "pdf" | "docx" | "txt" | ScanMime;

/** Decides from the content, because names and reported types are often wrong. */
export function detectKind(bytes: Uint8Array): FileKind {
  const starts = (...signature: number[]) => signature.every((byte, i) => bytes[i] === byte);
  if (starts(0x25, 0x50, 0x44, 0x46)) return "pdf";
  if (starts(0x50, 0x4b, 0x03, 0x04)) return "docx";
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0xd0, 0xcf, 0x11, 0xe0))
    throw new UserError("Old .doc files are not supported. Save it as .docx or PDF and try again.");
  if (bytes.subarray(0, 4000).includes(0) && !starts(0xff, 0xfe) && !starts(0xfe, 0xff))
    throw new UserError("This file type is not supported. Use PDF, DOCX, TXT, PNG or JPG.");
  return "txt";
}

export function tidy(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00a0\t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

function readNode(node: Element, out: string[]) {
  for (const child of Array.from(node.children)) {
    // Word stores text boxes twice; the fallback copy would duplicate them.
    if (child.localName === "Fallback") continue;
    if (child.namespaceURI !== WORD) {
      readNode(child, out);
      continue;
    }
    if (child.localName === "t") out.push(child.textContent ?? "");
    else if (child.localName === "tab") out.push(" ");
    else if (child.localName === "br" || child.localName === "cr") out.push("\n");
    else if (child.localName === "noBreakHyphen") out.push("-");
    else if (child.localName === "p") {
      if (child.getElementsByTagNameNS(WORD, "numPr").length) out.push("• ");
      readNode(child, out);
      out.push("\n");
    } else if (child.localName !== "del") readNode(child, out);
  }
}

export async function readDocx(bytes: Uint8Array): Promise<string> {
  const { unzipSync, strFromU8 } = await import("fflate");
  const damaged = () =>
    new UserError("This Word file could not be read. Save it again as .docx, or as PDF.");
  let xml: string;
  try {
    const parts = unzipSync(bytes, {
      filter: (entry) => entry.name === "word/document.xml" && entry.originalSize <= MAX_XML_BYTES,
    });
    if (!parts["word/document.xml"]) throw damaged();
    xml = strFromU8(parts["word/document.xml"]);
  } catch {
    throw damaged();
  }
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw damaged();
  const out: string[] = [];
  readNode(doc.documentElement, out);
  return tidy(out.join(""));
}

export async function readPdf(bytes: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  try {
    // pdf.js takes ownership of the buffer, and a scan is still needed afterwards.
    const { text } = await extractText(await getDocumentProxy(bytes.slice()), {
      mergePages: false,
    });
    return tidy(text.join("\n\n"));
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException")
      throw new UserError("This PDF is password protected. Remove the password and try again.");
    throw new UserError("This PDF could not be read. Export it again or paste the text.");
  }
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

type ReadScan = (file: { mime: ScanMime; base64: string }) => Promise<{ text: string }>;

/**
 * Turns a CV into text. PDF, DOCX and TXT never leave the browser; only scans and photos, which
 * contain no text to extract, are sent for transcription through `readScan`.
 */
export async function readCvFile(
  file: File,
  readScan: ReadScan | null,
): Promise<{ text: string; method: FileMethod }> {
  if (file.size > MAX_FILE_BYTES) throw new UserError("This file is too large (5 MB at most).");
  if (file.size === 0) throw new UserError("This file is empty.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectKind(bytes);
  if (kind === "txt") {
    const encoding = bytes[0] === 0xff ? "utf-16le" : bytes[0] === 0xfe ? "utf-16be" : "utf-8";
    return finish(tidy(new TextDecoder(encoding).decode(bytes)), "txt");
  }
  if (kind === "docx") return finish(await readDocx(bytes), "docx");
  if (kind === "pdf") {
    const text = await readPdf(bytes);
    if (text.length >= 50) return { text, method: "pdf" };
  }
  if (!readScan)
    throw new UserError(
      "This file is a scan or photo. Sign in to have it read, or paste the text.",
    );
  const mime = kind === "pdf" ? "application/pdf" : kind;
  const { text } = await readScan({ mime, base64: toBase64(bytes) });
  return finish(tidy(text), "scan");
}

function finish(text: string, method: FileMethod) {
  if (!text) throw new UserError("No text was found in this file. Please paste it instead.");
  return { text, method };
}
