# AIR_PROJECT_AUDIT — AirWise Commons Discovery & Gap Analysis

**Project Root:** `e:\Challenege 6`  
**Repository:** `https://github.com/Manas51240/AirWise` (single branch `main`, baseline commit `525dc54`)  
**Live Deployment:** `https://airwise-commons.vercel.app`  
**Reference Benchmark:** `MOMENTIQ` (`https://github.com/Manas51240/MOMENTIQ.git`)  
**Current External Evaluator Baseline:** `96.41 / 100` (Code Quality `88`, Security `99`, Efficiency `100`, Testing `96`, Accessibility `98`, Problem Statement Alignment `100`)

---

## 1. Existing Stack & Architecture Map
- **Frontend:** React 19, TypeScript 5.8, Vite 8, Tailwind CSS v4, Lucide React, Recharts (`src/`).
- **Backend & Serverless:** Node.js 22 ESM, Express 4 (`server.ts`, `server/app.ts`, `api/index.ts` for Vercel).
- **External Integrations:** Open-Meteo Air Quality, Weather, and Geocoding APIs (`server/services/`), plus Google Gemini (`@google/genai` v3.6.1, `v1beta`, `gemini-2.5-flash`) with deterministic fallback.
- **Persistence:** Bounded in-memory `TtlCache` on server (`server/utils/cache.ts`); privacy-first `localStorage` on client (`src/services/storageService.ts`).

---

## 2. Gap Analysis vs. MOMENTIQ Engineering Standards

| Dimension | Baseline Score | Root Gaps Identified in AirWise | Planned Remediation |
|---|---:|---|---|
| **Code Quality** | **88 / 100** | 1. Large modules >200 LOC (`geminiService.ts` 415, `api.ts` 385, `OnboardingProfileForm.tsx` 360, `recommendationService.ts` 350, `App.tsx` 286, `IndoorAirModule.tsx` 276).<br>2. No Prettier formatting config (`.prettierrc.json`) or `.editorconfig`.<br>3. No structured logger or recursive PII/secret scrubber (`server.ts` uses `console.log`/`console.error`).<br>4. Ad-hoc manual `typeof` request validation instead of centralized `zod` runtime schemas. | Decompose every >200-LOC module into focused single-responsibility files, add `.prettierrc.json` + `.editorconfig`, add `logger.ts` + `errorSanitizer.ts`, and introduce `zod` API boundary schemas. |
| **Security** | **99 / 100** | 1. No dedicated OWASP red-team test suite covering prototype pollution, XSS payloads, oversized payloads, or secret-masking verification.<br>2. No automated prompt-injection pattern detector/neutralizer.<br>3. Missing centralized safe error formatter with request IDs. | Add `errorSanitizer.ts`, prototype-pollution + prompt-injection guards in `validation.ts`/`promptBuilder.ts`, and `securityRedTeam.test.ts`. |
| **Efficiency** | **100 / 100** | `vite build` reports a single `1,023.84 kB` JS bundle chunk; no reproducible `npm run bench` micro-benchmark script. | Code-split `WorkspacePage` (`React.lazy`) + `manualChunks` in `vite.config.ts`, and add `scripts/benchmark.ts`. |
| **Testing** | **96 / 100** | 1. No `vitest --coverage` measurement.<br>2. No Playwright end-to-end tests (`e2e/workflow.spec.ts`, `e2e/accessibility.spec.ts`).<br>3. No dedicated red-team security or prompt-injection test suites.<br>4. No GitHub Actions CI/CD workflow. | Add `securityRedTeam.test.ts`, Playwright E2E + `@axe-core/playwright` specs, coverage reporting, and `.github/workflows/ci.yml`. |
| **Accessibility** | **98 / 100** | Needs automated real-browser WCAG 2.2 AA scan via `@axe-core/playwright` across all views and modals (in addition to `jsdom` axe checks). | Run real-browser WCAG 2.2 AA checks and fix any computed contrast/focus/ARIA findings. |
| **Problem Statement Alignment** | **100 / 100** | Already covers all core requirements; preserve 100% behavior while tightening traceability documentation. | Maintain full parity and produce `AIR_REQUIREMENT_TRACEABILITY.md`. |
