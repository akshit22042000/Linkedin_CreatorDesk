# CreatorDesk UI — how to build with it

CreatorDesk is an Indian LinkedIn creator marketplace (brands ↔ creators, deals, GST invoices, Karma). Copy uses Indian formats: ₹ with lakh grouping (₹1,24,500), dates like "12 Dec", GSTIN/PAN/UTR terms.

## Setup
- No theme provider is needed. Styling comes from `styles.css` (tokens + component CSS). Components are plain React, so import them from `window.CreatorDeskUI`.
- Wrap the app once in `<ToastProvider>` if you use `ActionForm` or `useToast()`. Without it, toasts silently do nothing.
- `Modal` and `Drawer` render their own trigger button and open on click (`trigger`, `title`, children or `(close) => …`). Don't build separate dialog markup.
- `Submit` must sit inside a `<form>` (normally `ActionForm`). It shows "Working…" while pending.

## Styling idiom: small utility classes + CSS variables
Use the components for controls. For layout glue, use these classes, which exist in `_ds_bundle.css`:

| Need | Classes |
|---|---|
| Horizontal / spaced row | `row`, `row-between`, `grow` |
| Vertical stack | `stack`, `stack-sm` |
| Grids | `grid-2`, `grid-3`, `grid-4`, `grid-auto` |
| Text | `small`, `xs`, `muted`, `danger-text`, `mono` |
| Page chrome | `page-head`, `divider`, `kv` |
| Callouts | `alert` + `alert-warning` / `alert-danger` / `alert-success` |
| Board | `kanban`, `kanban-col`, `progress` |

For anything custom, use tokens with `var(--…)` and never hard-code colours:
- Colour: `--color-bg`, `--color-surface`, `--color-surface-alt`, `--color-border`, `--color-text`, `--color-text-muted`, `--color-primary`, `--color-primary-soft`, `--color-accent`, `--color-success`, `--color-warning`, `--color-danger`, `--color-info`, plus `-soft` variants; tiers `--color-bronze` / `--color-silver` / `--color-gold` / `--color-platinum`
- Space: `--space-1` … `--space-10`
- Radius: `--radius-sm` / `md` / `lg` / `pill`
- Shadow: `--shadow-sm` / `md` / `lg`
- Type: `--font-size-xs` … `--font-size-3xl`, `--font-weight-*`; font `--font-sans` (Inter Variable)

## Status semantics (Badge `tone`)
- `success` = paid / approved / live
- `warning` = due soon / pending
- `danger` = overdue / flagged / dispute
- `info` = self-reported data
- `accent` = Verified
- `primary` = in progress
- `bronze` / `silver` / `gold` / `platinum` = Karma tier only

Always show the trust label next to creator metrics.

## Where the truth lives
- `styles.css` and its imports: `tokens/tokens.css` and `_ds_bundle.css`
- Each component's `.d.ts` and `.prompt.md`

## Example
```jsx
const { Card, StatTile, Badge, Button, Table } = window.CreatorDeskUI;
<div className="stack">
  <div className="grid-3">
    <StatTile label="Received" value="₹1,24,500" />
    <StatTile label="Outstanding" value="₹38,000" sub="2 invoices" />
    <StatTile label="Overdue" value="₹12,150" sub="Reminder sent" />
  </div>
  <Card title="UPI Autopay launch" actions={<Badge tone="success">Open</Badge>}>
    <p className="small muted">PaisaPlus · Fintech · Applications close 18 Dec</p>
    <div className="row"><Button size="sm">Apply</Button><Button size="sm" variant="ghost">View brief</Button></div>
  </Card>
</div>
```
