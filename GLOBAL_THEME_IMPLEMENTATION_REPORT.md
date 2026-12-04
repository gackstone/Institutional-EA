# Global Theme Implementation Report

## Existing theme architecture

- The web app uses React, Vite, Tailwind CSS, and a shared `SiteLayout`; Tailwind already supports the `dark` class strategy. Many page styles were explicitly set to dark colors, and the HTML entry point forced dark mode.
- The Windows companion already had a persistent `ThemeProvider`, shared design tokens, and chart theme updates. Its theme control was only present in selected screens.
- The mobile companion already has its own persistent theme and token support. No mobile companion code needed changes.
- The web project does not currently contain trading chart components. Trading charts are in the Windows companion and use its existing theme-aware chart configuration.

## Implemented architecture and behavior

- Added a centralized web theme provider with `dark` and `light` themes, initialized from a saved preference or the operating system preference when no preference exists.
- User choices are saved in `localStorage` under `iea_theme_preference`, persist across routes and reloads, and synchronize between tabs. An explicit saved choice takes precedence over subsequent system preference changes.
- The web entry point applies the saved/system theme before React starts to prevent a flash of the wrong theme. Theme changes update the document color scheme and browser theme color without a reload.
- Added one shared theme toggle in the web site header and a reusable toggle in the Windows companion headers and mobile navigation. Controls have accessible names, tooltips, keyboard operation, and touch-sized targets.
- Added light palette overrides while preserving the existing dark palette, blue accent, semantic status colors, and existing page layout. Reduced-motion preferences suppress theme transitions.
- No authentication, payment, subscription, database, API, or trading execution logic was changed. Existing chart calculations and data were not changed.

## Coverage

- The web provider wraps the full routed app, so the shared theme is available on public, authentication, account, subscription, and admin route groups using the shared site layout.
- Light palette rules cover the shared page surfaces, cards, controls, forms, tables, and navigation classes in the web app. Some admin screens are source-only and were not visually inspected against a live production account.
- Windows companion sub-screen headers now share the same toggle, with a mobile toggle in the bottom navigation. Its existing chart theme handling remains connected to the global companion theme.
- The separate mobile companion already supports the theme preference; this task did not change it.

## Files changed

- `apps/web/index.html` — early theme initialization to avoid incorrect-theme flash.
- `apps/web/src/App.tsx` — global web provider.
- `apps/web/src/context/ThemeContext.tsx` — web theme state, persistence, system preference, and document synchronization.
- `apps/web/src/components/SiteLayout.tsx` — consistent accessible site-header toggle.
- `apps/web/src/index.css` — light theme palette and reduced-motion behavior.
- `companion/src/components/ThemeToggleButton.tsx` — shared Windows companion control.
- `companion/src/App.tsx`, `companion/src/components/screens/CoreTradingScreens.tsx`, `companion/src/components/screens/MonitoringSettingsScreens.tsx` — expose the shared control across companion screens.
- `companion/vite.config.ts` and `companion/package.json` — make the existing production build configuration work in the package's ES module setup.

## Verification

- Web production build: passed (`npm run build:web`).
- Windows companion production build: passed (`npm run build --workspace=companion`). Vite emitted a non-fatal warning that the generated JavaScript chunk exceeds 500 kB.
- Existing Windows companion tests: 54 passed, 0 failed (`npm test --workspace=companion`).
- Both production builds run TypeScript checks. There is no project lint script configured for these packages.
- A live browser/device visual pass and interactive sign-in, payment, PWA restart, and trading regression scenarios were not performed in this environment. The automated companion tests and builds do not substitute for those manual checks.

## Outstanding issues

- The companion bundle size warning remains; it is unrelated to theme behavior and does not block the build.
- Manual visual checks on desktop/tablet/mobile and interactive checks in deployed authenticated, payment, and live trading environments remain outstanding.
- The Git push publishes the source changes to `origin/main`; production website/app deployment still depends on the repository's configured deployment workflow.
