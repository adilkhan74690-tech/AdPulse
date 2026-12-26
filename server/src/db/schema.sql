-- =============================================================================
-- AdPulse Database Schema (Neon PostgreSQL)
-- Idempotent migration: safe to run multiple times without destroying data.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. users
-- Synced from Clerk via Svix-verified webhook (/api/webhooks/clerk).
-- `credits_balance` is strictly guarded against going negative via CHECK.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id              TEXT PRIMARY KEY,                  -- Clerk user ID (e.g. user_2abc...)
    email           TEXT UNIQUE NOT NULL,
    credits_balance INT NOT NULL DEFAULT 10 CHECK (credits_balance >= 0),
    plan_tier       TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'starter', 'pro', 'enterprise')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. generations
-- Tracks async AI video/image generation jobs.
-- Never store raw binary media in PostgreSQL; only object storage URLs.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS generations (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type                TEXT NOT NULL CHECK (type IN ('image', 'video')),
    prompt              TEXT NOT NULL,
    reference_image_url TEXT,
    output_url          TEXT,
    aspect_ratio        TEXT NOT NULL DEFAULT '9:16' CHECK (aspect_ratio IN ('9:16', '16:9', '1:1')),
    duration_seconds    INT CHECK (duration_seconds IS NULL OR (duration_seconds >= 3 AND duration_seconds <= 15)),
    credits_cost        INT NOT NULL DEFAULT 1 CHECK (credits_cost > 0),
    status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
    error_message       TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Backfill/ensure columns exist if upgrading an older table definition
ALTER TABLE generations ADD COLUMN IF NOT EXISTS aspect_ratio TEXT NOT NULL DEFAULT '9:16';
ALTER TABLE generations ADD COLUMN IF NOT EXISTS duration_seconds INT;
ALTER TABLE generations ADD COLUMN IF NOT EXISTS credits_cost INT NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_generations_user_created
    ON generations (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_generations_status
    ON generations (status)
    WHERE status IN ('pending', 'processing');

-- Automatically keep `updated_at` current on every update
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_generations_updated_at ON generations;
CREATE TRIGGER trg_generations_updated_at
    BEFORE UPDATE ON generations
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. credit_transactions
-- Immutable append-only ledger auditing every credit grant, debit, and refund.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS credit_transactions (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    generation_id UUID REFERENCES generations(id) ON DELETE SET NULL,
    amount        INT NOT NULL,                        -- positive = credit/refund, negative = debit
    reason        TEXT NOT NULL CHECK (reason IN ('signup_bonus', 'generation', 'refund', 'purchase')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_credit_transactions_user_created
    ON credit_transactions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_credit_transactions_generation
    ON credit_transactions (generation_id)
    WHERE generation_id IS NOT NULL;
