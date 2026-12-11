# API Documentation

> Status: Structure established. Endpoints will be documented as each module is implemented.

## Base URL

- Development: `http://localhost:5000/api`
- Health Check: `GET /api/health`

## Planned Endpoint Groups

- `/api/auth` — Common login, customer registration, current user (`me`), logout
- `/api/tenants` — Platform tenant provisioning and configuration (`super_admin`)
- `/api/users` — Tenant staff provisioning and management
- `/api/teams` — Support teams and membership
- `/api/customers` — Tenant customer directory
- `/api/tickets` — Email & support ticket lifecycle
- `/api/conversations` & `/api/messages` — Unified conversation history
- `/api/live-chat` — Live chat sessions & embeddable widget bootstrap
- `/api/routing` — Queue rules & agent offer acceptance/rejection
- `/api/internal-chat` — Agent-to-agent / supervisor internal messaging
- `/api/attachments` — Authenticated private file upload/download
- `/api/screen-sharing` — Consent-based view-only screen-sharing sessions
- `/api/reports` — Tenant & supervisor analytics
- `/api/settings` — Tenant configuration

## Platform Super Admin

All `/api/super-admin` endpoints require an authenticated `super_admin` role.

- `POST /companies` — Create an independent tenant with a name, optional identifier/domain, and active/suspended initial status. An omitted identifier is generated uniquely from the company name. All tenant features default to enabled for compatibility with existing tenants.
- `GET /companies` — List companies and role/ticket counts.
- `GET /companies/:id` — Read company metadata, tenant ID, feature permissions, and counts. Recent ticket data is returned only when a valid `supportAccessId` is supplied.
- `PATCH /companies/:id` — Update the company name, identifier, or domain.
- `PATCH /companies/:id/status` — Activate or suspend a tenant; a reason is required and the action is recorded.
- `POST /companies/:id/admins` — Create the company's first or additional `tenant_admin`. The server assigns the tenant and role; the required temporary password is bcrypt-hashed.
- `GET /companies/:id/users` — List users belonging only to the selected company; access is audit-logged.
- `PATCH /companies/:id/users/:userId/status` — Activate/deactivate a company user, with an audited reason; cannot deactivate the company's last active admin.
- `GET /companies/:id/features` — Read tenant feature permissions.
- `PATCH /companies/:id/features` — Update one or more feature permissions; changes are audit-logged and enforced on implemented REST and Socket.IO features.
- Feature keys `agentAssignment` and `supervisorCreation` control agent creation and supervisor creation by the selected tenant's admin, respectively. Each permission is stored on that tenant and disabled permissions are rejected by the backend with `403`.
- `POST /companies/:id/support-access` — Start a time-limited, read-only support session; a reason is required.
- `GET /companies/:id?supportAccessId=:id` — Include recent ticket details during the active support session.
- `PATCH /support-access/:id/end` — End the current administrator's support session.
- `PATCH /settings` — Set the maximum support-session duration (5–60 minutes).
- `GET /settings` — Read platform configuration and API, database, and email configuration health.

## SMTP Email Setup

Set `EMAIL_PROVIDER=smtp`, `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and `SMTP_PASS` in `backend/.env` or the Render service environment. The backend queues deduplicated ticket notifications in MongoDB and sends them asynchronously via authenticated SMTP. Port 465 uses SSL/TLS; port 587 requires STARTTLS. Missing or invalid configuration pauses delivery, logs a safe warning, and leaves queued notifications intact without blocking ticket/chat operations. SMTP acceptance does not prove delivery to the recipient's inbox.
- `GET /activity-logs` — Includes tenant lifecycle, platform setting, and support access audit events.

Feature enforcement currently covers ticket management, customer ticket conversations, screen sharing, internal notes, email notification listing/dispatch, and implemented analytics endpoints. This project currently has no dedicated file upload/download, customer live-chat widget, or agent-to-agent chat APIs; their permissions are stored and default enabled, but there are no corresponding endpoints/events to enforce yet.
