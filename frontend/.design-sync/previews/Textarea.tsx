import { Textarea } from "creatordesk-ui";

export const Pitch = () => (
  <div style={{ maxWidth: 480 }}>
    <Textarea name="pitch" label="Your pitch" rows={4} hint="2–4 sentences. Why you, and the angle you'd take."
      defaultValue="I write weekly about personal finance for early-career professionals. I'd show my own Autopay setup step by step in a carousel." />
  </div>
);

export const WithError = () => (
  <div style={{ maxWidth: 480 }}><Textarea name="caption" label="Caption" rows={3} defaultValue="Setting up Autopay was easy!" error="Missing mandatory #ad disclosure" /></div>
);
