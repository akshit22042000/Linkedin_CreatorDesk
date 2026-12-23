/**
 * Tolerant parser for LinkedIn creator analytics exports (XLSX with DISCOVERY / ENGAGEMENT / TOP POSTS /
 * FOLLOWERS / DEMOGRAPHICS sheets, or the same data as CSV). Works on a neutral `Sheet[]` so the pure logic
 * is testable; `readWorkbook` adapts XLSX/CSV bytes.
 */
export type Cell = string | number | Date | null | undefined;
export type Sheet = { name: string; rows: Cell[][] };
export type ParsedExport = {
  impressions: number | null; membersReached: number | null; engagements: number | null; followers: number | null;
  newFollowers: number | null; days: number | null; avgImpressionsPerPost: number | null; engagementRate: number | null;
  postsCount: number | null; daily: { date: string; impressions: number; engagements: number }[];
  demographics: { seniority: Record<string, number>; industry: Record<string, number>; geography: Record<string, number>; jobTitle: Record<string, number>; company: Record<string, number> };
  warnings: string[];
};

const norm = (c: Cell) => String(c ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export function toNumber(c: Cell): number | null {
  if (c == null || c === "") return null;
  if (typeof c === "number") return Number.isFinite(c) ? c : null;
  if (c instanceof Date) return null;
  let s = String(c).trim();
  const isPct = s.endsWith("%");
  s = s.replace(/[,%\s₹]/g, "");
  if (/^<\s*1$/.test(s)) return isPct ? 0.5 : 1;
  const m = s.match(/^(-?\d+(?:\.\d+)?)([kKmM]|L)?$/);
  if (!m) return null;
  let n = parseFloat(m[1]!);
  if (m[2]?.toLowerCase() === "k") n *= 1e3;
  if (m[2]?.toLowerCase() === "m") n *= 1e6;
  if (m[2] === "L") n *= 1e5;
  return n;
}

function toFraction(c: Cell): number | null {
  const raw = String(c ?? "").trim();
  const n = toNumber(c);
  if (n == null) return null;
  if (raw.endsWith("%") || n > 1) return n / 100;
  return n;
}

function toIsoDate(c: Cell): string | null {
  if (c instanceof Date) return c.toISOString().slice(0, 10);
  if (typeof c === "number" && c > 30000 && c < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + c * 86_400_000).toISOString().slice(0, 10); // Excel serial
  }
  const s = String(c ?? "").trim();
  if (!s) return null;
  const mdY = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); // LinkedIn uses M/D/YYYY
  if (mdY) return `${mdY[3]}-${mdY[1]!.padStart(2, "0")}-${mdY[2]!.padStart(2, "0")}`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

function findSheet(sheets: Sheet[], ...keys: string[]): Sheet | undefined {
  return sheets.find((s) => keys.some((k) => norm(s.name).includes(k)));
}

/** Find the value to the right of a label anywhere in a sheet. */
function labelValue(rows: Cell[][], ...labels: string[]): number | null {
  for (const r of rows) {
    for (let i = 0; i < r.length; i++) {
      const cell = norm(r[i]);
      if (labels.some((l) => cell.startsWith(l))) {
        // value either in the next non-empty cell or embedded after a colon
        for (let j = i + 1; j < r.length; j++) { const n = toNumber(r[j]); if (n != null) return n; }
        const after = String(r[i]).split(":")[1];
        if (after) { const n = toNumber(after); if (n != null) return n; }
      }
    }
  }
  return null;
}

/** Locate a header row containing all `cols`; returns index map. */
function header(rows: Cell[][], cols: string[]): { at: number; idx: Record<string, number> } | null {
  for (let r = 0; r < Math.min(rows.length, 50); r++) {
    const row = rows[r]!.map(norm);
    const idx: Record<string, number> = {};
    for (const c of cols) {
      const i = row.findIndex((h) => h === c || h.startsWith(c));
      if (i >= 0) idx[c] = i;
    }
    if (Object.keys(idx).length === cols.length) return { at: r, idx };
  }
  return null;
}

const DEMO_KEYS: Record<string, keyof ParsedExport["demographics"]> = {
  "job titles": "jobTitle", "job title": "jobTitle", seniority: "seniority", industries: "industry", industry: "industry",
  locations: "geography", location: "geography", companies: "company", "company size": "company", company: "company",
};

export function parseLinkedInExport(input: Sheet[]): ParsedExport {
  const warnings: string[] = [];
  const all = input.flatMap((s) => s.rows);
  const out: ParsedExport = {
    impressions: null, membersReached: null, engagements: null, followers: null, newFollowers: null, days: null,
    avgImpressionsPerPost: null, engagementRate: null, postsCount: null, daily: [],
    demographics: { seniority: {}, industry: {}, geography: {}, jobTitle: {}, company: {} }, warnings,
  };

  // DISCOVERY / overview
  const disc = findSheet(input, "discovery", "overview")?.rows ?? all;
  out.impressions = labelValue(disc, "impressions");
  out.membersReached = labelValue(disc, "members reached", "unique viewers");

  // ENGAGEMENT daily
  const engRows = findSheet(input, "engagement")?.rows ?? all;
  const h = header(engRows, ["date", "impressions", "engagements"]);
  if (h) {
    for (const r of engRows.slice(h.at + 1)) {
      const date = toIsoDate(r[h.idx.date!]);
      const imp = toNumber(r[h.idx.impressions!]);
      const eng = toNumber(r[h.idx.engagements!]);
      if (date && imp != null) out.daily.push({ date, impressions: imp, engagements: eng ?? 0 });
    }
  } else warnings.push("No daily engagement table found");
  if (out.daily.length) {
    const sumImp = out.daily.reduce((a, d) => a + d.impressions, 0);
    out.engagements = out.daily.reduce((a, d) => a + d.engagements, 0);
    out.impressions ??= sumImp;
    out.days = out.daily.length;
  } else {
    out.engagements = labelValue(all, "engagements");
  }

  // FOLLOWERS
  const fol = findSheet(input, "follower")?.rows ?? all;
  out.followers = labelValue(fol, "total followers");
  const fh = header(fol, ["date", "new followers"]);
  if (fh) out.newFollowers = fol.slice(fh.at + 1).reduce((a, r) => a + (toNumber(r[fh.idx["new followers"]!]) ?? 0), 0);

  // TOP POSTS → post count & avg impressions
  const tp = findSheet(input, "top posts", "posts");
  if (tp) {
    const ph = header(tp.rows, ["post url", "impressions"]) ?? header(tp.rows, ["post url", "engagements"]);
    if (ph) {
      const urls = new Set<string>();
      const impBy = new Map<string, number>();
      for (const r of tp.rows.slice(ph.at + 1)) {
        const u = String(r[ph.idx["post url"]!] ?? "").trim();
        if (!u.startsWith("http")) continue;
        urls.add(u);
        const imp = ph.idx.impressions != null ? toNumber(r[ph.idx.impressions]) : null;
        if (imp != null) impBy.set(u, Math.max(impBy.get(u) ?? 0, imp));
      }
      out.postsCount = urls.size || null;
      if (impBy.size) out.avgImpressionsPerPost = Math.round([...impBy.values()].reduce((a, b) => a + b, 0) / impBy.size);
    }
  }
  if (out.avgImpressionsPerPost == null && out.impressions != null && out.postsCount) out.avgImpressionsPerPost = Math.round(out.impressions / out.postsCount);
  if (out.impressions && out.engagements != null) out.engagementRate = Math.round((out.engagements / out.impressions) * 10000) / 100;

  // DEMOGRAPHICS: rows of [category, value, percentage]
  const demo = findSheet(input, "demographic");
  if (demo) {
    for (const r of demo.rows) {
      const key = DEMO_KEYS[norm(r[0])];
      const label = String(r[1] ?? "").trim();
      const frac = toFraction(r[2]);
      if (key && label && frac != null) out.demographics[key][label] = Math.round(frac * 1000) / 10;
    }
  } else warnings.push("No demographics sheet found");

  if (out.impressions == null) warnings.push("Impressions not found");
  if (out.followers == null) warnings.push("Follower total not found");
  return out;
}

/** Adapt raw bytes (xlsx or csv) to Sheets. Server-only. */
export async function readWorkbook(bytes: Uint8Array, filename: string): Promise<Sheet[]> {
  if (/\.csv$/i.test(filename)) {
    const Papa = (await import("papaparse")).default;
    const text = new TextDecoder().decode(bytes);
    // A CSV may hold several sections separated by blank lines + a title line, e.g. "FOLLOWERS".
    const res = Papa.parse<string[]>(text, { skipEmptyLines: false });
    const sheets: Sheet[] = [];
    let cur: Sheet = { name: "csv", rows: [] };
    for (const row of res.data) {
      const nonEmpty = row.filter((c) => String(c).trim() !== "");
      if (nonEmpty.length === 1 && /^[A-Z][A-Z ]{3,}$/.test(String(nonEmpty[0]).trim())) {
        if (cur.rows.length) sheets.push(cur);
        cur = { name: String(nonEmpty[0]).trim(), rows: [] };
      } else if (nonEmpty.length) cur.rows.push(row);
    }
    if (cur.rows.length) sheets.push(cur);
    return sheets;
  }
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
  return wb.worksheets.map((ws) => {
    const rows: Cell[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals = (row.values as unknown[]).slice(1).map((v) => {
        if (v && typeof v === "object" && !(v instanceof Date)) {
          const o = v as { result?: unknown; text?: unknown; richText?: { text: string }[]; hyperlink?: string };
          if (o.richText) return o.richText.map((t) => t.text).join("");
          return (o.text ?? o.result ?? o.hyperlink ?? null) as Cell;
        }
        return v as Cell;
      });
      rows.push(vals);
    });
    return { name: ws.name, rows };
  });
}
