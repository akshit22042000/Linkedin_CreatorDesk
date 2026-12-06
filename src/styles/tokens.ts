/**
 * Design tokens — the single source of truth for colour, type, radius, spacing and shadow.
 * `tokens.css` mirrors these values as CSS variables (kept in sync by tests/tokens.test.ts).
 * Components must only reference `var(--…)` — never raw colours.
 */
export const tokens = {
  color: {
    bg: "#f5f6f8", surface: "#ffffff", surfaceAlt: "#f0f2f5", border: "#dfe3e8", borderStrong: "#c5ccd4",
    text: "#1b1f24", textMuted: "#5b6570", textInverse: "#ffffff",
    primary: "#1f5fbf", primaryHover: "#184d9b", primarySoft: "#e7effb",
    accent: "#0f8a7a", accentSoft: "#e3f4f1",
    success: "#1e7d3c", successSoft: "#e5f4ea", warning: "#a15c00", warningSoft: "#fdf1de",
    danger: "#b42318", dangerSoft: "#fdeceb", info: "#2b5bb5", infoSoft: "#e8eefb",
    bronze: "#9a6b3f", silver: "#6f7a86", gold: "#a57a00", platinum: "#4b5bab",
    overlay: "rgba(16, 24, 40, 0.45)", focus: "#7aa7ef",
  },
  font: {
    sans: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    mono: "ui-monospace, SFMono-Regular, Menlo, monospace",
    size: { xs: "12px", sm: "13px", md: "14px", lg: "16px", xl: "20px", "2xl": "24px", "3xl": "30px" },
    weight: { regular: "400", medium: "500", semibold: "600", bold: "700" },
    lineHeight: { tight: "1.25", normal: "1.5" },
  },
  radius: { sm: "6px", md: "8px", lg: "12px", pill: "999px" },
  space: { 1: "4px", 2: "8px", 3: "12px", 4: "16px", 5: "20px", 6: "24px", 8: "32px", 10: "40px" },
  shadow: { sm: "0 1px 2px rgba(16,24,40,.06)", md: "0 4px 12px rgba(16,24,40,.08)", lg: "0 12px 32px rgba(16,24,40,.16)" },
  layout: { sidebar: "232px", maxContent: "1200px", mobileBreakpoint: "768px" },
} as const;
export type Tokens = typeof tokens;
