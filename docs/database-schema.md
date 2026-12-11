# Database Schema

> Status: Structure established. Schemas will be added incrementally per phase.

## Multi-Tenancy Strategy

- Shared database with `tenantId` (`ObjectId` referencing `Tenant`) on all tenant-owned collections.
- `super_admin` users have `tenantId: null`.
- Compound unique indexes (such as `{ email: 1, tenantId: 1 }`) scope uniqueness per tenant.

## Planned Collections

- `tenants` — Organization accounts, slugs, domains, active status, settings
- `users` — Staff & customer identities, roles, availability status, tenant association
- `teams` — Support groups within a tenant
- `customers` — Customer metadata and contact records per tenant
- `tickets` — Email/support tickets and SLA states
- `email_mailboxes` — Per-tenant inbound/outbound email channel configs
- `conversations` — Live chat and omnichannel threads
- `messages` — Customer/agent messages linked to conversations or tickets
- `internal_messages` — Staff-only internal chat messages
- `attachments` — Private file metadata (never served via public static folders)
- `screen_sessions` — Consent-based screen-sharing audit & session state
- `notifications` — User notifications
- `audit_logs` — Security and administrative action trails
- `settings` — Tenant-level routing, SLA, and channel settings
