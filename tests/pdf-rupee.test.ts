import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { Doc, rs } from "@/server/pdf";

describe("PDF fonts", () => {
  it("prints the rupee sign and typographic punctuation", async () => {
    expect(rs(1947000)).toBe("₹19,470.00");
    const d = await Doc.create();
    d.text("Invoice AG/2026-27/007 — “Upskilling Month” ✨", { size: 16, bold: true });
    d.text(`Total ${rs(1947000)}`);
    const bytes = await d.save();
    expect(bytes.length).toBeGreaterThan(1000);
    if (process.env.PDF_OUT) fs.writeFileSync(process.env.PDF_OUT, bytes);
  });
});
