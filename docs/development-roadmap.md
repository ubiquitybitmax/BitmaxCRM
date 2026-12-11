# Development Roadmap

## Recommended Implementation Sequence

1. **Core Configuration & Shared Utilities** — Environment validation, database/Redis connections, error classes, logger, CORS.
2. **Authentication & RBAC Foundation** — User & Tenant models, common login, customer self-registration, JWT/cookie middleware, role & tenant isolation middleware, `seedSuperAdmin`.
3. **Tenant & Staff Provisioning** — Super Admin tenant creation + `tenant_admin` onboarding; Tenant Admin supervisor/agent invitation & team management.
4. **Customer & Ticket Core** — Customer records, tickets CRUD, assignment, status transitions, and private attachment storage.
5. **Email Ticketing Integration** — Outbound ticket notifications use the configured mailbox SMTP service and a MongoDB queue; inbound email sync/webhooks remain future work.
6. **Live Chat & Unified Conversations** — Customer widget/chat sessions, Socket.IO real-time messaging, unified conversation history.
7. **Redis Presence & Queue Routing** — Agent availability in Redis, queue distribution, 60-second server-enforced routing offers and expiry jobs.
8. **Internal Chat & Notifications** — Staff-only internal chat and real-time notification center.
9. **Consent-Based Screen Sharing (WebRTC)** — Customer consent workflow and view-only WebRTC signaling.
10. **Reports, Audit Logs & Hardening** — Supervisor/tenant analytics, audit trail, integration & security testing.
