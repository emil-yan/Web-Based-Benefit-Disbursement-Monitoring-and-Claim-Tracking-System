-- ============================================================================
-- BARANGAY SAMPALOC II BENEFIT MONITORING & CLAIM TRACKING SYSTEM
-- Complete 8-Table PostgreSQL Schema + Initial Seed Data
-- ============================================================================

-- 1. ENUM TYPES
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('SYS_ADMIN', 'ASSOC_OFFICER', 'BRGY_OFFICER');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE senior_status AS ENUM ('ACTIVE', 'INACTIVE');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE inactive_reason_type AS ENUM ('DECEASED', 'TRANSFERRED', 'ALREADY_CLAIMED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE benefit_category AS ENUM ('RA11982_MILESTONE', 'LGU_BIRTHDAY');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE claim_status AS ENUM (
        'IDENTIFIED',
        'APPLICATION_SUBMITTED',
        'APPROVED',
        'READY_FOR_RELEASE',
        'RELEASED',
        'EXPIRED'
    );
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 2. USERS TABLE (Staff-Only Accounts — Seniors & Reps have NO accounts)
CREATE TABLE IF NOT EXISTS users (
    user_id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    role user_role NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. SENIOR_CITIZENS TABLE (AES-256 Encrypted Birthdate + Indexed MM-DD)
CREATE TABLE IF NOT EXISTS senior_citizens (
    senior_id SERIAL PRIMARY KEY,
    registered_by INT REFERENCES users(user_id) ON DELETE SET NULL,
    first_name VARCHAR(80) NOT NULL,
    middle_name VARCHAR(80),
    last_name VARCHAR(80) NOT NULL,
    birthdate_encrypted TEXT NOT NULL,
    birthdate_mmdd CHAR(5) NOT NULL, -- Format: 'MM-DD' for fast daily cron matching
    address VARCHAR(255) NOT NULL,
    contact_number VARCHAR(20),
    status senior_status NOT NULL DEFAULT 'ACTIVE',
    inactive_reason inactive_reason_type,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_seniors_mmdd ON senior_citizens(birthdate_mmdd);
CREATE INDEX IF NOT EXISTS idx_seniors_status ON senior_citizens(status);

-- 4. AUTHORIZED_REPRESENTATIVES TABLE (Optional Fallback SMS Recipient)
CREATE TABLE IF NOT EXISTS authorized_representatives (
    rep_id SERIAL PRIMARY KEY,
    senior_id INT UNIQUE NOT NULL REFERENCES senior_citizens(senior_id) ON DELETE CASCADE,
    first_name VARCHAR(80) NOT NULL,
    last_name VARCHAR(80) NOT NULL,
    relationship VARCHAR(50) NOT NULL,
    contact_number VARCHAR(20) NOT NULL
);

-- 5. BENEFIT_TYPES TABLE (RA 11982 Milestones + Dasmariñas LGU Birthday Gift)
CREATE TABLE IF NOT EXISTS benefit_types (
    benefit_id SERIAL PRIMARY KEY,
    benefit_name VARCHAR(120) UNIQUE NOT NULL,
    category benefit_category NOT NULL,
    milestone_age INT, -- 80, 85, 90, 95, 100 (NULL for annual LGU birthday)
    amount NUMERIC(10, 2) NOT NULL,
    has_milestone_alerts BOOLEAN NOT NULL DEFAULT TRUE
);

-- 6. CLAIMS TABLE (6-Stage Lifecycle Tracking + 1-Year Claim Window)
CREATE TABLE IF NOT EXISTS claims (
    claim_id SERIAL PRIMARY KEY,
    senior_id INT NOT NULL REFERENCES senior_citizens(senior_id) ON DELETE CASCADE,
    benefit_id INT NOT NULL REFERENCES benefit_types(benefit_id) ON DELETE RESTRICT,
    updated_by INT REFERENCES users(user_id) ON DELETE SET NULL,
    milestone_year INT NOT NULL,
    status claim_status NOT NULL DEFAULT 'IDENTIFIED',
    identified_date DATE NOT NULL DEFAULT CURRENT_DATE,
    expiration_date DATE NOT NULL, -- Strictly identified_date + 1 year
    release_schedule_date DATE,
    release_venue VARCHAR(150),
    released_at TIMESTAMP WITH TIME ZONE,
    osca_review_flag BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (senior_id, benefit_id, milestone_year) -- Prevents duplicate cron claims
);

CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(status);
CREATE INDEX IF NOT EXISTS idx_claims_expiration ON claims(expiration_date);

-- 7. ALERT_CONFIGS TABLE (Configurable Pre-Milestone & Pre-Expiry Lead Days)
CREATE TABLE IF NOT EXISTS alert_configs (
    config_id SERIAL PRIMARY KEY,
    updated_by INT REFERENCES users(user_id) ON DELETE SET NULL,
    pre_milestone_days JSONB NOT NULL DEFAULT '[60, 30, 7]'::jsonb,
    pre_expiry_days JSONB NOT NULL DEFAULT '[60, 30, 7]'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 8. ANNOUNCEMENTS TABLE (Login-Free Public View — Zero PII Columns)
CREATE TABLE IF NOT EXISTS announcements (
    announcement_id SERIAL PRIMARY KEY,
    created_by INT REFERENCES users(user_id) ON DELETE SET NULL,
    title VARCHAR(150) NOT NULL,
    benefit_summary TEXT NOT NULL,
    distribution_date DATE NOT NULL,
    venue VARCHAR(150) NOT NULL,
    requirements TEXT NOT NULL,
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 9. SMS_AND_AUDIT_LOGS TABLE (Immutable Audit Trail & Failed SMS Tracking)
CREATE TABLE IF NOT EXISTS sms_and_audit_logs (
    log_id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(user_id) ON DELETE SET NULL,
    senior_id INT REFERENCES senior_citizens(senior_id) ON DELETE SET NULL,
    claim_id INT REFERENCES claims(claim_id) ON DELETE SET NULL,
    action_type VARCHAR(50) NOT NULL, -- LOGIN, RECORD_CRUD, CLAIM_TRANSITION, CLAIM_ROLLBACK, ANNOUNCEMENT_POST, SMS_DISPATCH
    details TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- INITIAL SEED DATA (Benefit Programs, Default Alert Rules & Sample Post)
-- ============================================================================

INSERT INTO benefit_types (benefit_name, category, milestone_age, amount, has_milestone_alerts)
VALUES
    ('RA 11982 Octogenarian Milestone Gift (Age 80)', 'RA11982_MILESTONE', 80, 10000.00, TRUE),
    ('RA 11982 Octogenarian Milestone Gift (Age 85)', 'RA11982_MILESTONE', 85, 10000.00, TRUE),
    ('RA 11982 Nonagenarian Milestone Gift (Age 90)', 'RA11982_MILESTONE', 90, 10000.00, TRUE),
    ('RA 11982 Nonagenarian Milestone Gift (Age 95)', 'RA11982_MILESTONE', 95, 10000.00, TRUE),
    ('RA 11982 Centenarian Milestone Gift (Age 100)', 'RA11982_MILESTONE', 100, 100000.00, TRUE),
    ('Dasmariñas City LGU Annual Birthday Cash Gift', 'LGU_BIRTHDAY', NULL, 1000.00, FALSE)
ON CONFLICT (benefit_name) DO NOTHING;

INSERT INTO alert_configs (pre_milestone_days, pre_expiry_days)
SELECT '[60, 30, 7]'::jsonb, '[60, 30, 7]'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM alert_configs);

INSERT INTO announcements (title, benefit_summary, distribution_date, venue, requirements, is_published)
SELECT
    'RA 11982 Milestone Cash Gift Payout Schedule',
    'Release of P10,000 cash gift for qualified seniors turning ages 80, 85, 90, and 95, and P100,000 for Centenarians (age 100).',
    CURRENT_DATE + INTERVAL '14 days',
    'Barangay Sampaloc II Hall, Dasmariñas, Cavite',
    '1. Original & Photocopy of OSCA Senior Citizen ID\n2. PSA Birth Certificate or Valid Government ID showing Date of Birth\n3. Authorization Letter & Representative Valid ID (if claimed via representative)',
    TRUE
WHERE NOT EXISTS (SELECT 1 FROM announcements);

-- Verify all 8 tables were created
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;