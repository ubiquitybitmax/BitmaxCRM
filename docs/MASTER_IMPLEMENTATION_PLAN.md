# Customer Support CRM & Omnichannel Communication Platform
## Master implementation plan — beginner-friendly, blueprint-led

This document turns the supplied 21-page Project Blueprint into an ordered development plan. The PDF remains the source of truth for product scope, workflows, data model, API design, security and acceptance criteria.

## Important technology decision to confirm
The current ZIP contains a **React + TypeScript + Vite** frontend. The latest project brief supplied with the PDF lists **Next.js + TypeScript**. These are different frontend frameworks. To avoid destroying existing work, this cleanup preserves the current React app and does not migrate it. Before frontend work continues, the project owner must confirm whether to (A) keep React + Vite, or (B) migrate to Next.js. Backend planning is not blocked by this decision.

## Delivery principles
- Build a modular monolith first; do not split into microservices prematurely (Blueprint pp. 4, 11).
- Use the backend as the authority for authentication, authorization, tenant isolation, business rules and real-time room membership.
- Every tenant-owned record carries `tenantId`; derive tenant context from the authenticated session, never trust a browser-supplied tenant ID (p. 13).
- Persist messages before broadcasting them. Use idempotency and atomic updates for race-sensitive work (pp. 9–10, 14).
- The 60-second routing deadline is enforced by server/worker time, never by a browser timer (pp. 10, 21).
- Screen sharing is view-only initially, requires explicit customer consent and browser permission, and is not recorded by default (pp. 8, 15).
- Complete and test one section before starting the next.

## Section 0 — Project discovery and safe setup
**Goal:** establish a reliable baseline before adding features.

Tasks:
1. Confirm frontend framework (React/Vite or Next.js).
2. Confirm repository root, package manager and runtime versions.
3. Keep source code and lockfiles; exclude `node_modules`, compiled `dist`, local `.env` and machine-specific caches from versioned archives.
4. Create `.env.example` files only; rotate any credentials that were previously shared.
5. Initialize/verify Git; create a baseline commit before structural changes.
6. Document exact local startup commands.

Exit criteria: clean install works from lockfiles; secrets are not tracked; frontend and API startup are documented.

## Section 1 — Foundation and architecture
**Blueprint:** Phase 1, pp. 11–12, 18–20.

Build:
- Monorepo/workspace structure and shared TypeScript conventions.
- Express application factory and HTTP server entry point.
- `/api/v1` route prefix, request IDs, consistent response/error format.
- Environment schema validation with Zod.
- Structured logging and graceful shutdown.
- MongoDB connection, Redis connection and health/readiness checks.
- Socket.IO server attachment and authenticated connection boundary.
- Worker process skeleton; Docker Compose for local MongoDB and Redis.

Learn: Node.js process, Express app vs server, HTTP request/response, environment variables, middleware, database connection, logs.

Exit criteria: API starts, health and readiness endpoints work, dependencies report accurate status, lint/typecheck/tests/build pass.

## Section 2 — Identity, tenancy and access control
**Blueprint:** pp. 6–7, 13, 15, 19–20.

Build:
- Tenant and user models and membership model/strategy.
- Roles: `super_admin`, `tenant_admin`, `supervisor`, `agent`, `customer` (the PDF also describes a read-only auditor role; confirm whether this is required in the first release).
- Login, logout, refresh, session revocation and password handling.
- Tenant creation and tenant context resolution.
- RBAC policies enforced on every API and Socket.IO event.
- Tenant-scoped repository methods and cross-tenant denial tests.
- Audit events for privileged actions.

Exit criteria: users can authenticate; permissions are enforced server-side; Tenant A cannot access Tenant B records through API, sockets, search or file endpoints.

## Section 3 — Tenant, teams and staff provisioning
**Blueprint:** pp. 6–7, 17, 20.

Build:
- Platform super-admin tenant creation/suspension.
- Tenant profile, branding, timezone and business hours.
- Invite/deactivate users; assign roles.
- Teams, routing groups, skills and agent capacity settings.
- Tenant switching only for explicitly authorized memberships.

Exit criteria: tenant admin can manage team and staff; unauthorized roles cannot administer tenant settings.

## Section 4 — Customers and CRM records
**Blueprint:** pp. 7, 9, 13, 17.

Build:
- Tenant-scoped customer records and contact details.
- Customer search/list/detail.
- Related ticket and conversation timeline.
- Duplicate handling/merge with audited supervisor/admin action.
- Consent and communication preferences.

Exit criteria: customers are isolated by tenant; profile timeline shows only authorized records.

## Section 5 — Ticket core and attachments foundation
**Blueprint:** pp. 7, 9, 13–14, 17.

Build:
- Ticket model and lifecycle: New, Open, Pending, On Hold, Resolved, Closed.
- Priority, tags, team, assignee, mailbox/customer relationships.
- Public replies versus internal notes as distinct message types and permissions.
- Search, filters, pagination and assignment history.
- Private attachment metadata/storage interface; allowlist, size/MIME/signature validation, malware scan status and signed download authorization.

Exit criteria: ticket CRUD and state transitions are tested; internal notes never appear in customer-visible output; attachment access is authorized.

## Section 6 — Email ticketing
**Blueprint:** pp. 7, 9, 11, 14, 18–20.

Build:
- Mailbox setup using provider OAuth or securely stored credentials.
- Inbound email parsing and sanitization.
- Thread matching and ticket create/append.
- Idempotency using provider message ID / Message-ID.
- Outbound replies, delivery status, errors and retry handling.
- Background sync/ingestion worker and audit trail.

Exit criteria: inbound email creates exactly one ticket/message despite retries; replies record delivery state.

## Section 7 — Live customer chat and unified conversations
**Blueprint:** pp. 8–9, 11, 14, 17, 19–20.

Build:
- Embeddable customer widget, tenant branding, allowed domains and pre-chat fields.
- Visitor session and conversation creation.
- Durable chat messages and reconnect tokens/acknowledgements.
- Socket.IO authenticated rooms and message events.
- Typing and delivery/read indicators where supported.
- Offline form/queue messaging.

Exit criteria: customer and agent can exchange persisted real-time messages; reconnect does not lose messages; tenant boundaries hold.

## Section 8 — Agent presence and 60-second routing
**Blueprint:** pp. 8, 10, 11, 13–14, 16, 19–21.

Build:
- Agent states: Available, Busy, Away, Offline.
- Eligibility: tenant/team, connected recently, capacity, skills, shift/business hours and no duplicate pending offer.
- Round-robin selection initially.
- Redis lock/coordination and BullMQ delayed expiry job.
- Durable MongoDB routing offer with `offeredAt`, `expiresAt`, status and attempt number.
- 60-second server-enforced deadline; atomic/idempotent acceptance.
- Expire, skip agent, offer next eligible agent, exhaustion escalation and disconnect policy.

Exit criteria: offer expires at server deadline; late acceptance is rejected; two agents cannot accept the same offer; all eligible agents exhausted leaves conversation queued and escalates.

## Section 9 — Internal agent collaboration
**Blueprint:** pp. 8–9, 11, 13–14, 17, 19–20.

Build:
- Direct and group rooms.
- Membership and tenant/record authorization.
- Persisted internal messages, typing, presence, delivered/read state and unread counts.
- Ticket/conversation-linked internal threads.
- Secure image/file attachments and notifications.
- Search and moderation/audit controls.

Exit criteria: internal content is never sent to customers; only authorized room members can access messages and linked records.

## Section 10 — Consent-based screen sharing
**Blueprint:** pp. 8, 11, 13–15, 19–20.

Build:
- Agent request and customer Accept/Decline interface.
- Browser native screen-capture permission only after explicit acceptance.
- Authenticated Socket.IO signaling for WebRTC offer/answer/ICE.
- STUN/TURN configuration and connectivity handling.
- View-only stream, persistent sharing indicator, either-party stop.
- Audit request/consent/start/stop; no recording by default.

Exit criteria: sharing cannot start without customer consent and browser permission; customer can stop immediately; session events are audited.

## Section 11 — Reporting, audit, security and production readiness
**Blueprint:** pp. 5, 15–20.

Build:
- Queue, response, resolution, offer acceptance/expiry, agent workload and email metrics.
- Audit logs for privileged actions and screen-share lifecycle.
- Automated unit, integration, API, Socket.IO, E2E, load and security tests.
- Rate limits, secure cookies, CSRF/XSS/SSRF/injection protections, file scanning and secret management.
- Backups/restore drills, observability, deployment and runbooks.

Exit criteria: acceptance criteria AC-01 through AC-12 in PDF p. 19 pass; staging smoke tests and operational readiness checks pass.

## Section 12 — Pilot and launch
**Blueprint:** p. 20.

Run a controlled pilot tenant, collect feedback, monitor failures and queue patterns, improve routing policy, and then phase the production rollout.

## How to work through each section
For every task: (1) learn the concept, (2) inspect current code, (3) write a small implementation plan, (4) implement one bounded change, (5) run typecheck/lint/tests, (6) manually verify, (7) update docs and Git commit. Do not ask an AI coding agent to build the whole platform in one prompt.
