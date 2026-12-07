# Financial Health App

A weekly financial-health app built from scratch as a portfolio project. It shows spending vs earning for the week, recommends where spending could be reduced, and allocates salary by percentage across investing, travel, emergency fund, and discretionary buckets.

**This repo is public and portfolio-facing. Sample data only — never commit real financial data, real account details, or real credentials.**

## Monorepo layout (pnpm workspaces)

- `apps/mobile` — Expo SDK 58 / React Native (TypeScript). Router root: `apps/mobile/src/app/`
- `apps/api` — Node + Fastify (TypeScript), port 3001
- `packages/engines` — shared TypeScript engines (allocation + recommendations logic), used by both app and API
- Database: PostgreSQL 16 via Prisma 6.19

## Commands (run scripts from INSIDE each package)

`pnpm --filter` runs from the root mis-resolve the .bin PATH on this machine — always cd into the package first.

- Install (root): `pnpm install`
- API dev: `cd apps/api && pnpm dev`
- API tests: `cd apps/api && pnpm test` (Vitest)
- Engines tests: `cd packages/engines && pnpm test`
- DB: Postgres 16 runs via Homebrew (`brew services start postgresql@16`). Migrations: `cd apps/api && pnpm exec prisma migrate dev`; after schema changes also `pnpm exec prisma generate`
- Mobile: `cd apps/mobile && pnpm start` (dev build on a physical device — never Expo Go)

## Prisma notes (v6.19, new generator style)

- The client is generated to `apps/api/src/generated/prisma` — import `PrismaClient` from there, NOT from `@prisma/client` (that package is an empty stub).
- The client does not auto-load `.env`: `apps/api/src/db.ts` imports `dotenv/config` first. Keep it that way.
- pnpm 12 blocks dependency build scripts: run `pnpm approve-builds` when a new native dependency (esbuild, Prisma engines, argon2) needs its install script approved.

## Hard constraints

- **TypeScript end-to-end.** No untyped `any` without a comment saying why.
- **Expo Go cannot run the Entrust Mobile SDK.** Dev builds + prebuild/CNG + config plugins only, with a local Expo module wrapping the SDK. Never "fix" an SDK problem by moving to Expo Go.
- **Secrets live in `.env` (gitignored).** Never hardcode or commit them.
- **Sample data only.** Seed/test users must be obviously fictional.

## Auth design (non-negotiable)

1. At signup, the user sets a **password first** (argon2id hash server-side).
2. At **first login**, the user is prompted to create a **passkey**. The private key never leaves the device; the server stores only the public key + credential ID (SimpleWebAuthn).
3. **Recovery / new-device rebinding** is gated by Entrust ATO (Account Takeover) biometric identity verification. Recovery fails closed — no verification, no rebinding.

Build order: Step 5 password signup/login → Step 6 passkey enrollment → Step 7 Entrust ATO recovery. Do not build a later step's surface inside an earlier step.

## Working agreements for agents

- Work on a **branch**; Ram reviews the diff before merge. No merge on agent say-so.
- Small, single-purpose commits with plain-English messages.
- Every step has **done-when criteria** (see the GitHub issue). "Done" means the criteria pass — tests green plus the manual smoke check — not "code written."
- No new dependencies beyond the step's chosen libraries without flagging them first.
- If a requirement is ambiguous, stop and ask rather than inventing one.
