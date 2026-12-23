/** Deterministic fallbacks for every AI feature (also used as always-on rule checks). Pure functions. */
import type { Brief, CheckItem } from "../db/schema";
import type { BioInput, ComplianceInput, InvoiceAutofillInput, MatchCampaign, MatchCreator, PriceInput, SearchFilters } from "./index";
import { compact, formatINR } from "@/shared/format";

const uniq = <T,>(a: T[]) => [...new Set(a)];
const lc = (s: string) => s.toLowerCase();

export function briefHeuristic(text: string) {
  const hashtags = uniq(text.match(/#[\p{L}\p{N}_]+/gu) ?? []);
  const mentions = uniq(text.match(/(?<![\w.])@[\w.-]+/g) ?? []);
  const links = uniq(text.match(/https?:\/\/[^\s)>\]]+/g) ?? []);
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const grab = (re: RegExp) => lines.filter((l) => re.test(l)).map((l) => l.replace(re, "").replace(/^[\s:–-]+/, "").trim()).filter(Boolean);
  const keyMessages = grab(/^(key message|message|talking point)s?\b/i);
  const cta = grab(/^(cta|call to action)\b/i)[0] ?? "";
  const dos = grab(/^(do|dos|do's)\b(?!n)/i);
  const donts = grab(/^(don't|dont|don'ts|do not)\b/i);
  const disclosureTag = hashtags.find((h) => /^#(ad|sponsored|collab|partnership)$/i.test(h));
  const deadlines = lines.filter((l) => /\b(deadline|due|by|go[- ]live)\b/i.test(l) && /\d/.test(l));
  const missing: string[] = [];
  if (!cta) missing.push("No CTA");
  if (!deadlines.length) missing.push("No deadline or go-live date");
  if (!disclosureTag && !/disclos/i.test(text)) missing.push("No ad disclosure requirement (ASCI)");
  if (!keyMessages.length) missing.push("No key messages");
  const brief: Brief = { keyMessages, cta, links, hashtags: hashtags.filter((h) => h !== disclosureTag), mentions, dos, donts, disclosure: disclosureTag ?? "#ad" };
  return { brief, missing, deadlines };
}

/** Exact-match rule checks that never need AI. */
export function ruleChecks(i: ComplianceInput): CheckItem[] {
  const cap = lc(i.caption);
  const items: CheckItem[] = [];
  const req = (list: string[], kind: string) => {
    for (const x of uniq(list.filter(Boolean))) {
      const ok = cap.includes(lc(x));
      items.push({ key: `${kind}:${x}`, label: `Mandatory ${kind}: ${x}`, pass: ok, detail: ok ? "Present" : "Missing", fix: ok ? undefined : `Add ${x}` });
    }
  };
  req([...i.brief.hashtags, ...(i.guidelines?.mandatoryHashtags ?? [])], "hashtag");
  req([...i.brief.mentions, ...(i.guidelines?.mandatoryMentions ?? [])], "mention");
  req([...i.brief.links, ...(i.guidelines?.mandatoryLinks ?? [])], "link");
  const banned = uniq([...(i.guidelines?.bannedWords ?? []), ...i.brief.donts.filter((d) => d.split(" ").length <= 2)]).filter(Boolean);
  const hitsBanned = banned.filter((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(i.caption));
  items.push({ key: "banned", label: "No banned words", pass: hitsBanned.length === 0, detail: hitsBanned.length ? `Found: ${hitsBanned.join(", ")}` : "None found", fix: hitsBanned.length ? `Remove ${hitsBanned.join(", ")}` : undefined });
  const comps = (i.guidelines?.competitors ?? []).filter((c) => cap.includes(lc(c)));
  items.push({ key: "competitors", label: "No competitor mentions", pass: comps.length === 0, detail: comps.length ? `Mentions ${comps.join(", ")}` : "None found", fix: comps.length ? `Remove ${comps.join(", ")}` : undefined });
  if (i.guidelines?.disclosureRequired !== false) {
    const tags = uniq([lc(i.brief.disclosure || "#ad"), ...i.disclosureTags.map(lc)]);
    const ok = tags.some((t) => cap.includes(t));
    items.push({ key: "disclosure", label: "Ad disclosure (ASCI)", pass: ok, detail: ok ? "Disclosure label present" : "No disclosure label found", fix: ok ? undefined : `Add ${i.brief.disclosure || "#ad"} near the start of the caption` });
  }
  return items;
}

const STOP = new Set("the a an and or of to for in on with our your we is are be it this that from at by as".split(" "));
const keywords = (s: string) => lc(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3 && !STOP.has(w));

export function semanticChecksHeuristic(i: ComplianceInput): { items: CheckItem[]; summary: string } {
  const capWords = new Set(keywords(i.caption));
  const items: CheckItem[] = i.brief.keyMessages.map((m, idx) => {
    const kw = keywords(m);
    const hit = kw.filter((w) => capWords.has(w)).length;
    const pass = kw.length === 0 || hit / kw.length >= 0.4;
    return { key: `msg_${idx}`, label: `Key message: ${m}`, pass, detail: pass ? "Likely covered (keyword match)" : "Not clearly covered (keyword match)", fix: pass ? undefined : `Work in: "${m}"` };
  });
  const ctaWords = keywords(i.brief.cta ?? "");
  const ctaPass = i.brief.cta ? ctaWords.some((w) => capWords.has(w)) || /(sign up|download|register|try|apply|visit|link in|check out|join)/i.test(i.caption) : /(sign up|download|register|try|apply|visit|link in|check out|join)/i.test(i.caption);
  items.push({ key: "cta", label: "Call to action present", pass: ctaPass, detail: ctaPass ? "CTA found" : "No clear CTA", fix: ctaPass ? undefined : `End with: ${i.brief.cta || "a clear next step (e.g. link in comments)"}` });
  items.push({ key: "tone", label: "Tone matches guidelines", pass: true, detail: "Not checked without AI — review manually" });
  return { items, summary: "" };
}

export function bioHeuristic(p: BioInput) {
  const niches = p.niches.slice(0, 3).join(", ") || "business";
  const aud = p.audienceTypes.slice(0, 2).join(" and ") || "professionals";
  const bio = `I write about ${niches} on LinkedIn for ${compact(p.followers)} followers${p.city ? `, from ${p.city}` : ""}. ${p.headline ? p.headline + "." : ""} My audience is mostly ${aud}.`.replace(/\.\./g, ".");
  const stats = [p.avgImpressions ? `${compact(p.avgImpressions)} avg impressions/post` : null, p.engagementRate ? `${p.engagementRate.toFixed(1)}% engagement` : null].filter(Boolean).join(" · ");
  const positioning = `Brands reach ${aud} in ${niches} through practical, first-person posts${stats ? ` (${stats})` : ""}${p.pastBrands.length ? `, trusted by ${p.pastBrands.slice(0, 3).join(", ")}` : ""}.`;
  return { bio, positioning };
}

export function matchHeuristic(c: MatchCreator, k: MatchCampaign) {
  const nicheOverlap = k.niches.filter((n) => c.niches.includes(n));
  const nicheScore = k.niches.length ? nicheOverlap.length / k.niches.length : 0.5;
  const prices = k.postTypes.map((p) => c.rates[p]).filter((x): x is number => x != null);
  const minPrice = prices.length ? Math.min(...prices) : null;
  let budgetScore = 0.6;
  if (minPrice != null && k.budgetMax != null) budgetScore = minPrice <= k.budgetMax ? 1 : Math.max(0, 1 - (minPrice - k.budgetMax) / k.budgetMax);
  const typeScore = k.postTypes.length ? prices.length / k.postTypes.length : 0.7;
  const engScore = c.engagementRate == null ? 0.5 : Math.min(1, c.engagementRate / 5);
  const score = Math.round(100 * (0.45 * nicheScore + 0.25 * budgetScore + 0.15 * typeScore + 0.15 * engScore));
  const parts: string[] = [];
  if (nicheOverlap.length) parts.push(`Your ${nicheOverlap.slice(0, 2).join(" & ")} niche fits`);
  else parts.push("Niche is adjacent to yours");
  if (minPrice != null && k.budgetMax != null) parts.push(minPrice <= k.budgetMax ? "your rates are within budget" : `budget is below your ${formatINR(minPrice)} rate`);
  return { score, reason: parts.join("; ") + "." };
}

const CITY_ALIASES: Record<string, string> = { bangalore: "Bengaluru", bengaluru: "Bengaluru", bombay: "Mumbai", mumbai: "Mumbai", delhi: "Delhi", "new delhi": "Delhi", gurgaon: "Gurugram", gurugram: "Gurugram", noida: "Noida", pune: "Pune", hyderabad: "Hyderabad", chennai: "Chennai", kolkata: "Kolkata", ahmedabad: "Ahmedabad", jaipur: "Jaipur" };
const NICHE_WORDS: Record<string, string> = { fintech: "finance", finance: "finance", investing: "finance", startup: "startups", startups: "startups", founder: "founders", founders: "founders", product: "product", marketing: "marketing", tech: "tech-ai", ai: "tech-ai", career: "careers", careers: "careers", hr: "hr", sales: "sales", design: "design", student: "students", students: "students" };

export function searchHeuristic(q: string, t: { niches: string[]; postTypes: string[]; audience: string[] }): SearchFilters {
  const s = lc(q);
  const niches = uniq(Object.entries(NICHE_WORDS).filter(([w]) => new RegExp(`\\b${w}\\b`).test(s)).map(([, n]) => n).filter((n) => t.niches.includes(n)));
  const cities = uniq(Object.entries(CITY_ALIASES).filter(([w]) => s.includes(w)).map(([, c]) => c));
  const audience = t.audience.filter((a) => s.includes(a.replace(/-/g, " ")) || (a === "cxos" && /\bcxo|c-suite|cxos\b/.test(s)) || (a === "founders" && /founder audience/.test(s)));
  const postType = t.postTypes.find((p) => s.includes(p.replace(/-/g, " ")) || s.includes(p.split("-")[0]!)) ?? null;
  const price = s.match(/(?:under|below|less than|<|max)\s*(?:₹|rs\.?|inr)?\s*([\d.]+)\s*(k|l|lakh)?/);
  let maxPriceRupees: number | null = null;
  if (price) maxPriceRupees = parseFloat(price[1]!) * (price[2] === "k" ? 1e3 : price[2] ? 1e5 : 1);
  const fol = s.match(/([\d.]+)\s*k\+?\s*followers/);
  return { niches, cities, audience, languages: [], postType, maxPriceRupees, minFollowers: fol ? parseFloat(fol[1]!) * 1000 : null, maxFollowers: null, minEngagementRate: null, verifiedOnly: /verified/.test(s), keywords: [] };
}

export function pitchHeuristic(p: { creator: BioInput; campaign: MatchCampaign; brandName: string }) {
  const n = p.creator.niches.filter((x) => p.campaign.niches.includes(x))[0] ?? p.creator.niches[0] ?? "my niche";
  return { pitch: `Hi ${p.brandName} team — I write about ${n} for ${compact(p.creator.followers)} followers, mostly ${p.creator.audienceTypes.slice(0, 2).join(" and ") || "working professionals"}. "${p.campaign.title}" fits what my audience already asks me about. ${p.creator.avgImpressions ? `My posts average ${compact(p.creator.avgImpressions)} impressions. ` : ""}Idea: a first-person carousel on how I'd actually use this, with a clear CTA in the first comment.` };
}

export function priceHeuristic(p: PriceInput) {
  let total = 0, lowT = 0, highT = 0;
  const parts: string[] = [];
  for (const d of p.deliverables) {
    const rate = p.rateCard[d.postType];
    const b = p.benchmark[d.postType];
    const unit = rate ?? b?.median ?? 0;
    total += unit * d.qty;
    lowT += (b ? Math.min(b.p25, unit) : unit * 0.85) * d.qty;
    highT += (b ? Math.max(b.p75, unit) : unit * 1.1) * d.qty;
    parts.push(`${d.qty}× ${d.postType} at ${formatINR(unit)}`);
  }
  const disc = p.retainerDiscountPct ?? 0;
  const suggested = Math.round(total * (1 - disc / 100));
  return { suggested, low: Math.round(lowT * (1 - disc / 100)), high: Math.round(highT), rationale: `Based on the rate card (${parts.join(", ")})${disc ? ` with a ${disc}% retainer discount` : ""}. Range reflects the niche benchmark where available.` };
}

export function invoiceHeuristic(p: InvoiceAutofillInput, _tdsCodes: string[]) {
  const pos = /^\d{2}/.test(p.brandGstin) ? p.brandGstin.slice(0, 2) : p.brandState ?? p.creatorState ?? "29";
  const net = p.paymentTerms.match(/net\s*(\d+)/i);
  return {
    placeOfSupply: pos,
    dueInDays: net ? parseInt(net[1]!, 10) : 30,
    tdsSection: "", // TDS is opt-in: never deducted unless the creator picks a section
    lineItems: p.deliverables.map((d) => ({ description: `${p.campaignTitle} — ${d.postType.replace(/-/g, " ")}`, qty: d.qty, rate: d.price })),
    notes: "",
  };
}
