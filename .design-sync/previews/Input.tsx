import { Input } from "creatordesk-ui";

export const States = () => (
  <div className="stack" style={{ maxWidth: 360 }}>
    <Input name="linkedin" label="LinkedIn profile URL" placeholder="https://www.linkedin.com/in/…" />
    <Input name="rate" label="Carousel rate (₹)" defaultValue="25000" hint="Brands see this on your media kit" />
    <Input name="gstin" label="GSTIN" defaultValue="27ABCDE1234F1Z" error="GSTIN must be 15 characters" />
  </div>
);

export const Bare = () => (
  <div style={{ maxWidth: 360 }}><Input name="q" placeholder="Search creators, campaigns, deals…" /></div>
);
