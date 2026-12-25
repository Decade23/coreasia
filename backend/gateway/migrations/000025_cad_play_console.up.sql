-- CoreAsia Download Manager (CAD) Android — Google Play Console telemetry,
-- store listing performance, Android Vitals snapshot, RTDN orders, and reviews.
-- Zero-downtime additive DDL using exact integer minor-units and fixed-precision decimals.

CREATE TABLE IF NOT EXISTS public.cad_play_daily (
    day              DATE        PRIMARY KEY,
    daily_installs   INT         NOT NULL DEFAULT 0,
    daily_uninstalls INT         NOT NULL DEFAULT 0,
    active_devices   INT         NOT NULL DEFAULT 0,
    source_object    TEXT        NOT NULL DEFAULT '',
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (daily_installs >= 0 AND daily_uninstalls >= 0 AND active_devices >= 0)
);

CREATE TABLE IF NOT EXISTS public.cad_play_store_sources (
    month          CHAR(6)     NOT NULL,
    traffic_source TEXT        NOT NULL,
    visitors       INT         NOT NULL DEFAULT 0,
    acquisitions   INT         NOT NULL DEFAULT 0,
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (visitors >= 0 AND acquisitions >= 0),
    PRIMARY KEY (month, traffic_source)
);

CREATE TABLE IF NOT EXISTS public.cad_play_country_daily (
    day            DATE        NOT NULL,
    country        VARCHAR(8)  NOT NULL,
    daily_installs INT         NOT NULL DEFAULT 0,
    active_devices INT         NOT NULL DEFAULT 0,
    CHECK (daily_installs >= 0 AND active_devices >= 0),
    PRIMARY KEY (day, country)
);

CREATE INDEX IF NOT EXISTS idx_cad_play_country_daily_country
    ON public.cad_play_country_daily (country);

-- Play Billing orders captured via RTDN Pub/Sub + Android Publisher verification.
-- Only SHA-256 hex digest (purchase_token_hash) is persisted.
-- Monetary amounts use BIGINT minor-micros (price_micros = unit * 1_000_000).
CREATE TABLE IF NOT EXISTS public.cad_play_orders (
    id                    UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_token_hash   CHAR(64)     NOT NULL UNIQUE,
    order_id              VARCHAR(128),
    product_id            VARCHAR(128) NOT NULL,
    purchase_state        VARCHAR(32)  NOT NULL,
    acknowledgement_state VARCHAR(32)  NOT NULL DEFAULT 'unknown',
    region_code           VARCHAR(8),
    currency              VARCHAR(8),
    price_micros          BIGINT       NOT NULL DEFAULT 0 CHECK (price_micros >= 0),
    notification_type     INT          NOT NULL DEFAULT 0,
    voided_at             TIMESTAMPTZ,
    event_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CHECK (purchase_token_hash ~ '^[0-9a-f]{64}$')
);

CREATE INDEX IF NOT EXISTS idx_cad_play_orders_event_at
    ON public.cad_play_orders (event_at DESC);

CREATE INDEX IF NOT EXISTS idx_cad_play_orders_state_event
    ON public.cad_play_orders (purchase_state, event_at DESC);

CREATE TABLE IF NOT EXISTS public.cad_play_rtdn_events (
    message_id          VARCHAR(128) PRIMARY KEY,
    notification_kind   VARCHAR(32)  NOT NULL,
    notification_type   INT          NOT NULL DEFAULT 0,
    product_id          VARCHAR(128),
    purchase_token_hash CHAR(64),
    received_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cad_play_rtdn_events_received
    ON public.cad_play_rtdn_events (received_at DESC);

CREATE TABLE IF NOT EXISTS public.cad_play_reviews (
    review_id        VARCHAR(128) PRIMARY KEY,
    author_name      VARCHAR(128) NOT NULL DEFAULT '',
    star_rating      SMALLINT     NOT NULL CHECK (star_rating BETWEEN 1 AND 5),
    comment          TEXT         NOT NULL DEFAULT '',
    app_version_name VARCHAR(32),
    app_version_code INT,
    device           VARCHAR(64),
    reviewed_at      TIMESTAMPTZ  NOT NULL,
    reply_text       TEXT,
    replied_at       TIMESTAMPTZ,
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cad_play_reviews_reviewed_at
    ON public.cad_play_reviews (reviewed_at DESC);

CREATE TABLE IF NOT EXISTS public.cad_play_vitals_snapshot (
    id                      BOOLEAN      PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
    crash_rate_pct          NUMERIC(8,4) NOT NULL DEFAULT 0 CHECK (crash_rate_pct >= 0),
    anr_rate_pct            NUMERIC(8,4) NOT NULL DEFAULT 0 CHECK (anr_rate_pct >= 0),
    slow_start_rate_pct     NUMERIC(8,4) NOT NULL DEFAULT 0 CHECK (slow_start_rate_pct >= 0),
    stuck_wakelock_rate_pct NUMERIC(8,4) NOT NULL DEFAULT 0 CHECK (stuck_wakelock_rate_pct >= 0),
    distinct_users_7d       INT          NOT NULL DEFAULT 0 CHECK (distinct_users_7d >= 0),
    fresh_until             TIMESTAMPTZ,
    top_issues_json         JSONB        NOT NULL DEFAULT '[]'::jsonb,
    last_attempt            TIMESTAMPTZ,
    last_success            TIMESTAMPTZ,
    last_error              TEXT         NOT NULL DEFAULT '',
    updated_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

INSERT INTO public.cad_play_vitals_snapshot (id)
VALUES (TRUE)
ON CONFLICT DO NOTHING;
