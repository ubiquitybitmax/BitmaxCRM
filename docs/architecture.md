# System Architecture

## Overview

The Multi-Tenant Customer Support and Communication Platform is structured as a **modular monolith** with strict tenant isolation across REST APIs, Socket.IO real-time channels, background jobs, and private file storage.

## Core Components

- **Frontend (`frontend/`)**: React + TypeScript + Vite SPA with React Router, role-based layouts, Axios API client, and Socket.IO Client.
- **Backend (`backend/`)**: Node.js + Express.js + TypeScript REST API and Socket.IO server.
- **MongoDB + Mongoose**: Persistent multi-tenant storage (tenants, users, teams, customers, tickets, conversations, messages, attachments, audit logs, settings).
- **Redis**: Ephemeral real-time state (agent presence, routing queues, 60-second offer expiry timers, Socket.IO pub/sub adapter).
- **WebRTC**: Peer-to-peer consent-based, view-only customer screen sharing signaled over Socket.IO.

## Roles

1. `super_admin` — Platform Super Admin (`tenantId: null`)
2. `tenant_admin` — Tenant Owner / Admin
3. `supervisor` — Supervisor / Team Lead
4. `agent` — Support Agent
5. `customer` — Customer / Website Visitor
