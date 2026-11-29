# AIR_BASELINE_TEST_REPORT — Pre-Refactoring Baseline

**Captured At:** 2026-11-29 (Commit `525dc54`, prior to MOMENTIQ-aligned upgrades)

---

## 1. Type Checking & Linting Baseline
- **Command:** `npm run lint` (`tsc --noEmit && eslint .`)
- **Result:** Exit code `0` (0 TypeScript errors, 0 ESLint errors/warnings)
- **Gap Noted:** No Prettier config (`.prettierrc.json`), no `.editorconfig`, no `npm run format:check`, and several modules exceeded 200–400 LOC.

---

## 2. Automated Test Baseline
- **Server Test Command:** `npm run test:server` (`tsx --test server/services/__tests__/*.test.ts`)
  - **Suites:** `5` passed, `0` failed
  - **Tests:** `20` passed, `0` failed (`apiRoutes.test.ts`, `geminiService.test.ts`, `impactAndCommunity.test.ts`, `infraAndServices.test.ts`, `recommendationService.test.ts`)
- **UI Test Command:** `npm run test:ui` (`vitest run`)
  - **Test Files:** `1` passed (`src/__tests__/App.test.tsx`)
  - **Tests:** `5` passed, `0` failed (including `jsdom` `axe-core` checks)
- **Gaps Noted:** No code-coverage run, no dedicated red-team security suite, no Playwright real-browser E2E or real-CSS WCAG contrast scan, and no benchmark suite.

---

## 3. Production Build Baseline
- **Command:** `npm run build` (`vite build`)
- **Result:** Succeeded (`dist/index.html` `0.76 kB`, `dist/assets/index-*.css` `31.51 kB`, `dist/assets/index-*.js` `1,023.84 kB` / `291.11 kB` gzip)
- **Gap Noted:** Vite emitted a >500 kB single-chunk warning on the main JS bundle because `WorkspacePage` and `recharts` were eagerly bundled.
