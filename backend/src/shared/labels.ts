/** Labels, option lists and badge tones shown in the UI and in PDFs/CSVs. Pure data, shared with the frontend. */
import type { Stage } from "./lifecycle";

export const AUDIENCE_TYPES = [
  { value: "students", label: "Students" }, { value: "early-professionals", label: "Early professionals" },
  { value: "mid-managers", label: "Mid-level managers" }, { value: "cxos", label: "CXOs / leadership" },
  { value: "founders", label: "Founders" }, { value: "recruiters", label: "Recruiters / HR" },
  { value: "investors", label: "Investors" }, { value: "developers", label: "Developers" }, { value: "marketers", label: "Marketers" },
];
export const LANGUAGES = ["English", "Hindi", "Hinglish", "Tamil", "Telugu", "Kannada", "Marathi", "Bengali", "Gujarati", "Malayalam"];
export const OBJECTIVES = [
  { value: "awareness", label: "Awareness" }, { value: "launch", label: "Product launch" }, { value: "hiring", label: "Hiring / employer brand" },
  { value: "event", label: "Event" }, { value: "lead_gen", label: "Lead generation" }, { value: "app_installs", label: "App installs" },
];

export const labelOf = (opts: { value: string; label: string }[], v: string) => opts.find((o) => o.value === v)?.label ?? v;
export const MEDIA_KIT_SECTIONS = ["bio", "stats", "audience", "collabs", "organic", "brands", "testimonials", "rates"] as const;
/** Trust label helper shown next to every number brands see. */
export const TRUST_LABEL = { low: "Self-reported", medium: "Screenshot", high: "Analytics export", verified: "Verified" } as const;
export const stageTone = (s: Stage): "success" | "warning" | "danger" | "info" | "primary" | "neutral" =>
  ["rejected", "cancelled", "withdrawn"].includes(s) ? "neutral" : s === "disputed" || s === "payment_due" ? "danger"
    : s === "changes_requested" ? "warning" : ["receipt_confirmed", "closed", "rated", "live_verified", "approved"].includes(s) ? "success"
      : ["applied", "invited", "shortlisted", "negotiating"].includes(s) ? "info" : "primary";
export type PaymentStatus = "not_due" | "due" | "overdue" | "marked_paid" | "receipt_confirmed" | "disputed";
export const paymentTone = (s: PaymentStatus) => s === "overdue" || s === "disputed" ? "danger" : s === "due" ? "warning" : s === "receipt_confirmed" ? "success" : s === "marked_paid" ? "info" : "neutral";
export const PAYMENT_LABEL: Record<PaymentStatus, string> = { not_due: "Not due", due: "Due", overdue: "Overdue", marked_paid: "Marked paid", receipt_confirmed: "Receipt confirmed", disputed: "Disputed" };
export const RATING_DIMS = {
  brand: [{ key: "quality", label: "Content quality" }, { key: "timeliness", label: "Timeliness" }, { key: "communication", label: "Communication" }],
  creator: [{ key: "briefClarity", label: "Brief clarity" }, { key: "feedbackSpeed", label: "Feedback speed" }, { key: "paidOnTime", label: "Paid on time" }],
} as const;
export const REJECT_TEMPLATES: Record<string, string> = {
  fit: "Thanks for applying! We've gone with creators closer to this campaign's audience — we'd love to work together on a future brief.",
  budget: "Thank you for your pitch. Your rate is above our budget for this campaign; we'll keep you in mind for larger briefs.",
  filled: "Thanks for applying — this campaign is now fully booked.",
};
export const SHORTLIST_TEMPLATE = "Great pitch — you're shortlisted! We'll send a structured offer shortly.";
export const TIER_LABEL: Record<"bronze" | "silver" | "gold" | "platinum", string> = { bronze: "Bronze", silver: "Silver", gold: "Gold", platinum: "Platinum" };
