/**
 * Campaign lifecycle — the single source of truth for deal stages and transitions.
 * Pure: no DB access. `services/deals.ts#transition` applies it with logging + notifications.
 */
export const STAGES = [
  "invited", "applied", "shortlisted", "negotiating", "deal_locked", "drafting", "draft_submitted",
  "changes_requested", "approved", "scheduled", "live", "live_verified", "performance_reported",
  "invoice_raised", "payment_due", "paid_marked", "receipt_confirmed", "closed", "rated",
  "rejected", "withdrawn", "cancelled", "disputed",
] as const;
export type Stage = (typeof STAGES)[number];
export type Side = "brand" | "creator" | "system" | "admin";

export const MAIN_PATH: Stage[] = STAGES.slice(0, 19) as Stage[];
export const EXIT_STAGES: Stage[] = ["rejected", "withdrawn", "cancelled", "disputed"];
export const TERMINAL: Stage[] = ["rated", "rejected", "withdrawn", "cancelled"];

export const STAGE_LABEL: Record<Stage, string> = {
  invited: "Invited", applied: "Applied", shortlisted: "Shortlisted", negotiating: "In negotiation",
  deal_locked: "Deal locked", drafting: "Drafting", draft_submitted: "Draft submitted",
  changes_requested: "Changes requested", approved: "Approved", scheduled: "Scheduled", live: "Live",
  live_verified: "Live verified", performance_reported: "Performance reported", invoice_raised: "Invoice raised",
  payment_due: "Payment due", paid_marked: "Paid (marked)", receipt_confirmed: "Receipt confirmed",
  closed: "Closed", rated: "Rated", rejected: "Rejected", withdrawn: "Withdrawn", cancelled: "Cancelled", disputed: "Disputed",
};

/** What each side needs to do at a stage — shown on every pipeline card. */
export const NEXT_ACTION: Record<Stage, { creator: string; brand: string }> = {
  invited: { creator: "Accept or decline the invite", brand: "Waiting for creator to respond" },
  applied: { creator: "Waiting for the brand to review", brand: "Review application" },
  shortlisted: { creator: "Start negotiation or wait for an offer", brand: "Send an offer" },
  negotiating: { creator: "Review the latest offer", brand: "Review the latest offer" },
  deal_locked: { creator: "Start drafting", brand: "Waiting for draft" },
  drafting: { creator: "Submit your draft", brand: "Waiting for draft" },
  draft_submitted: { creator: "Waiting for brand review", brand: "Review the draft" },
  changes_requested: { creator: "Revise and resubmit the draft", brand: "Waiting for revised draft" },
  approved: { creator: "Schedule or publish the post", brand: "Waiting for go-live" },
  scheduled: { creator: "Publish on the scheduled date and submit the live link", brand: "Waiting for go-live" },
  live: { creator: "Waiting for brand to verify", brand: "Verify the live post" },
  live_verified: { creator: "Upload T+3/T+7 performance and raise invoice", brand: "Waiting for performance report" },
  performance_reported: { creator: "Raise your invoice", brand: "Waiting for invoice" },
  invoice_raised: { creator: "Waiting for payment", brand: "Pay the invoice and mark paid" },
  payment_due: { creator: "Waiting for payment (send a nudge if late)", brand: "Payment is due — pay and mark paid" },
  paid_marked: { creator: "Confirm you received the payment", brand: "Waiting for creator to confirm receipt" },
  receipt_confirmed: { creator: "Close the deal", brand: "Close the deal" },
  closed: { creator: "Rate the brand", brand: "Rate the creator" },
  rated: { creator: "Done", brand: "Done" },
  rejected: { creator: "—", brand: "—" },
  withdrawn: { creator: "—", brand: "—" },
  cancelled: { creator: "—", brand: "—" },
  disputed: { creator: "Waiting for admin resolution", brand: "Waiting for admin resolution" },
};

export type Event =
  | "accept_invite" | "shortlist" | "start_negotiation" | "lock_deal" | "start_drafting" | "submit_draft"
  | "request_changes" | "approve_draft" | "schedule" | "go_live" | "verify_live" | "report_performance"
  | "raise_invoice" | "payment_due" | "mark_paid" | "confirm_receipt" | "close" | "rate"
  | "reject" | "withdraw" | "cancel" | "dispute" | "resolve_dispute";

type Rule = { from: Stage[] | "active_post_lock" | "disputable"; to: Stage | "previous"; by: Side[] };

const POST_LOCK: Stage[] = [
  "deal_locked", "drafting", "draft_submitted", "changes_requested", "approved", "scheduled", "live",
  "live_verified", "performance_reported", "invoice_raised", "payment_due",
];
const DISPUTABLE: Stage[] = [...POST_LOCK, "paid_marked"];
const PRE_LOCK: Stage[] = ["invited", "applied", "shortlisted", "negotiating"];

export const TRANSITIONS: Record<Event, Rule> = {
  accept_invite: { from: ["invited"], to: "shortlisted", by: ["creator"] },
  shortlist: { from: ["applied"], to: "shortlisted", by: ["brand"] },
  start_negotiation: { from: ["shortlisted"], to: "negotiating", by: ["brand", "creator"] },
  lock_deal: { from: ["negotiating"], to: "deal_locked", by: ["system"] },
  start_drafting: { from: ["deal_locked"], to: "drafting", by: ["creator", "system"] },
  submit_draft: { from: ["drafting", "changes_requested", "deal_locked"], to: "draft_submitted", by: ["creator"] },
  request_changes: { from: ["draft_submitted"], to: "changes_requested", by: ["brand"] },
  approve_draft: { from: ["draft_submitted"], to: "approved", by: ["brand"] },
  schedule: { from: ["approved"], to: "scheduled", by: ["creator"] },
  go_live: { from: ["approved", "scheduled"], to: "live", by: ["creator"] },
  verify_live: { from: ["live"], to: "live_verified", by: ["brand"] },
  report_performance: { from: ["live_verified"], to: "performance_reported", by: ["creator"] },
  raise_invoice: { from: ["live_verified", "performance_reported"], to: "invoice_raised", by: ["creator"] },
  payment_due: { from: ["invoice_raised"], to: "payment_due", by: ["system"] },
  mark_paid: { from: ["invoice_raised", "payment_due"], to: "paid_marked", by: ["brand"] },
  confirm_receipt: { from: ["paid_marked"], to: "receipt_confirmed", by: ["creator"] },
  close: { from: ["receipt_confirmed"], to: "closed", by: ["brand", "creator", "system"] },
  rate: { from: ["closed"], to: "rated", by: ["brand", "creator", "system"] },
  reject: { from: PRE_LOCK, to: "rejected", by: ["brand"] },
  withdraw: { from: PRE_LOCK, to: "withdrawn", by: ["creator"] },
  cancel: { from: "active_post_lock", to: "cancelled", by: ["brand", "creator", "admin"] },
  dispute: { from: "disputable", to: "disputed", by: ["brand", "creator"] },
  resolve_dispute: { from: ["disputed"], to: "previous", by: ["admin"] },
};

export class TransitionError extends Error {
  constructor(msg: string, public code: "invalid_event" | "invalid_from" | "forbidden" | "guard") { super(msg); }
}

export type Guard = { revisionsUsed?: number; revisionRounds?: number; reason?: string; prevStage?: Stage | null };

/** Returns the target stage or throws. */
export function nextStage(from: Stage, event: Event, by: Side, guard: Guard = {}): Stage {
  const rule = TRANSITIONS[event];
  if (!rule) throw new TransitionError(`Unknown event ${event}`, "invalid_event");
  const allowedFrom = rule.from === "active_post_lock" ? POST_LOCK : rule.from === "disputable" ? DISPUTABLE : rule.from;
  if (!allowedFrom.includes(from)) throw new TransitionError(`Cannot ${event} from ${STAGE_LABEL[from]}`, "invalid_from");
  if (!rule.by.includes(by)) throw new TransitionError(`${by} cannot ${event}`, "forbidden");
  if (event === "cancel" && !guard.reason?.trim()) throw new TransitionError("A cancellation reason is required", "guard");
  if (event === "request_changes" && guard.revisionRounds != null && (guard.revisionsUsed ?? 0) >= guard.revisionRounds) {
    throw new TransitionError("All agreed revision rounds are used — propose an amendment for more", "guard");
  }
  if (rule.to === "previous") {
    if (!guard.prevStage) throw new TransitionError("No previous stage to restore", "guard");
    return guard.prevStage;
  }
  return rule.to;
}

export function canTransition(from: Stage, event: Event, by: Side, guard: Guard = {}): boolean {
  try { nextStage(from, event, by, guard); return true; } catch { return false; }
}

/** Events a given side may fire from a stage (for rendering action buttons). */
export function availableEvents(from: Stage, by: Side): Event[] {
  return (Object.keys(TRANSITIONS) as Event[]).filter((e) => {
    const r = TRANSITIONS[e];
    const allowedFrom = r.from === "active_post_lock" ? POST_LOCK : r.from === "disputable" ? DISPUTABLE : r.from;
    return allowedFrom.includes(from) && r.by.includes(by);
  });
}

export const stageIndex = (s: Stage) => MAIN_PATH.indexOf(s);
export const isActive = (s: Stage) => !TERMINAL.includes(s);
export const isLockedOrLater = (s: Stage) => stageIndex(s) >= stageIndex("deal_locked") || s === "disputed";

/** Kanban columns for pipelines. */
export const PIPELINE_COLUMNS: { key: string; label: string; stages: Stage[] }[] = [
  { key: "pitch", label: "Pitching", stages: ["invited", "applied", "shortlisted", "negotiating"] },
  { key: "content", label: "Content", stages: ["deal_locked", "drafting", "draft_submitted", "changes_requested", "approved", "scheduled"] },
  { key: "live", label: "Live", stages: ["live", "live_verified", "performance_reported"] },
  { key: "money", label: "Payment", stages: ["invoice_raised", "payment_due", "paid_marked", "receipt_confirmed", "disputed"] },
  { key: "done", label: "Done", stages: ["closed", "rated"] },
];
