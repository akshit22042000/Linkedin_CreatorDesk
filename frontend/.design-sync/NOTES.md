# design-sync notes (CreatorDesk UI)

- **Source:** the app's own kit in `src/components/ui`. There is no Storybook and no published package. `node .design-sync/build-ui-pkg.mjs` builds a local package `creatordesk-ui` into `.design-sync/.cache/nm/`:
  - esbuild handles the JS.
  - tsc emits the .d.ts files via the generated `tsconfig.ui.json`, with `rootDir ../../src` because Avatar imports `@/shared/format`.
  - Run it before every converter or resync run.
- **Upload helper:** `@/api/send-files` (used by ActionForm) is aliased to a no-op shim, because previews have no backend.
- **Next.js shims:** `next/link` and `next/navigation` are aliased to `.design-sync/shims/*`, so components render outside Next. Links become a plain `<a>`, and the router is a no-op.
- **Font:** Inter ships via `@fontsource-variable/inter` (`extraFonts`). The family is named 'Inter Variable' in `tokens.css`.
- **Overrides:**
  - Modal, Drawer and ToastProvider use `cardMode: single` with a viewport.
  - Table uses `cardMode: column`.
  - The Modal and Drawer previews auto-click their trigger inside a 460px wrapper with `transform: translateZ(0)`, which contains the fixed overlay. Without it, the overlay collapses to a strip.
- **Re-sync risks:**
  - New UI components must be exported from `src/components/ui/index.ts`.
  - Adding another `@/` import outside `src/` breaks the rootDir.
- **Known warnings:** none (25/25 render cleanly).
- All components are in the "general" group. Regrouping later would need docs stubs with a category.
