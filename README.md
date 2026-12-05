# Ishsys Technologies — Sales CRM

Production-ready full-stack Sales CRM built for **Ishsys Technologies** using React (Vite), Node.js, Express, and MongoDB.

## Core Modules

- **Authentication & RBAC**: JWT authentication with `admin` and `executive` roles, bcrypt password hashing, rate limiting, Helmet security headers, and audit logging.
- **Dashboard**: Real-time KPIs (Total Leads, New Today, Contacted, Interested, Meetings Scheduled/Completed, Deals Won/Lost, Total Revenue, Conversion Rate) and Recharts visualizations.
- **Lead Management**: Manual creation, CSV import, normalized-phone duplicate detection, search & filters, bulk assignment, internal notes, and lead history.
- **Sales Pipeline**: 10-stage drag-and-drop Kanban (`New Lead` → `Won` / `Lost`).
- **WhatsApp Inbox**: WhatsApp Cloud API integration, inbound/outbound messages, approved templates, delivery/read status tracking, executive assignment, and Click-to-WhatsApp ad referral capture.
- **Meta Ads Manager**: Connect Meta Business, Facebook Page, and Ad Account; sync campaigns, ad sets, ads, and insights; capture Instant Form (`leadgen`) leads via webhooks.
- **Sales & Revenue**: Track software packages sold, deal amounts, advance/remaining payments, payment statuses, and executive commissions.
- **Meta Conversions API (CAPI)**: Consent-aware, deduplicated server-side events (`QualifiedLead`, `DemoCompleted`, verified `Purchase`).

## Setup Instructions

### 1. Prerequisites
- Node.js 20+
- MongoDB running locally (`mongodb://127.0.0.1:27017/ishsys_crm`) or MongoDB Atlas URI.

### 2. Environment Configuration
Copy `backend/.env.example` to `backend/.env` and configure:
- `MONGODB_URI`
- `JWT_SECRET` (use a strong random secret in production)
- `CLIENT_URL` (e.g., `http://localhost:5173` or your production domain)
- Optional Meta/WhatsApp env vars (can also be configured in **Settings** inside the CRM as Admin).

### 3. Install & Run
```bash
# Backend
cd backend
npm install
npm run dev

# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` and sign in with your administrator credentials. (Public admin registration is disabled; only sales executives can be created from **Sales Team**.)

### 4. Meta & WhatsApp Webhook Setup
Point your Meta App Webhook (for both **WhatsApp** and **Page `leadgen`**) to:
- Callback URL: `https://<your-domain>/api/webhooks/meta`
- Verify Token: matching `META_VERIFY_TOKEN` (or configured in **Settings → WhatsApp Cloud API**).

### 5. Verification
```bash
# Build frontend
npm run build:frontend

# Run backend E2E integration tests
node backend/tests/e2e-verify.mjs
```
