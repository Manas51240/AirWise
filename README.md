# AirWise Commons — Winter Smog & Urban Air Intelligence for Families and Communities

AirWise Commons is a full-stack GenAI-powered web application designed to help **families and neighborhoods** navigate severe winter smog and urban air pollution. It combines live Open-Meteo environmental telemetry with a deterministic EPA/WHO decision engine, cost-tiered indoor air quality (IAQ) hacks, exposure-safe commute planning, a neighborhood collective impact & bulletin hub, and a rule-grounded Google Gemini assistant.

---

## 1. Chosen Vertical

**Urban Environmental Health & Sustainable Living — Winter Smog & Urban Air Pollution Navigation**

Specifically built around two interconnected personas:
1. **Families & Households** (including children, older adults, individuals with respiratory sensitivities, and varied income/equipment tiers) needing actionable daily routines, cost-accessible indoor air protection, and plain-language explanations of impact.
2. **Neighborhoods & School Communities** needing coordinated carpooling, clean-air airing windows, open-burning alternatives, and shareable community bulletins.

---

## 2. Approach and Logic

AirWise Commons uses a **deterministic-first, safety-locked GenAI architecture**:

1. **Data Integrity & Fail-Closed Validation Gate (`server/services/recommendationService.ts`)**
   - Validates physical pollutant bounds (`PM2.5`, `PM10`, `NO₂`, `O₃`, `CO`, `US AQI`, `European AQI`), observation freshness (`<= 90 minutes`), and future clock skew (`<= 30 minutes`).
   - Checks weather consistency (`temperatureC`, `relativeHumidityPct`, `windSpeedKmh`, WMO codes) and flags conflicting or drifted weather observations rather than guessing.
   - If air-quality telemetry is missing, stale, or invalid, the engine **fails closed** (`reliable: false`, `scenario: 'UNAVAILABLE'`) instead of generating speculative advice.

2. **Scale-Aware Scenario Classification & Thermal Inversion Detection**
   - Keeps **US EPA AQI (`0–500`)** and **European EEA AQI (`0–100+`)** strictly separate—never treating numeric values interchangeably.
   - Escalates severity across `SCENARIO_1_GOOD` → `SCENARIO_4_SEVERE` using both headline indices and individual pollutant breakpoints (`PM2.5`, `PM10`, `NO₂`, `O₃`).
   - Computes winter **Thermal Inversion Risk** (`low` / `moderate` / `high`) in `server/services/weatherService.ts` from wind speed, temperature, humidity, and fog codes (`45`, `48`).

3. **Local-Timezone Clean-Air Window & Cost-Tiered Recommendations**
   - Converts 24-hour Open-Meteo hourly forecasts into the selected city's **local IANA timezone** (`server/utils/timezone.ts`) so families see real local clock windows (e.g., *"2:00 PM"* rather than UTC).
   - Generates tailored actions across five daily periods (`Morning`, `Commute & Errands`, `Outdoor & Exercise`, `Indoor Air Hacks`, `Evening & Community`), ordered by household budget priority (`Zero-Cost Routine`, `Low-Cost DIY`, `Equipment`).
   - Every recommendation explains **Action**, **Why It Matters**, **Direct Household Impact**, and **Community & Sustainability Impact**, explicitly tagged as `estimated` vs `directly_measured`.

4. **Live AQI Commute Guardrail & Community Multiplier (`environmentalImpactService.ts`, `communityService.ts`)**
   - Evaluates 5 commute modes (`private_vehicle`, `carpool`, `public_transit`, `cycling`, `walking`) using DEFRA/IEA `g CO₂e/km` factors.
   - Automatically **blocks recommending or logging walking and cycling** when `US AQI >= 101` or `PM2.5 >= 35.5 µg/m³` so users do not inhale elevated particulate doses.
   - Models neighborhood-scale carpool and no-burn savings (`CO₂e` and local `PM2.5` grams avoided) and generates a copy/share-ready **Neighborhood Clean-Air Bulletin**.

5. **Rule-Grounded Gemini AI (`server/services/geminiService.ts`)**
   - Runs the deterministic engine on the server *before* calling Gemini (`@google/genai`).
   - Wraps user chat messages in `<untrusted_user_message>` delimiters and locks scenario, safety rules, and telemetry in the system context.
   - Degrades gracefully to an explicitly labeled `deterministic-fallback` summary when `GEMINI_API_KEY` is not set.

---

## 3. How the Solution Works

### Architecture Overview

```text
airwise-commons/
├── api/
│   └── index.ts                        # Vercel serverless adapter for Express /api/*
├── vercel.json                         # Vercel build, output (dist) & SPA/API rewrites
├── server.ts                           # Express HTTP entrypoint
├── server/
│   ├── app.ts                          # Express app factory (API + Vite/static SPA)
│   ├── config/constants.ts             # Bounds, TTLs, DEFRA/EMEP/EPA factors
│   ├── middleware/
│   │   ├── rateLimit.ts                # IP rate limiter (req.ip, 60/min & 20/min)
│   │   └── securityHeaders.ts          # CSP, nosniff, X-Frame-Options, Referrer-Policy
│   ├── routes/api.ts                   # REST endpoints under /api/*
│   ├── services/
│   │   ├── airQualityService.ts        # Open-Meteo AQ client + local timezone hourly slice
│   │   ├── weatherService.ts           # Open-Meteo weather + thermal inversion risk
│   │   ├── geocodingService.ts         # City search + IANA timezone lookup
│   │   ├── recommendationService.ts    # Scale-aware scenario classifier & orchestrator
│   │   ├── recommendationBuilders.ts   # Modular 5-period cost-tiered routine builders
│   │   ├── telemetryValidation.ts      # Fail-closed bounds, freshness & weather checks
│   │   ├── environmentalImpactService.ts # 5-mode commute CO2e + AQI guardrail
│   │   ├── communityService.ts         # Neighborhood carpool/no-burn estimator & bulletin
│   │   ├── geminiService.ts            # Grounded Gemini explainer & chat + fallback
│   │   └── __tests__/                  # Unit, cache/rate-limit & HTTP integration tests
│   └── utils/
│       ├── cache.ts                    # Bounded TTL/LRU in-memory cache
│       ├── timezone.ts                 # Safe IANA local time formatter
│       └── validation.ts               # Sanitization, strict bounds & profile checks
└── src/
    ├── App.tsx                         # Top-level orchestration & localStorage persistence
    ├── pages/
    │   ├── LandingPage.tsx             # Public overview & live telemetry preview
    │   └── WorkspacePage.tsx           # 8-tab keyboard-accessible workspace
    ├── components/
    │   ├── CitySearchInput.tsx         # Debounced geocoding combobox + presets
    │   ├── LiveTelemetryCard.tsx       # Live AQI, PM2.5/PM10/NO2, weather & inversion card
    │   ├── InfoModal.tsx               # Safety, data integrity & methodology dialog
    │   ├── SeverityBadge.tsx           # Non-color-only severity & cost-tier badges
    │   ├── charts/                     # Recharts + toggleable accessible data tables
    │   ├── chat/GeminiChatPanel.tsx    # Grounded Q&A chat UI
    │   ├── dashboard/                  # Overview, Plan, Indoor Hacks, Commute, Community, Impact
    │   └── forms/OnboardingProfileForm.tsx # Household profile configuration
    └── __tests__/                      # Vitest + React Testing Library + axe-core tests
```

### API Endpoints
- `GET /api/health` — Service status and boolean `aiAssistantConfigured` check.
- `GET /api/geocode?q=` — Debounced city search with IANA timezones.
- `GET /api/environment?lat=&lon=&timezone=` — Concurrent air quality + weather telemetry with TTL cache.
- `POST /api/recommendations` — Runs deterministic decision engine using server-resolved telemetry and validated household profile.
- `POST /api/recommendations/explain` — Generates a plain-language household briefing via Gemini (or labeled deterministic fallback).
- `POST /api/commute/calculate` — Evaluates 5 commute modes and live AQI outdoor safety cutoffs.
- `POST /api/community/estimate` — Computes collective neighborhood carpool & no-burn savings + bulletin text.
- `POST /api/chat` — Multi-turn rule-grounded AI chat.

### Setup & Running Locally

**Prerequisites:** Node.js `>= 22.0.0`, npm `>= 10`.

```bash
git clone <your-public-repo-url>
cd airwise-commons
npm install
cp .env.example .env   # Optional: add GEMINI_API_KEY for live Gemini replies
```

- **Development (Express + Vite HMR):**
  ```bash
  npm run dev
  ```
  Open `http://localhost:3000`.
- **Production Build & Start:**
  ```bash
  npm run build
  NODE_ENV=production npm start
  ```
- **Type Check & Full Test Suite (Backend Unit + HTTP Integration + UI + `axe-core` Accessibility):**
  ```bash
  npm run lint
  npm test
  ```

---

## 4. Assumptions and Limitations

- **Modeled vs. Regulatory Ground Sensors:** Live air quality comes from Open-Meteo's global Copernicus/CAMS ensemble rather than local regulatory station networks (e.g., official India CPCB AQI). When viewing Indian cities, the UI explicitly discloses the Open-Meteo scale used.
- **Estimated Household & Community Impacts:** Commute `CO₂e`, tailpipe/biomass `PM2.5` grams avoided, and indoor air improvements are deterministic estimates derived from DEFRA, IEA, EMEP/EEA, and EPA AP-42 factors—not direct IoT indoor sensor readings or measured ambient city-wide AQI changes.
- **Non-Medical Guidance:** Guidance follows WHO/EPA public-health thresholds and does not provide clinical diagnoses or medication advice.
- **Client-Side Persistence:** Household profiles, HEPA/DIY filter schedules, and logged impact entries are stored locally in browser `localStorage` for privacy with zero PII collected server-side.
- **In-Memory Caches & Rate Limits:** Server TTL caches and IP rate-limit buckets are process-local and reset on server restart.
