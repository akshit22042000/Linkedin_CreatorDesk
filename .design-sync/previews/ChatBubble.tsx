import { ChatBubble } from "creatordesk-ui";

export const Thread = () => (
  <div className="stack-sm" style={{ maxWidth: 520 }}>
    <ChatBubble system>Aarav moved the deal to Draft submitted</ChatBubble>
    <ChatBubble author="Meera · PaisaPlus" when="10:12">Loved the hook! Can we mention the 2-minute setup in slide 1?</ChatBubble>
    <ChatBubble author="You" when="10:20" mine>Sure — updating now, v3 in an hour.</ChatBubble>
  </div>
);
