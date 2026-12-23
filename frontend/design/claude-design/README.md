# Claude Design redesign: source of truth

Project: https://claude.ai/design/p/012b0e2f-b9d3-45a6-b450-917bcc6c324b. The templates are under `templates/<slug>/`, one per screen.

| # | Template | App route |
|---|---|---|
| 1–2 | creatordesk-app/CreatorHome | app shell, /creator |
| 3 | brand-dashboard | /brand |
| 4 | creator-marketplace | /creator/marketplace |
| 5 | campaign-detail | /creator/marketplace/[id] |
| 6 | deal-workspace | /deals/[id] |
| 7 | brand-campaign | /brand/campaigns/[id] |
| 8 | brand-discover | /brand/discover |
| 9 | media-kit | /kit/[slug] |
| 10 | creator-ledger | /creator/ledger |
| 11 | karma | /karma |
| 12 | landing | / |
| 13 | auth | /login, /signup |

The handoff from Claude Design proposed:
- **Tokens:** applied as-is in `src/styles/tokens.css`. The on-ink money colours became `--color-*-on-ink` tokens.
- **New components:** SidebarNav, TopBar, MobileTabBar, HeroMoneyCard, SplitBar, Sparkline, BarChart, HBarList, ProgressRing, TierProgress, StageTrack, NextActionBar, ActionRow, Checklist, TrustLabel, PriceVsBudget, CampaignCard, CreatorKitCard, KanbanColumn/Card, OfferVersion/OfferDiff, InvoiceSummary, QuotaMeter, SegmentedControl, RolePicker.
- **Changes to existing components:**
  - Card variants elevated, ink and flat, plus a subtitle.
  - StatTile size `lg`, with trust, delta and chart props.
  - Button variants `inverse` and `ghost-inverse`, plus size `lg`.
  - Badge `size` and dot.
  - Avatar uses a deterministic colour per name, with a rounded shape for brands.
  - Tabs take a count.
  - Table gets row hover and tabular numbers.
  - Input gets prefix and suffix.
  - ChatBubble gets an avatar slot.
  - Timeline dots take a tone.
