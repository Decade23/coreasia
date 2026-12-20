DROP INDEX IF EXISTS public.idx_cad_events_platform_created;

ALTER TABLE public.cad_analytics_events
    DROP COLUMN IF EXISTS platform;
