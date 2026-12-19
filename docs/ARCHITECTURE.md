# Project X — Frontend Architecture & Integration Notes

## 1. Module Boundaries (`src/`)

- `src/contracts/`: Shared Zod validation and domain schemas matching the Blueprint Express modular monolith (`identity`, `profiles`, `graph`, `content`, `media`, `feed`, `interactions`, `notifications`, `safety`, `recommendations`, `compliance`, `analytics`).
- `src/services/api/client.ts`: Centralized HTTP client with `AbortSignal` request cancellation, session expiration handler (`401`), rate-limit handling (`429`), and `Idempotency-Key` support.
- `src/services/mock/`: Stateful, explicitly labeled development mock backend (`isMockBackend = true` when `VITE_API_BASE_URL` is unset). Enforces `canViewPost(viewer, post)` across feed, search, profile, and Motion queries.
- `src/styles/tokens.css`: Semantic design tokens supporting Light, Dark, System, and Reduced Motion preferences (`WCAG 2.2 AA` contrast targets).
- `src/features/*`: Lazy-loaded route modules for `auth`, `onboarding`, `home`, `explore`, `create`, `motion`, `profile`, `notifications`, `settings`, `safety`, and `insights`.

## 2. India-First & Performance Engineering

- Route-level code splitting via `React.lazy` + `Suspense`, and dynamic import of `hls.js` only when a Motion clip serves an `.m3u8` stream on non-Safari browsers.
- `Data Saver` mode defaults from `navigator.connection.saveData` / `2g` detection, disabling Motion autoplay and lowering HLS buffer targets.
- Local drafts (`zustand` persisted) + chunked signed upload recovery UI in `CreatePage`.
- Multi-language scaffolding in `src/lib/i18n.ts` covering English (`en`), Hindi (`hi`), and Gujarati (`gu`).

## 3. Mobile Benchmark Plan (Capacitor vs. Expo)

Before selecting the production mobile wrapper:
1. Measure cold start (`< 2 s` target), scroll frame rate (`60 FPS` target), and Motion time-to-first-frame on a mid-range Android reference device (e.g., Snapdragon 695 / 6 GB RAM) over throttled 4G.
2. Evaluate Capacitor wrapping the Vite bundle against an Expo/React Native shell reusing `src/contracts/`, `src/lib/`, and design tokens.

## 4. Phase 6 Monetization Lock

Real-money creator payouts, balances, and withdrawal controls remain strictly disabled (`phase_6_locked`) pending legal, tax, fraud, and payment provider approvals.
