-- CAD Wave 2: daily Cloudflare GraphQL download harvest for assets.coreasia.id.
-- Preserves installer download counts beyond Cloudflare free-tier ~8-day retention.
CREATE TABLE IF NOT EXISTS public.cad_download_stats (
    stat_date     DATE        NOT NULL,
    asset_path    TEXT        NOT NULL,
    country       VARCHAR(2)  NOT NULL DEFAULT 'XX',
    raw_requests  BIGINT      NOT NULL DEFAULT 0,
    edge_bytes    BIGINT      NOT NULL DEFAULT 0,
    est_downloads INT         NOT NULL DEFAULT 0,
    harvested_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (stat_date, asset_path, country)
);

CREATE INDEX IF NOT EXISTS idx_cad_download_stats_date
    ON public.cad_download_stats(stat_date DESC);
