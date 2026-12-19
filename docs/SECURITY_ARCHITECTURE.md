# STYLIQ — Security Architecture & Risk Register

> **Status:** Code-level hardening implemented (OWASP ASVS Level 2 target). **Not yet production-ready** until live PostgreSQL/Supabase, Cloudflare R2, background media workers, Redis-backed rate limiting/revocation, and an approved 18+ age-assurance provider are provisioned and verified end-to-end.

---

## 1. Threat Model & Trust Boundaries

| Asset / Surface | Primary Threats | Current Controls | Remaining Gap |
| --- | --- | --- | --- |
| Identity & Sessions (`server/src/services/auth.ts`, `supabase.ts`, `middleware.ts`) | Credential stuffing, forged/expired JWTs, account takeover, session replay after logout | `bcryptjs` password hashing (10 rounds), HS256 JWT with `iss`/`aud`/`exp` verification and `crypto.randomUUID()` `jti`, Supabase `auth.getUser()` verification path, dev-only mock token fallback gated behind `!isProduction`, `authRateLimiter` (30/min) | Process-local `revokedTokenJtis` resets on restart; web session transport uses Bearer tokens rather than `HttpOnly`/`Secure`/`SameSite` cookies + CSRF tokens |
| Authorization & Visibility (`server/src/policies/authorization.ts`, `store.ts`, `002_rls_and_safety_fixes.sql`) | Broken object-level authorization (BOLA/IDOR), cross-user leaks, suspended account abuse, recursive RLS | Centralized `requireActiveAccount`, `requireRole`, `requireVerifiedAdult`, `canViewPost`, `canViewProfile`, `canInteractWithPost`; recipient-scoped notifications & appeals; ownership checks on upload complete/status, post delete, comment delete; non-recursive `can_view_post_attrs()` RLS migration | Live PostgreSQL migration & RLS test suite not yet executed (`DATABASE_URL` unprovisioned); Express routes still mutate `ServerStore` (or atomic JSON `dev-file` mode) |
| Input Validation & Mass Assignment (`server/src/app.ts`) | Privilege escalation (`role`, `ageVerificationStatus`, counters), malformed pagination, XSS | `.strict()` Zod schemas on sign-in, sign-up, onboarding, profile patch, post create, comments, signed-upload, safety reports, appeals, recommendation preferences, and feedback; strict regex/range query validation on `/api/v1/feed`; `sanitizeText()` | Expand `.strict()` schema coverage to `/explore/search` query params and remaining read endpoints |
| CORS & HTTP Hardening (`server/src/app.ts`, `middleware.ts`) | Cross-origin credential theft, clickjacking, MIME sniffing, stack trace disclosure | Strict origin allowlist (`CORS_ALLOWED_ORIGINS`) enforced in all environments with explicit `methods`/`allowedHeaders` and `403 CORS_ORIGIN_DENIED` on blocked origins; `helmet`, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`; `safeErrorHandler` suppresses stack traces | HSTS & strict CSP to be finalized at the HTTPS edge/reverse proxy |
| Media Upload Pipeline (`server/src/services/storage.ts`, `app.ts`) | Malicious file upload, EXIF/GPS leakage, unauthorized completion | MIME allowlist, size limits, UUID object keys (`incoming/...`), ownership check on complete/status, safe default `status: 'processing'`, `exifStripped: false`, `scanStatus: 'pending'` | Direct Cloudflare R2 signed uploads, magic-byte inspection, Sharp EXIF stripping, FFmpeg transcoding, and CSAM/malware scanning require external worker infrastructure |
| Age Assurance (18+ Gate) | Self-declaration bypass by minors | Minor DOB rejected with `403`; adult sign-up enters `ageVerificationStatus: 'pending'` (never auto-`verified_18_plus`); `AgeVerificationStatusSchema` tracks `not_started`, `self_declared`, `pending`, `verified_18_plus`, `failed`, `restricted`, `expired` | External approved verification provider (e.g., DigiLocker/legal-approved flow) is not yet integrated |
| Creator Monetization (Phase 6) | Premature payouts, fraudulent ledger writes | `/api/v1/creator-ledger` strictly returns `403 PHASE_6_LOCKED` across all methods | Remains locked until legal, tax, fraud, and payment provider approvals |
| Analytics Integrity | Fabricated metrics presented as real | `buildCreatorInsights` and mock client return `avgWatchCompletionPct: null`, `followerGrowthNet: null`, `dataStatus: 'insufficient_data'` | Real telemetry aggregation pipeline pending persistent Postgres event tables |

---

## 2. Centralized Authorization Sequence

Every protected mutating request follows this sequence:

1. **Request context & headers:** `requestContext` assigns `X-Request-Id`; `helmet`, `securityHeaders`, strict `cors`, `express.json({ limit: '1mb' })`.
2. **Rate limiting:** `TRUST_PROXY` configured explicitly (`0` default); category-prefixed limiter keyed by `viewerId ?? req.ip` (`general`: 500/min, `auth`: 30/min, `upload`: 20/min, `report`: 15/min).
3. **Authentication:** `attachViewer` checks Supabase access token (when configured) → HS256 JWT (with `jti` revocation check) → dev/test mock token fallback (strictly disabled when `NODE_ENV=production`).
4. **Account status check:** `requireActiveAccount(store)` blocks `suspended` and `deleted` accounts with `403 ACCOUNT_RESTRICTED`. Sign-in also checks account status *after* password verification to avoid account enumeration.
5. **Role / ownership / visibility:** `requireRole(['moderator', 'admin'])` on admin moderation routes; `serverCanViewPost` / owner checks on posts, comments, notifications, appeals, and uploads.
6. **Strict schema validation:** Zod `.strict()` rejects unexpected fields (preventing mass assignment of `role`, `accountStatus`, `ageVerificationStatus`, or counters).
7. **Sanitized error handling:** `safeErrorHandler` logs errors with redacted secrets and returns generic `500 INTERNAL_ERROR` or `403 CORS_ORIGIN_DENIED` without stack traces.

---

## 3. Session Lifecycle & Revocation Window

- **Current implementation (`dev` / API tests):**
  - Access tokens are HS256 JWTs signed with `JWT_SECRET`, `issuer: 'styliq-api'`, `audience: 'styliq-web'`, `expiresIn: '24h'`, and a `crypto.randomUUID()` `jti`.
  - Calling `POST /api/v1/auth/logout` adds the token's `jti` to `revokedTokenJtis` (`Set<string>`), immediately invalidating it within the same API process.
  - **Limitation:** Because `revokedTokenJtis` is process-local, a server restart or a multi-instance deployment allows a logged-out JWT to remain accepted until its `exp` (up to 24h).
- **Target production architecture:**
  - Short-lived access tokens (15–60 min) issued by Supabase Auth paired with refresh-token rotation and Redis/PostgreSQL-backed revocation lists for immediate global logout.
  - Web sessions stored in `HttpOnly`, `Secure`, `SameSite=Lax` cookies with CSRF double-submit or `Origin` verification; native mobile sessions stored in OS Keychain / Keystore.
  - Mandatory MFA for moderator and administrator accounts.

---

## 4. Production Deployment Checklist

- [ ] Provision managed PostgreSQL / Supabase project and set `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` via secrets manager.
- [ ] Run `server/src/database/migrations/001_initial_schema.sql` and `002_rls_and_safety_fixes.sql` and execute cross-user RLS isolation tests against the live database.
- [ ] Wire Express routes directly to PostgreSQL repositories using `withViewerTransaction()` (`app.viewer_id`) and remove reliance on in-memory `ServerStore`.
- [ ] Set `NODE_ENV=production`, `STORE_MODE=postgres`, `ALLOW_MOCK_AUTH_IN_DEV=false`, `STORAGE_MODE=r2`, `TRUST_PROXY=<exact hop count>`, and a >= 32-char CSPRNG `JWT_SECRET`.
- [ ] Configure `CORS_ALLOWED_ORIGINS` to exact production HTTPS origin(s) only.
- [ ] Replace `InMemoryRateLimitStore` and `revokedTokenJtis` with Redis-backed shared stores.
- [ ] Provision private Cloudflare R2 buckets and background workers (Sharp EXIF stripping, FFmpeg HLS transcoding, malware/CSAM scanning) before setting `exifStripped: true` or `scanStatus: 'clean'`.
- [ ] Integrate legal-approved 18+ age-assurance provider before transitioning users from `pending` to `verified_18_plus`.
- [ ] Enable HTTPS/HSTS, strict CSP headers, and structured log ingestion at the edge.
- [ ] Rotate the previously shared GitHub classic PAT immediately and store repository tokens only in OS credential managers / CI secrets.

---

## 5. Remaining Risk Register

| ID | Risk | Severity | Owner / Mitigation |
| --- | --- | --- | --- |
| RISK-01 | `npm audit`: `zod < 4.6.6` (`GHSA-mrhx-c7xc-m3w5`) | High | Deferred breaking major bump to `zod@4.x`; plan dedicated upgrade PR with full schema & contract regression run |
| RISK-02 | `npm audit`: `tinypool <= 2.1.1` (Critical, dev-only under `vitest 3.x`) & `@vitest/mocker <= 4.1.11` (Moderate, dev-only) | High (CI/dev) | Deferred breaking major bump to `vitest@4.x`; not bundled in production runtime |
| RISK-03 | Process-local `revokedTokenJtis` and `InMemoryRateLimitStore` do not share state across restarts/replicas | Medium | Implement `RateLimitStore` and revocation store backed by Redis prior to multi-instance deployment |
| RISK-04 | Postgres migrations (`001`, `002`) and RLS policies unexecuted against live Postgres engine | High | Requires provisioning `DATABASE_URL` / Supabase instance |
| RISK-05 | Media upload pipeline defaults to safe `processing`/`pending`, but no worker exists yet to strip EXIF or scan uploads | High | Requires Cloudflare R2 + worker infrastructure (Sharp/FFmpeg/scanner) |
| RISK-06 | Age verification remains `pending` after DOB validation because no external verification provider is wired | High | Legal & founder approval required before choosing DigiLocker/third-party provider |
| RISK-07 | Uncommitted secret hygiene: GitHub classic PAT previously pasted in chat | High | User must revoke/rotate PAT in GitHub settings; never committed in repository |
