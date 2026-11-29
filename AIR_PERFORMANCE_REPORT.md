# AIR_PERFORMANCE_REPORT — Bundle Optimization & Benchmarks

## 1. Frontend Bundle Optimization (`npm run build`)
Replaced eager single-bundle loading with `React.lazy` route splitting for `WorkspacePage` and `manualChunks` in `vite.config.ts` (`charts`, `icons`, `react-vendor`):

| Asset | Baseline Size | Optimized Size | Gzip Size |
|---|---:|---:|---:|
| Main Entry JS (`dist/assets/index-*.js`) | `1,023.84 kB` | **`36.46 kB`** | **`10.04 kB`** |
| Lazy `WorkspacePage` JS | Bundled eagerly | `88.41 kB` | `17.08 kB` |
| Lazy `charts` (`recharts`) JS | Bundled eagerly | `497.42 kB` | `142.05 kB` |
| `icons` (`lucide-react`) JS | Bundled eagerly | `10.54 kB` | `4.17 kB` |
| `react-vendor` JS | Bundled eagerly | `394.88 kB` | `120.53 kB` |

- Result: **96.4% reduction** in initial entry script size; zero Vite chunk warnings.

## 2. Algorithmic Micro-Benchmarks (`npm run bench` — `scripts/benchmark.ts`)
Measured locally on Node `v22.17.0`:
- **Scenario Classifier (US/EU + Escalation):** `1,331,984 ops/sec` (`0.000751 ms/op`)
- **Full Deterministic Recommendation Bundle:** `160,111 ops/sec` (`0.006246 ms/op`)
- **Commute + Community Impact Calculators:** `367,396 ops/sec` (`0.002722 ms/op`)
- **Prompt Injection & Secret Scrubber:** `427,756 ops/sec` (`0.002338 ms/op`)

## 3. Caching & AI Latency
- Bounded `TtlCache` caches Open-Meteo AQ/Weather (`10 min`, max `200` entries) and Geocoding (`60 min`, max `300` entries).
- Gemini 2.5 Flash configured with `thinkingBudget: 0` and `maxOutputTokens: 600` (verified live on Vercel: `1,521 ms` chat, `5,649 ms` explain).
