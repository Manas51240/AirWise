# AIR_SECURITY_AUDIT — OWASP Hardening & Red-Team Verification

## 1. Security Controls Implemented
- **Prototype Pollution Defense (`server/app.ts`, `server/validation/schemas.ts`):** `hasPrototypePollutionKey()` recursively blocks `__proto__`, `constructor`, and `prototype` keys across JSON payloads with HTTP `400`.
- **Runtime Boundary Validation (`zod` + `server/utils/validation.ts`):** `CommuteCalculateSchema`, `CommunityEstimateSchema`, `validateUserProfile`, `validateLocation`, and `sanitizeText` enforce strict numeric bounds, character-code control-char stripping, and `64 KB` JSON payload caps (`413` on overflow).
- **Prompt Injection Defense (`server/services/ai/promptBuilder.ts`):** `inspectPromptInput()` detects adversarial override/exfiltration phrases, neutralizes `<`/`>` breakout tags, wraps user input in `<untrusted_user_message>` delimiters, and logs scrubbed warnings.
- **Secret & PII Redaction (`server/utils/errorSanitizer.ts`, `server/utils/logger.ts`):** `maskSensitiveData()` and `sanitizeSensitiveString()` scrub `AQ.*` keys, `AIza*` keys, Bearer tokens, passwords, and emails; `formatSafeErrorResponse()` returns opaque `requestId` values with zero stack trace leakage.
- **HTTP Security Headers (`server/middleware/securityHeaders.ts`):** Enforces `Content-Security-Policy`, `Strict-Transport-Security`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, and `Permissions-Policy`.
- **Spoof-Resistant Rate Limiting (`server/middleware/rateLimit.ts`):** Uses Express `req.ip` (`60 req/min` standard, `20 req/min` AI endpoints) with `Retry-After` headers.

## 2. Red-Team Automated Verification (`server/services/__tests__/securityRedTeam.test.ts`)
- `6/6` red-team security tests passing (`npm run test:server`).
- Live deployment headers verified on `https://airwise-commons.vercel.app/api/health`.
