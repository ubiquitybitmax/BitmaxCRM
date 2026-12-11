# Socket.IO Events

> Status: Structure established. Real-time events will be implemented after core REST and auth modules.

## Tenant & Role Room Strategy

- Every authenticated socket joins a tenant-scoped room (`tenant:<tenantId>`) and user room (`user:<userId>`).
- Cross-tenant room subscriptions are strictly rejected during Socket.IO handshake authentication.

## Planned Event Namespaces / Modules

- `presence.socket.ts` — Agent/supervisor status (`available`, `busy`, `offline`)
- `chat.socket.ts` — Live chat real-time messaging and typing indicators
- `internal-chat.socket.ts` — Staff-only internal messaging
- `routing.socket.ts` — Live chat routing offers and 60-second server-enforced expiry notifications
- `notification.socket.ts` — Real-time user alerts
- `screen-sharing.socket.ts` — Customer consent requests and WebRTC signaling (`offer`, `answer`, `ice-candidate`, `end`)
