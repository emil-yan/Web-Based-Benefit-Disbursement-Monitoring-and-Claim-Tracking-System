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