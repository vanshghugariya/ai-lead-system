# AI-Powered Lead Management & Sales Automation System

A full-stack lead management system with AI-powered lead analysis, CRM integration, and workflow automation — built as a professional portfolio project.

![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white) ![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white) ![React](https://img.shields.io/badge/React_18-61DAFB?logo=react&logoColor=black) ![Tailwind](https://img.shields.io/badge/TailwindCSS-06B6D4?logo=tailwindcss&logoColor=white) ![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-D71F00?logo=sqlalchemy&logoColor=white)

## What This Project Does

1. **Lead Capture** — REST API + React form to submit leads with validation (duplicate emails rejected).
2. **AI Analysis** — Each lead is analyzed and categorized as **Hot / Warm / Cold** with a summary, requirements, and recommended action. The AI response is validated with **Pydantic schemas** so bad/malformed AI output never corrupts the database.
3. **Dashboard** — SaaS-style dashboard with stats cards, search, and filters (category, status).
4. **HubSpot CRM Sync** — Leads are pushed to HubSpot as contacts with duplicate prevention.
5. **n8n Automation** — Lead events are sent to an n8n webhook to trigger downstream workflows (email sequences, Slack alerts, etc.).
6. **Follow-up Management** — Tasks (call/email/meeting) per lead with priority and completion tracking. *No emails are ever sent to customers automatically without human approval.*

## Architecture

```
┌─────────────┐     /api proxy     ┌──────────────────┐
│  React 18   │ ─────────────────► │  FastAPI Backend │
│  Vite + JS  │ ◄───────────────── │  (port 8000)     │
│  Tailwind 4 │     JSON REST      └───────┬──────────┘
└─────────────┘                            │
                              ┌────────────┼──────────────┐
                              ▼            ▼              ▼
                        ┌──────────┐  ┌──────────┐  ┌───────────┐
                        │ Database │  │ HubSpot  │  │    n8n    │
                        │ Postgres │  │ CRM API  │  │  Webhook  │
                        │ (SQLite  │  │          │  │           │
                        │  in dev) │  └──────────┘  └───────────┘
                        └──────────┘
                              ▲
                        ┌─────┴─────┐
                        │ LLM (Gemini│
                        │ /OpenAI)   │
                        └───────────┘
```

**Backend layers:** `routes.py` (API endpoints) → `services.py` (AI logic) / `crm_services.py` (HubSpot) / `n8n_services.py` (webhooks) → `models.py` (SQLAlchemy ORM) → `database.py` (engine/session).

## Honest Integration Behavior (Mock Modes)

This project never fakes a successful integration:

| Integration | With credentials (.env) | Without credentials |
|---|---|---|
| LLM (Gemini/OpenAI) | Real AI analysis | **Keyword-rule fallback** clearly reported in API response |
| HubSpot | Real contact creation | **Mock mode** — fake IDs like `mock_hs_contact_1`, mode shown as `mock` |
| n8n | Real webhook POST | **Status `skipped`** with reason "N8N_WEBHOOK_URL not configured" |

## Tech Stack

- **Backend:** Python, FastAPI, Pydantic v2 (request/response validation), SQLAlchemy ORM, Uvicorn
- **Database:** PostgreSQL (production) / SQLite (development fallback)
- **Frontend:** React 18, Vite 6, Tailwind CSS v4, React Router, Axios, Recharts
- **Integrations:** Gemini/OpenAI (LLM), HubSpot CRM REST API, n8n webhooks

## Getting Started

### Prerequisites
- Python 3.10+
- Node.js 18+

### 1. Backend

```bash
cd backend
pip install -r requirements.txt
copy .env.example .env        # Windows  (Linux/macOS: cp .env.example .env)
# Edit .env if you have API keys — everything works without them (mock modes)
uvicorn app:app --port 8000
```

API docs open at http://localhost:8000/docs (Swagger UI).

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000 — Vite proxies `/api/*` to the backend.

## API Overview

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/leads` | Create a lead (validated, duplicate email → 409) |
| GET | `/api/leads` | List leads (search, category & status filters) |
| GET | `/api/leads/{id}` | Lead detail with analysis, follow-ups, activity |
| PUT | `/api/leads/{id}` | Update lead |
| DELETE | `/api/leads/{id}` | Delete lead |
| POST | `/api/leads/{id}/analyze` | Run AI analysis (Hot/Warm/Cold) |
| POST | `/api/leads/{id}/sync-hubspot` | Push lead to HubSpot CRM |
| POST | `/api/leads/{id}/notify-n8n` | Trigger n8n workflow |
| POST | `/api/leads/{id}/follow-ups` | Create follow-up task |
| GET | `/api/dashboard/stats` | Dashboard statistics |

## Known Limitations

- LLM integration currently uses a keyword-rule fallback when no API key is configured (the real Gemini/OpenAI call path is structured but needs a key to activate).
- No authentication yet (single-user internal tool design; JWT scaffolding exists in `.env.example`).
- n8n workflow JSON templates are provided in `/n8n` but require a running n8n instance to import and activate.
- SQLite in development — no row-level locking; use PostgreSQL in production.

## Author

**Vansh Ghugariya** — built as a portfolio project for AI/SDE campus placements.
