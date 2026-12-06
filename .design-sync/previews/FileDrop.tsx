import { FileDrop } from "creatordesk-ui";

export const Default = () => (
  <div style={{ maxWidth: 480 }}><FileDrop name="export" accept=".xlsx,.csv" label="Drop your LinkedIn analytics export (XLSX/CSV)" /></div>
);

export const Screenshot = () => (
  <div style={{ maxWidth: 480 }}><FileDrop name="shot" accept="image/*" /></div>
);
