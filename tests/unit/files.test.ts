// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import { detectKind, readCvFile, readDocx } from "@/features/documents/files";
import { makeDocx, makePdf } from "../support/documents";

const file = (bytes: Uint8Array | string, name: string) => {
  const data = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  return {
    name,
    size: data.length,
    arrayBuffer: async () => data.slice().buffer,
  } as unknown as File;
};
const LINES = [
  "Maya Chen",
  "Frontend Engineer at Acme GmbH, 2021 to 2024",
  "Skills: React & TypeScript",
];

describe("reading CV files", () => {
  it("reads DOCX paragraphs, breaks, lists and entities", async () => {
    const { text, method } = await readCvFile(file(makeDocx(LINES), "cv.docx"), null);
    expect(method).toBe("docx");
    expect(text.split("\n")).toEqual(LINES);
  });

  it("keeps tables and lists, and skips deleted text and duplicate text boxes", async () => {
    const xml = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><w:body>
      <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Cell A</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
      <w:p><w:pPr><w:numPr/></w:pPr><w:r><w:t>Point</w:t><w:tab/><w:t>one</w:t></w:r></w:p>
      <w:p><w:del><w:r><w:delText>old</w:delText></w:r></w:del><w:r><w:t>new</w:t></w:r></w:p>
      <w:p><mc:AlternateContent><mc:Choice><w:r><w:t>Box</w:t></w:r></mc:Choice><mc:Fallback><w:r><w:t>Box</w:t></w:r></mc:Fallback></mc:AlternateContent></w:p>
    </w:body></w:document>`;
    const text = await readDocx(zipSync({ "word/document.xml": strToU8(xml) }));
    expect(text).toBe("Cell A\n• Point one\nnew\nBox");
  });

  it("reads PDF text in the browser without calling the AI", async () => {
    const scan = vi.fn();
    const { text, method } = await readCvFile(file(makePdf(LINES), "cv.pdf"), scan);
    expect(method).toBe("pdf");
    for (const word of ["Maya Chen", "Acme GmbH", "TypeScript"]) expect(text).toContain(word);
    expect(scan).not.toHaveBeenCalled();
  });

  it("sends only scans to the AI, and only for signed-in users", async () => {
    const empty = makePdf([]);
    const scan = vi.fn(async () => ({ text: "Read from the scan" }));
    await expect(readCvFile(file(empty, "scan.pdf"), scan)).resolves.toEqual({
      text: "Read from the scan",
      method: "scan",
    });
    expect(scan).toHaveBeenCalledWith(
      expect.objectContaining({
        mime: "application/pdf",
        base64: expect.stringMatching(/^JVBERi/),
      }),
    );
    await expect(readCvFile(file(empty, "scan.pdf"), null)).rejects.toThrow(/Sign in/);
  });

  it("trusts the content, not the file name", () => {
    expect(detectKind(makePdf([]))).toBe("pdf");
    expect(detectKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("image/png");
    expect(detectKind(strToU8("plain"))).toBe("txt");
  });

  it.each([
    ["an old .doc", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1]), /\.doc files/],
    ["a program", new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 0, 0]), /not supported/],
    ["an empty file", new Uint8Array(), /empty/],
    ["a damaged DOCX", new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2]), /could not be read/],
    ["a ZIP that is not Word", zipSync({ "a.txt": strToU8("x") }), /could not be read/],
    ["a damaged PDF", strToU8("%PDF-1.4 broken"), /could not be read/],
    ["a huge file", { length: 6e6 } as Uint8Array, /too large/],
  ])("explains %s", async (_, bytes, message) => {
    await expect(readCvFile(file(bytes, "x"), null)).rejects.toThrow(message);
  });
});
