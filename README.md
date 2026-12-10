# Web-Based Benefit Disbursement Monitoring and Claim Tracking System
**Office of the Senior Citizens Affairs (OSCA) — Barangay Sampaloc II, City of Dasmariñas, Cavite**

A full-stack web application built for **Software Engineering 2** to digitize senior citizen masterlist registration, automate **Republic Act No. 11982** (Expanded Centenarians Act) milestone and local LGU benefit cycle tagging, enforce **Republic Act No. 10173** (Data Privacy Act) birthdate encryption, prevent duplicate payouts, and dispatch **Semaphore API v4** SMS notifications with full audit trail logging.

---

## Tech Stack
* **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES6+), VS Code Live Server (`http://127.0.0.1:5500`)
* **Backend:** Node.js, Express.js REST API (`http://localhost:5000`)
* **Database:** Neon Serverless PostgreSQL (Cloud SSL)
* **Security & Auth:** JSON Web Tokens (JWT), `bcryptjs` Password Hashing, Role-Based Access Control (RBAC), AES-256-CBC Encryption
* **SMS Gateway:** Semaphore API v4 (`POST https://api.semaphore.co/api/v4/messages`) with PostgreSQL Audit Log Fallback

---

## Repository Folder Structure
```text
Web-Based-Benefit-Disbursement-Monitoring-and-Claim-Tracking-System/
├── database/
│   └── schema.sql                 # Normalized PostgreSQL DDL schema & enum types
├── docs/                          # Project documentation placeholders
├── eduardo_merge_demo/            # Phase 1 Git branch & PR collaboration verification files
├── eser_merge_demo/               # Phase 1 Git branch & PR collaboration verification files
├── patawaran_merge_demo/          # Phase 1 Git branch & PR collaboration verification files
├── project-disbursement/          # Initial sprint scaffolding directory
├── src/
│   ├── client/                    # Frontend UI modules (HTML, CSS, Vanilla JS)
│   │   ├── css/
│   │   │   ├── claims.css         # Claim verification & release log styling
│   │   │   ├── seniors.css        # Senior registration & masterlist table styling
│   │   │   └── style.css          # Shared layout, RBAC sidebar, KPI cards & @media print rules
│   │   ├── js/
│   │   │   ├── auth.js            # Staff login handler & JWT localStorage session setup
│   │   │   ├── benefits.js        # Payout cycle creation & cycle progress table logic
│   │   │   ├── claims.js          # OSCA ID verification & claim release workflow
│   │   │   ├── dashboard.js       # Dynamic ROLE_MENUS navigation, route guards & live KPIs
│   │   │   ├── reports.js         # Liquidation filters, CSV export, Print/PDF & SMS/Audit logs
│   │   │   ├── seniors.js         # Senior citizen registration, duplicate check & live search
│   │   │   └── users.js           # SYS_ADMIN staff account registration & status toggles
│   │   ├── benefits.html          # Benefit Programs & Disbursement Cycles page
│   │   ├── claims.html            # Payout-Day Claim Verification & Release page
│   │   ├── dashboard.html         # Role-based Dashboard Overview & disbursement progress bar
│   │   ├── login.html             # Staff Authentication Portal
│   │   ├── reports.html           # Reports & System Audit / SMS Notification Logs page
│   │   ├── seniors.html           # Senior Citizen Registry & Searchable Masterlist page
│   │   └── users.html             # Staff User Management page (SYS_ADMIN only)
│   └── server/                    # Node.js & Express REST API backend
│       ├── config/
│       │   └── db.js              # Neon PostgreSQL SSL connection pool
│       ├── middleware/
│       │   └── rbac.js            # authenticateToken (JWT) & authorizeRoles guards
│       ├── routes/
│       │   ├── auth.js            # POST /api/auth/login
│       │   ├── benefits.js        # GET/POST /api/benefits & GET /api/benefits/summary
│       │   ├── claims.js          # GET/POST/PATCH /api/claims (verify & release)
│       │   ├── seniors.js         # GET/POST /api/seniors (AES-256 birthdate handling)
│       │   ├── sms.js             # GET /api/sms/logs, /audit-logs & POST /api/sms/send
│       │   └── users.js           # GET/POST/PATCH /api/users (SYS_ADMIN staff management)
│       ├── utils/
│       │   ├── encryption.js      # AES-256-CBC encrypt/decrypt helpers for birthdates
│       │   └── smsService.js      # Semaphore API v4 client & database fallback logger
│       ├── index.js               # Express entry point, /api/health & route mounts
│       ├── package.json           # Backend dependencies & scripts
│       └── package-lock.json      # Locked dependency tree
├── testing/                       # QA test artifacts directory
├── tests/                         # Automated/manual test directory
├── .env.example                   # Environment variable template (tracked in Git)
├── .gitignore                     # Excludes node_modules and sensitive .env files
├── LICENSE                        # Repository license
└── README.md                      # System documentation & setup guide
```

---

## Local Setup & Startup Guide

### Prerequisites
* **Node.js** (v18 or higher) and **npm**
* **VS Code** with the **Live Server** extension (`ritwickdey.LiveServer`)
* A **Neon PostgreSQL** cloud database instance (and optional **Semaphore API v4** key for live SMS delivery)

### Step 1: Clone the Repository & Install Backend Dependencies
```bash
git clone [https://github.com/emil-yan/Web-Based-Benefit-Disbursement-Monitoring-and-Claim-Tracking-System.git](https://github.com/emil-yan/Web-Based-Benefit-Disbursement-Monitoring-and-Claim-Tracking-System.git)
cd Web-Based-Benefit-Disbursement-Monitoring-and-Claim-Tracking-System/src/server
npm install
```

### Step 2: Configure Environment Variables
1. Navigate back to the **repository root** (`Web-Based-Benefit-Disbursement-Monitoring-and-Claim-Tracking-System/`).
2. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
3. Fill in your environment values inside `.env`:
   ```env
   PORT=5000
   DATABASE_URL=postgresql://<user>:<password>@<neon-host>/neondb?sslmode=require
   JWT_SECRET=<your_jwt_secret>
   AES_SECRET_KEY=<your_32_character_encryption_key>
   SEMAPHORE_API_KEY=<your_semaphore_api_key>
   SEMAPHORE_SENDER_NAME=SEMAPHORE
   ```

### Step 3: Initialize the Neon PostgreSQL Schema (First-Time Setup)
1. Open your **Neon Console SQL Editor**.
2. Copy and run the contents of `database/schema.sql` to create the relational tables (`users`, `senior_citizens`, `benefits`, `claims`, `sms_and_audit_logs`, `authorized_representatives`, `alert_configs`, `announcements`) and custom enum types.

### Step 4: Start the Express API Server
From `src/server/`, launch the backend server on port `5000`:
```bash
cd src/server
node index.js
```
* Confirm the terminal outputs `Benefit Disbursement API server running on http://localhost:5000`.
* Verify database and service readiness by visiting `http://localhost:5000/api/health` (`HTTP 200 OK`).

### Step 5: Launch the Frontend via VS Code Live Server
1. Open the repository folder in **VS Code**.
2. Right-click `src/client/login.html` in the Explorer sidebar and select **Open with Live Server**.
3. Access the portal in your browser at `http://127.0.0.1:5500/src/client/login.html` and sign in using one of the seeded staff accounts below.

---

## Role-Based Access Control (RBAC) & Seeded Accounts

| Username | System Role | Permitted Modules & Operations |
| :--- | :--- | :--- |
| `admin_sampaloc2` | `SYS_ADMIN` | Full access: Senior Masterlist, Payout Cycles, Claim Verification/Release, Disbursement Reports, System Audit & SMS Logs, and Staff User Management |
| `assoc_officer1` | `ASSOC_OFFICER` | Register/search seniors, create Benefit Payout Cycles, view/export Disbursement Reports (Audit Logs & Staff Management restricted) |
| `brgy_officer1` | `BRGY_OFFICER` | Register/search seniors, view Benefit Schedules, verify OSCA IDs and release eligible claims (Cycle creation, Reports & User Management restricted) |

---

## Key REST API Endpoints

| Method | Endpoint | Access Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Verifies Express runtime, Neon PostgreSQL SSL connection, and Semaphore config |
| `POST` | `/api/auth/login` | Public | Authenticates staff credentials (`bcryptjs`) and issues signed 8-hour JWT |
| `GET` / `POST` | `/api/seniors` | All Staff | Lists/searches seniors and registers new profiles with AES-256-CBC birthdates |
| `GET` / `POST` | `/api/benefits` | All (`GET`), Admin/Assoc (`POST`) | Lists payout cycles or creates a cycle and auto-generates eligible senior claims |
| `GET` | `/api/benefits/summary` | All Staff | Aggregates total active seniors, active cycle info, and claimed vs. pending counts |
| `GET` / `PATCH` | `/api/claims` | All (`GET`), Brgy/Admin (`PATCH`) | Verifies senior eligibility, blocks duplicate payouts (`409`), and marks claims `RELEASED` |
| `GET` / `POST` | `/api/sms/*` | Admin/Assoc (`audit-logs`), All (`send`) | Dispatches Semaphore SMS / RA 11982 alerts and retrieves `sms_and_audit_logs` |
| `GET` / `POST` / `PATCH` | `/api/users` | `SYS_ADMIN` | Lists staff accounts, registers new officers, and toggles `ACTIVE` / `INACTIVE` status |

---

## Development Team (Group 3)
* **Eser, Lucky Christian Z.** (`eser_branch`) — Project Manager, Documentation & Frontend UI/UX Helper
* **Eduardo, Steven Raj G.** (`eduardo_branch`) — Backend Architecture, Security & Deployment Lead
* **Patawaran, Kyle Jose N.** (`patawaran_branch`) — Frontend UI/UX Lead, QA & Test Matrix Lead
