import type { ReactNode } from "react";
export function ChatBubble({ author, when, mine, system, children }: { author?: ReactNode; when?: string; mine?: boolean; system?: boolean; children: ReactNode }) {
  return <div className={["bubble", mine && "mine", system && "system"].filter(Boolean).join(" ")}>{!system && <div className="meta">{author} · {when}</div>}<div className="pre">{children}</div></div>;
}
