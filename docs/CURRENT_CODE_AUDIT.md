# Current code audit — CRM_Bitmax ZIP

This is a source-tree inventory, not a claim that every existing component has passed runtime verification.

## What exists in the archive

### Frontend
- `frontend/` is a React 19 + TypeScript + Vite application.
- React Router, Axios, Socket.IO client, Tailwind CSS/Vite integration and Vitest dependencies are present.
- Existing files include login, customer registration, auth context, auth service, protected routes, role dashboard, role route utility and an auth test.
- Many feature/page/component folders contain only `.gitkeep` placeholders.

### Backend
- `backend/` is an Express 5 application using Mongoose, ioredis, Socket.IO, Zod, JWT, bcryptjs, Helmet, CORS, cookie-parser, rate limiting, and a MongoDB-backed SMTP email notification queue/worker.
- Existing source includes server/app entry points, environment/database/Redis/mail/socket/CORS config, auth routes/controller/service/validation, refresh-token model, tenant and user models, auth/role/tenant/error/rate-limit middleware, seed scripts and an auth integration test.
- Many business modules (tickets, customers, email, live chat, routing, internal chat, attachments, screen sharing, reports, notifications, audit, teams, settings) are placeholders.

### Documentation
- Existing docs cover architecture, database schema, API outline, socket events and an initial development roadmap.

## Important gaps / checks before feature work
1. Current frontend is React + Vite, while the latest supplied assignment text says Next.js. Confirm framework before any frontend migration.
2. Existing root uses npm convenience scripts; the blueprint specifies pnpm workspaces and Turborepo. Decide whether to migrate package management after establishing a clean baseline.
3. Existing API base paths are not yet aligned with blueprint `/api/v1`. Plan a versioned route migration with compatibility tests.
4. Do not assume Redis, Socket.IO, mail or MongoDB are fully operational just because configuration files exist; verify connections and lifecycle.
5. Tenant middleware is not enough by itself. All tenant-owned reads/writes need tenant-scoped repository enforcement and cross-tenant tests.
6. Confirm the role list: PDF p. 6 includes a read-only auditor role, while existing code/docs list five roles. Decide whether auditor is required in v1.
7. ZIP originally contained `backend/.env`, `node_modules`, compiled `dist` output and a TypeScript build cache. These are removed from this cleaned archive. The `.env` contents were not copied. Rotate any credentials that may have been exposed in the original archive.
8. Existing tests and builds must be run locally after reinstalling dependencies; archive inspection alone cannot establish runtime success.

## Safe handling
- Keep `.env` local and untracked.
- Share `.env.example` with placeholder values only.
- Do not commit `node_modules/`, generated `dist/`, or local caches.
- Create a Git baseline commit before refactoring.
