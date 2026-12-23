/**
 * Design tokens — the single source of truth for colour, type, radius, spacing and shadow.
 * `tokens.css` mirrors these values as CSS variables (kept in sync by tests/tokens.test.ts).
 * Components must only reference `var(--…)` — never raw colours.
 */
export const tokens = {
  color: {
    bg: "#f3f4f8", surface: "#ffffff", surfaceAlt: "#f6f7fb", border: "#e7e9f0", borderStrong: "#d0d4e0",
    text: "#13152b", textMuted: "#5e627a", textInverse: "#ffffff",
    primary: "#3a3fd0", primaryHover: "#2d31ab", primarySoft: "#eceefd",
    accent: "#0b8a6e", accentSoft: "#e1f4ee",
    success: "#17803d", successSoft: "#e5f5eb", warning: "#b25a05", warningSoft: "#fdf1e0",
    danger: "#c4262e", dangerSoft: "#fdeced", info: "#3563c9", infoSoft: "#eaf0fc",
    bronze: "#9a5f2e", silver: "#69738a", gold: "#a87800", platinum: "#3d6b8c",
    overlay: "rgba(19, 21, 43, 0.45)", focus: "#8f93f0",
    ink: "#15173a", inkRaised: "#22255a",
  },
  font: {
    sans: "'Inter Variable', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    mono: "ui-monospace, SFMono-Regular, Menlo, monospace",
    size: { xs: "12px", sm: "13px", md: "14px", lg: "16px", xl: "20px", "2xl": "24px", "3xl": "32px", "4xl": "44px" },
    weight: { regular: "400", medium: "500", semibold: "600", bold: "700" },
    lineHeight: { tight: "1.25", normal: "1.5" },
  },
  radius: { sm: "8px", md: "12px", lg: "20px", pill: "999px" },
  space: { 1: "4px", 2: "8px", 3: "12px", 4: "16px", 5: "20px", 6: "24px", 8: "32px", 10: "40px", 12: "48px", 16: "64px" },
  shadow: { sm: "0 1px 2px rgba(19,21,43,.04), 0 1px 4px rgba(19,21,43,.04)", md: "0 1px 2px rgba(19,21,43,.04), 0 8px 24px rgba(19,21,43,.06)", lg: "0 24px 56px rgba(19,21,43,.16)" },
  layout: { sidebar: "248px", maxContent: "1200px", mobileBreakpoint: "768px" },
} as const;
export type Tokens = typeof tokens;
