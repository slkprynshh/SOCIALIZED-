# AGENTS.md — STYLIQ Engineering Guidelines

## Repository Overview
- **Frontend:** React 19 + TypeScript (`strict: true`) + Vite 6 + Tailwind CSS v4 + React Router 7 + TanStack Query v5 + Zustand v5 + Zod.
- **Backend:** Express 5 + TypeScript modular monolith in `server/` (`server/src/app.ts`, `server/src/store.ts`, `server/src/middleware.ts`) + PostgreSQL/Supabase schema & RLS in `server/db/schema.sql`.
- **Tests:** Vitest + React Testing Library + Supertest (`npm run test`) and Playwright Chromium E2E with live `axe-core` WCAG 2.2 AA contrast audits (`npm run test:e2e`).

## Non-Negotiable Rules
1. Never bypass `can_view` visibility enforcement across feeds, search, profiles, or media.
2. Never add automatic beauty filters, skin-tone changes, or face/body modifications.
3. Keep Phase 6 real-money creator payouts strictly locked (`403 PHASE_6_LOCKED`).
4. Never silently present mock data as live backend data (`isMockBackend` banner stays visible when `VITE_API_BASE_URL` is unset).
5. Always verify `npm run lint`, `npm run test`, `npm run build`, and `npm run test:e2e` after UI/token changes.
