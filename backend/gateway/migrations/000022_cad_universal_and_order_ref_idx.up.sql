-- CAD Wave 1: backfill universal dual-platform (1 Mac + 1 Windows) for CAD licenses
-- created after 000011 while Create/ImportBatch still defaulted platform='macos' and
-- device_limit=1. Non-CAD products (e.g. mounter) are untouched.
UPDATE public.cad_licenses
   SET platform = 'universal',
       device_limit = 2,
       updated_at = now()
 WHERE product = 'cad'
   AND (platform IN ('macos', 'windows') OR device_limit < 2);

-- One-time orphan cleanup: any active installation bound to an already-revoked license
-- must also be marked revoked so console counts and analytics match license status.
UPDATE public.cad_installations i
   SET revoked = true,
       last_seen = now()
 WHERE i.revoked = false
   AND EXISTS (
       SELECT 1 FROM public.cad_licenses l
        WHERE l.id = i.license_id AND l.status = 'revoked'
   );

-- O(log n) lookup for Gumroad/Mayar/Midtrans purchase idempotency & refund auto-revoke.
-- Intentionally non-unique (avoid boot-time migration failure if manual legacy rows share
-- an order_ref); race-free uniqueness is enforced via pg_advisory_xact_lock in CADRepo.
CREATE INDEX IF NOT EXISTS idx_cad_licenses_order_ref
    ON public.cad_licenses(order_ref)
    WHERE order_ref IS NOT NULL;
