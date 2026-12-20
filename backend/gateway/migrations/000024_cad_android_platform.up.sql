-- CAD Android v1.0.0: add platform tracking on anonymous telemetry events.
-- Desktop licenses (product='cad') remain strictly universal / device_limit=2
-- (1 Mac + 1 Windows). Standalone Android licenses use product='cad_android',
-- platform='android', device_limit=1 (no DDL change needed: neither product nor
-- platform has a CHECK constraint).

-- Optional platform column on anonymous telemetry events (nullable for 100%
-- backward compatibility with Desktop v1.9.2 clients that omit platform).
ALTER TABLE public.cad_analytics_events
    ADD COLUMN IF NOT EXISTS platform VARCHAR(20);

CREATE INDEX IF NOT EXISTS idx_cad_events_platform_created
    ON public.cad_analytics_events (platform, created_at DESC)
    WHERE platform IS NOT NULL;
