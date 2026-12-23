/** Server-side PDFs (pdf-lib, pure JS). Embeds Noto Sans (assets/fonts) so "₹" and Indian typography render; falls back to Helvetica + "Rs." if the font files are missing. */
import fs from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { tokens } from "@/shared/tokens";

const hex = (h: string) => { const n = parseInt(h.slice(1), 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const C = { text: hex(tokens.color.text), muted: hex(tokens.color.textMuted), primary: hex(tokens.color.primary), border: hex(tokens.color.border), soft: hex(tokens.color.surfaceAlt) };
const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
let fontBytes: { regular: Uint8Array; bold: Uint8Array } | null | undefined;
function loadFonts() {
  if (fontBytes !== undefined) return fontBytes;
  try { fontBytes = { regular: fs.readFileSync(path.join(FONT_DIR, "NotoSans-Regular.ttf")), bold: fs.readFileSync(path.join(FONT_DIR, "NotoSans-Bold.ttf")) }; }
  catch { console.warn("[pdf] Noto Sans not found in assets/fonts — falling back to Helvetica (no ₹ glyph)"); fontBytes = null; }
  return fontBytes;
}
const unicodeOk = () => !!loadFonts();
export const rs = (paise: number) => (unicodeOk() ? "₹" : "Rs. ") + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Keep text the embedded font can draw: Noto covers Latin + ₹ + typographic punctuation; WinAnsi fallback is stricter. */
const safe = (s: string) => unicodeOk()
  ? s.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\uFE0F\u200D]/gu, "").replace(/[^\P{C}\n]/gu, "")
  : s.replace(/₹/g, "Rs.").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/[•·]/g, "-").replace(/…/g, "...").replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "");

export class Doc {
  private pdf!: PDFDocument; private page!: PDFPage; private font!: PDFFont; private bold!: PDFFont;
  private y = 0; readonly margin = 48; readonly width = 595.28; readonly height = 841.89;
  static async create() {
    const d = new Doc(); d.pdf = await PDFDocument.create();
    const f = loadFonts();
    if (f) { d.pdf.registerFontkit(fontkit); d.font = await d.pdf.embedFont(f.regular, { subset: true }); d.bold = await d.pdf.embedFont(f.bold, { subset: true }); }
    else { d.font = await d.pdf.embedFont(StandardFonts.Helvetica); d.bold = await d.pdf.embedFont(StandardFonts.HelveticaBold); }
    d.addPage(); return d;
  }
  private addPage() { this.page = this.pdf.addPage([this.width, this.height]); this.y = this.height - this.margin; }
  private ensure(h: number) { if (this.y - h < this.margin) this.addPage(); }
  get inner() { return this.width - this.margin * 2; }

  private wrap(text: string, size: number, maxW: number, font = this.font): string[] {
    const out: string[] = [];
    for (const para of safe(text).split("\n")) {
      let line = "";
      for (const w of para.split(/\s+/)) {
        const t = line ? `${line} ${w}` : w;
        if (font.widthOfTextAtSize(t, size) > maxW && line) { out.push(line); line = w; } else line = t;
      }
      out.push(line);
    }
    return out;
  }
  text(s: string, o: { size?: number; bold?: boolean; color?: "text" | "muted" | "primary"; x?: number; maxW?: number; gap?: number } = {}) {
    const size = o.size ?? 10, font = o.bold ? this.bold : this.font;
    for (const l of this.wrap(s, size, o.maxW ?? this.inner - (o.x ?? 0), font)) {
      this.ensure(size + 4);
      this.page.drawText(l, { x: this.margin + (o.x ?? 0), y: this.y - size, size, font, color: C[o.color ?? "text"] });
      this.y -= size + 4;
    }
    this.y -= o.gap ?? 2;
    return this;
  }
  title(s: string, sub?: string) { this.text(s, { size: 20, bold: true, gap: 4 }); if (sub) this.text(sub, { color: "muted", gap: 8 }); this.rule(); return this; }
  h(s: string) { this.space(8); this.text(s, { size: 12, bold: true, color: "primary", gap: 4 }); return this; }
  space(n = 8) { this.y -= n; return this; }
  rule() { this.ensure(10); this.page.drawLine({ start: { x: this.margin, y: this.y }, end: { x: this.width - this.margin, y: this.y }, thickness: 0.6, color: C.border }); this.y -= 10; return this; }
  kv(rows: [string, string][], labelW = 150) {
    for (const [k, v] of rows) {
      const lines = this.wrap(v || "-", 10, this.inner - labelW);
      this.ensure(14 * lines.length);
      this.page.drawText(safe(k), { x: this.margin, y: this.y - 10, size: 10, font: this.font, color: C.muted });
      lines.forEach((l, i) => this.page.drawText(l, { x: this.margin + labelW, y: this.y - 10 - i * 14, size: 10, font: this.font, color: C.text }));
      this.y -= 14 * lines.length + 2;
    }
    return this;
  }
  table(headers: string[], rows: string[][], widths: number[], alignRight: number[] = []) {
    const total = widths.reduce((a, b) => a + b, 0);
    const ws = widths.map((w) => (w / total) * this.inner);
    const draw = (cells: string[], bold: boolean, bg: boolean) => {
      const wrapped = cells.map((c, i) => this.wrap(c, 9, ws[i]! - 8, bold ? this.bold : this.font));
      const h = Math.max(...wrapped.map((w) => w.length)) * 12 + 8;
      this.ensure(h);
      if (bg) this.page.drawRectangle({ x: this.margin, y: this.y - h, width: this.inner, height: h, color: C.soft });
      let x = this.margin;
      wrapped.forEach((ls, i) => {
        ls.forEach((l, j) => {
          const f = bold ? this.bold : this.font;
          const tx = alignRight.includes(i) ? x + ws[i]! - 4 - f.widthOfTextAtSize(l, 9) : x + 4;
          this.page.drawText(l, { x: tx, y: this.y - 14 - j * 12, size: 9, font: f, color: C.text });
        });
        x += ws[i]!;
      });
      this.y -= h;
      this.page.drawLine({ start: { x: this.margin, y: this.y }, end: { x: this.width - this.margin, y: this.y }, thickness: 0.4, color: C.border });
    };
    draw(headers, true, true);
    rows.forEach((r) => draw(r, false, false));
    this.y -= 6;
    return this;
  }
  async image(bytes: Uint8Array, mime: string, maxW = 140, maxH = 60) {
    try {
      const img = mime.includes("png") ? await this.pdf.embedPng(bytes) : await this.pdf.embedJpg(bytes);
      const s = Math.min(maxW / img.width, maxH / img.height, 1);
      this.ensure(img.height * s + 4);
      this.page.drawImage(img, { x: this.margin, y: this.y - img.height * s, width: img.width * s, height: img.height * s });
      this.y -= img.height * s + 4;
    } catch { /* unsupported image — skip */ }
    return this;
  }
  footer(s: string) {
    for (const p of this.pdf.getPages()) p.drawText(safe(s), { x: this.margin, y: 24, size: 8, font: this.font, color: C.muted });
    return this;
  }
  save() { return this.pdf.save(); }
}
