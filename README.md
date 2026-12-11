# Customer Support CRM & Omnichannel Communication Platform

This repository contains the current starter implementation and a blueprint-led implementation plan. Read `docs/MASTER_IMPLEMENTATION_PLAN.md` before making changes.

## Current code
- `frontend/`: React + TypeScript + Vite application (framework decision pending because the latest assignment text specifies Next.js).
- `backend/`: Node.js + Express + TypeScript API foundation.
- `docs/`: architecture, data model, API outline, socket events, roadmap, code audit and beginner learning guide.

## Read these documents first
1. `docs/CURRENT_CODE_AUDIT.md` — what exists and what remains unverified.
2. `docs/MASTER_IMPLEMENTATION_PLAN.md` — the complete ordered development sections derived from the supplied PDF.
3. `docs/BEGINNER_LEARNING_GUIDE.md` — concepts to learn as you build.
4. `docs/development-roadmap.md` — original short roadmap.

## Safe local setup
1. Install a supported Node.js LTS release.
2. Copy `backend/.env.example` to `backend/.env` and fill in local values. Never commit `.env`.
3. Copy `frontend/.env.example` to `frontend/.env` if required by its settings.
4. Install frontend and backend dependencies from their respective folders using the package manager and lockfiles present in each folder.
5. Start MongoDB and Redis if the current environment configuration requires them.
6. Start the backend and frontend in separate terminals using their package scripts.

Exact runtime verification should be performed on the development machine after dependency installation. The archive intentionally excludes dependency folders, generated build output, local secrets and machine-specific caches.

## Security note
Do not share or commit `.env` files. The earlier project archive included a local backend `.env`; rotate any real credentials that may have been exposed.
