# Deployment Guide — Smart Clinic Scheduling System

## Overview

This document describes how to deploy the full Smart Clinic Scheduling System as a working demo. The system consists of three services:

- **Frontend** — React SPA served via Nginx (port 5173)
- **Backend** — Node.js/Express API (port 3001)
- **Database** — PostgreSQL 16 (port 5432)

All three services are containerized with Docker and orchestrated via Docker Compose.

## Architecture (Deployed)

```
┌─────────────────────────────────────────────────────┐
│                    Docker Compose                     │
│                                                      │
│  ┌──────────────┐   ┌───────────────┐   ┌────────┐ │
│  │   Frontend   │──▶│    Backend    │──▶│   DB   │  │
│  │  (Nginx:80)  │   │ (Express:3001)│   │(PG:5432│  │
│  │  port: 5173  │   │  port: 3001   │   │        │  │
│  └──────────────┘   └───────────────┘   └────────┘ │
│         │                                            │
│         │ /api/* → proxy to backend:3001             │
│         │ /*     → serve React SPA                   │
└─────────────────────────────────────────────────────┘
         │
    Browser (localhost:5173)
```

## Quick Start (Docker Compose)

```bash
# Clone the repository
git clone https://github.com/bebakouma/smart-clinic-scheduling-system.git
cd smart-clinic-scheduling-system

# Start all services
docker-compose up --build

# In a separate terminal, run database migrations
docker-compose exec backend npx prisma migrate deploy

# Seed sample data
docker-compose exec backend node ../scripts/seed.js
```

Then open **http://localhost:5173** in your browser.

## Local Development Setup (Without Docker)

### Prerequisites
- Node.js 18+
- PostgreSQL 16 (or Docker for the DB only)

### Step 1: Start the Database

```bash
docker-compose up db
```

### Step 2: Backend Setup

```bash
cd backend
npm install
npx prisma migrate dev
npx prisma generate
npm run prisma:seed
npm run dev
```

Backend runs on **http://localhost:3001**.

### Step 3: Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on **http://localhost:5173** with API proxy to backend.

## Environment Variables

### Backend (`backend/.env`)

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/smart_clinic` | PostgreSQL connection string |
| `PORT` | `3001` | Express server port |
| `JWT_SECRET` | `dev-secret-change-in-production` | Secret key for JWT signing |

### Frontend

No environment variables required — the Vite proxy handles API routing in development, and Nginx handles it in production.

## Docker Files

| File | Purpose |
|------|---------|
| `docker-compose.yml` | Orchestrates all three services |
| `backend/Dockerfile` | Builds the backend container (Node.js + Prisma) |
| `frontend/Dockerfile` | Multi-stage build: Vite → Nginx |
| `frontend/nginx.conf` | Nginx config proxying `/api/*` to backend |

## Demo Walkthrough

Once running, the system provides:

1. **Dashboard** (/) — Summary cards showing today's appointments, upcoming count, cancelled, no-shows, and active waitlist
2. **Patients** (/patients) — Create, edit, and list patients
3. **Appointments** (/appointments) — Schedule, reschedule, cancel, and change appointment status
4. **Waitlist** (/waitlist) — Add patients to waitlist, view entries
5. **Intake Forms** (/intake) — Submit and view patient intake forms
6. **Reminder Logs** (/reminders) — View generated reminder entries

## Production Deployment (Task 28)

This section covers the host choice, the production settings, and the database connection string. Tasks 29 to 31 carry out the deployment itself.

### Chosen host

| Part | Service | Why |
|------|---------|-----|
| Backend API (Docker container) | Render web service, free plan | Builds `backend/Dockerfile`, gives HTTPS on an `onrender.com` address, reads settings from its dashboard |
| Database | Neon PostgreSQL, free plan | Managed PostgreSQL that does not expire. Render's own free PostgreSQL is deleted 30 days after creation (plus a 14-day grace period), which is shorter than the course |
| Frontend | Render static site, free plan (Task 30) | Free, HTTPS included |

Limits checked in December 2026 on render.com/docs/free and neon.com/pricing. Look again when you sign up, because plans change.

| Free-plan limit | Effect on this application |
|-----------------|----------------------------|
| Render web service sleeps after 15 minutes without traffic and takes about a minute to wake up | Open the site a few minutes before a demo. The reminder job (node-cron) only runs while the server is awake, so scheduled reminders can be missed. The waiting-room count is kept in memory and resets when the server sleeps |
| Render free services have no shell access | Run migrations and the seed script from your own computer against the Neon database |
| Neon compute suspends after 5 minutes idle | The first request after a quiet period is slower. `connect_timeout=15` in `DATABASE_URL` gives the database time to wake up |
| Neon free plan: 1 GB storage per project | More than enough for fictional demo data |

`render.yaml` in the repository root describes the backend service for Render (Task 29).

### Production environment variables

`.env.production.example` lists every variable with no values. Enter the real values in the Render dashboard (service, then Environment). Never put them in a file in the repository.

| Variable | Where it comes from | Secret? | Purpose |
|----------|--------------------|---------|---------|
| `NODE_ENV=production` | `render.yaml` | No | Turns on the production checks and the HTTPS requirement for devices |
| `DATABASE_URL` | You enter it in Render (`sync: false`) | Yes | Neon connection string, see below |
| `JWT_SECRET` | Render generates it (`generateValue: true`) | Yes | Signs login tokens |
| `ALLOWED_ORIGINS` | You enter it in Render after Task 30 | No | Frontend URL allowed to call the API |
| `TRUST_PROXY=1` | `render.yaml` | No | Lets the app see that the request arrived over HTTPS at Render's load balancer |
| `NOTIFICATION_PROVIDER=console` | `render.yaml` | No | Reminders are logged, not sent, until SendGrid and Twilio accounts exist |
| `SENDGRID_*`, `TWILIO_*` | You enter them in Render when the accounts exist | Yes | Real email and SMS delivery |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Your own terminal, only while running the seed | Yes | First admin account. Not set on the host |

### DATABASE_URL with `sslmode=require`

Use the Neon **direct** connection string (the host name without `-pooler`), because Prisma migrations need a direct connection and one string keeps the setup simple:

```
postgresql://USER:PASSWORD@HOST.REGION.aws.neon.tech/DBNAME?sslmode=require&connect_timeout=15
```

- `sslmode=require` makes the connection encrypted. Neon only accepts encrypted connections, and the setting makes sure the client insists on it too.
- Neon's copied string may also end with `&channel_binding=require`. Remove it. Only `sslmode=require` is needed here. If the first connection fails in Task 29, check this first.

### Secrets management

- No secret is stored in Git. `.gitignore` excludes `.env` and every `.env.*` file, except the two templates, which contain no values.
- Render generates `JWT_SECRET`. `DATABASE_URL` and the provider keys are typed into the dashboard and stay in Render's environment settings.
- To rotate a secret, change it in the dashboard and redeploy. Changing `JWT_SECRET` signs everyone out. Device tokens are stored separately in the database and are not affected.

### Follow-ups for later tasks

- **Task 29:** `backend/Dockerfile` installs with `--only=production`, but `prisma` is a dev dependency, so `npx prisma generate` in the image downloads an unpinned Prisma version. Move `prisma` to `dependencies` (or generate in a build stage) before the first deploy.
- **Task 31:** if `JWT_SECRET` is not set, `backend/src/middleware/auth.js` falls back to a public development value. `render.yaml` always generates one, but the server should refuse to start in production without a real secret.

### Steps for Task 29

Run each command on its own line in PowerShell.

1. Create a Neon project in region `aws-us-east-2` and copy the direct connection string, with `sslmode=require` and `connect_timeout=15` as above.
2. From `backend`, point the shell at the Neon database for this session and apply the migrations:
   ```
   $env:DATABASE_URL = "<your Neon connection string>"
   ```
   ```
   npx prisma migrate deploy
   ```
3. Create the first admin from the same terminal:
   ```
   $env:SEED_ADMIN_EMAIL = "<admin email>"
   ```
   ```
   $env:SEED_ADMIN_PASSWORD = "<a strong password>"
   ```
   ```
   npm run prisma:seed
   ```
4. In Render choose New, then Blueprint, select this repository, and enter `DATABASE_URL` when asked. Leave `ALLOWED_ORIGINS` for Task 30.
5. Open `https://<service>.onrender.com/api/health`. It should return `{"data":{"status":"ok"}}`.

## Production Considerations

| Area | Current (Demo) | Production |
|------|---------------|------------|
| Authentication | JWT with dev secret | JWT with a 256-bit secret generated by Render. RS256 is a later option |
| HTTPS | Not configured | Provided by the host (Render), with `TRUST_PROXY=1` |
| Database | Local PostgreSQL | Neon managed PostgreSQL with `sslmode=require` |
| Hosting | Docker Compose locally | Render web service from `render.yaml` |
| Secrets | `.env` file | Render dashboard environment settings, not in Git |
| Monitoring | Console logs | Structured logging + APM (Datadog, New Relic) |
| Backups | None | Automated daily DB snapshots |
