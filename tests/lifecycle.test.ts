import { describe, expect, it } from "vitest";
import { availableEvents, canTransition, MAIN_PATH, nextStage, TransitionError, type Event } from "@/server/lifecycle";

describe("campaign state machine", () => {
  it("walks the full happy path", () => {
    const steps: [Event, "brand" | "creator" | "system"][] = [
      ["shortlist", "brand"], ["start_negotiation", "creator"], ["lock_deal", "system"], ["start_drafting", "creator"], ["submit_draft", "creator"],
      ["approve_draft", "brand"], ["schedule", "creator"], ["go_live", "creator"], ["verify_live", "brand"], ["report_performance", "creator"],
      ["raise_invoice", "creator"], ["payment_due", "system"], ["mark_paid", "brand"], ["confirm_receipt", "creator"], ["close", "system"], ["rate", "brand"],
    ];
    let s = nextStage("applied", steps[0]![0], steps[0]![1]);
    for (const [e, by] of steps.slice(1)) s = nextStage(s, e, by);
    expect(s).toBe("rated");
  });
  it("supports the changes-requested loop", () => {
    expect(nextStage("draft_submitted", "request_changes", "brand", { revisionsUsed: 0, revisionRounds: 2 })).toBe("changes_requested");
    expect(nextStage("changes_requested", "submit_draft", "creator")).toBe("draft_submitted");
  });
  it("blocks changes beyond agreed revision rounds", () => {
    expect(() => nextStage("draft_submitted", "request_changes", "brand", { revisionsUsed: 2, revisionRounds: 2 })).toThrow(/revision rounds/);
  });
  it("rejects invalid from-stages and wrong actors", () => {
    expect(() => nextStage("applied", "approve_draft", "brand")).toThrow(TransitionError);
    expect(() => nextStage("draft_submitted", "approve_draft", "creator")).toThrow(/creator cannot/);
    expect(() => nextStage("negotiating", "lock_deal", "brand")).toThrow(); // only system after both agree
    expect(canTransition("paid_marked", "confirm_receipt", "brand")).toBe(false);
  });
  it("requires a reason to cancel and only after lock", () => {
    expect(() => nextStage("drafting", "cancel", "brand")).toThrow(/reason/);
    expect(nextStage("drafting", "cancel", "brand", { reason: "Budget cut" })).toBe("cancelled");
    expect(() => nextStage("applied", "cancel", "brand", { reason: "x" })).toThrow();
  });
  it("side exits: reject/withdraw before lock, dispute after", () => {
    expect(nextStage("negotiating", "reject", "brand")).toBe("rejected");
    expect(nextStage("shortlisted", "withdraw", "creator")).toBe("withdrawn");
    expect(() => nextStage("deal_locked", "withdraw", "creator")).toThrow();
    expect(nextStage("payment_due", "dispute", "creator")).toBe("disputed");
    expect(nextStage("disputed", "resolve_dispute", "admin", { prevStage: "payment_due" })).toBe("payment_due");
    expect(() => nextStage("disputed", "resolve_dispute", "brand", { prevStage: "payment_due" })).toThrow();
  });
  it("lists available events per side", () => {
    expect(availableEvents("draft_submitted", "brand")).toEqual(expect.arrayContaining(["request_changes", "approve_draft", "cancel", "dispute"]));
    expect(availableEvents("invited", "creator")).toEqual(expect.arrayContaining(["accept_invite", "withdraw"]));
    expect(MAIN_PATH).toHaveLength(19);
  });
});
