package repository

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/coreasia/gateway/internal/model"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type CADRepo struct {
	pool *pgxpool.Pool
}

func NewCADRepo(pool *pgxpool.Pool) *CADRepo {
	return &CADRepo{pool: pool}
}

func normalizeCADLicenseDefaults(l *model.CADLicense) {
	l.Product = strings.ToLower(strings.TrimSpace(l.Product))
	if l.Product == "" {
		l.Product = "cad"
	}
	if strings.TrimSpace(l.Platform) == "" {
		switch l.Product {
		case "cad":
			l.Platform = "universal"
		case "cad_android":
			l.Platform = "android"
		default:
			l.Platform = "macos"
		}
	}
	if l.DeviceLimit <= 0 {
		switch l.Product {
		case "cad":
			l.DeviceLimit = 2
		default:
			l.DeviceLimit = 1
		}
	}
}

// ───────────────────────── Licenses ─────────────────────────

func (r *CADRepo) FindAll(ctx context.Context) ([]model.CADLicense, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT l.id, l.license_key, l.email, l.holder_name, l.tier, l.status, l.platform, l.product, l.order_ref, l.device_limit, l.last_transfer_at, l.expires_at, l.notes, l.created_by, l.created_at, l.updated_at,
		        (SELECT count(*) FROM public.cad_installations i WHERE i.license_id = l.id AND i.revoked = false) AS device_count
		 FROM public.cad_licenses l ORDER BY l.created_at DESC`)
	if err != nil {
		return nil, fmt.Errorf("listing cad licenses: %w", err)
	}
	defer rows.Close()

	var out []model.CADLicense
	for rows.Next() {
		var l model.CADLicense
		if err := rows.Scan(&l.ID, &l.LicenseKey, &l.Email, &l.HolderName, &l.Tier, &l.Status, &l.Platform, &l.Product, &l.OrderRef, &l.DeviceLimit, &l.LastTransferAt, &l.ExpiresAt, &l.Notes, &l.CreatedBy, &l.CreatedAt, &l.UpdatedAt, &l.DeviceCount); err != nil {
			return nil, fmt.Errorf("scanning cad license: %w", err)
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

func (r *CADRepo) FindByID(ctx context.Context, id uuid.UUID) (*model.CADLicense, error) {
	var l model.CADLicense
	err := r.pool.QueryRow(ctx,
		`SELECT l.id, l.license_key, l.email, l.holder_name, l.tier, l.status, l.platform, l.product, l.order_ref, l.device_limit, l.last_transfer_at, l.expires_at, l.notes, l.created_by, l.created_at, l.updated_at,
		        (SELECT count(*) FROM public.cad_installations i WHERE i.license_id = l.id AND i.revoked = false)
		 FROM public.cad_licenses l WHERE l.id = $1`, id).
		Scan(&l.ID, &l.LicenseKey, &l.Email, &l.HolderName, &l.Tier, &l.Status, &l.Platform, &l.Product, &l.OrderRef, &l.DeviceLimit, &l.LastTransferAt, &l.ExpiresAt, &l.Notes, &l.CreatedBy, &l.CreatedAt, &l.UpdatedAt, &l.DeviceCount)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("finding cad license: %w", err)
	}
	return &l, nil
}

func (r *CADRepo) FindByKey(ctx context.Context, key string) (*model.CADLicense, error) {
	var l model.CADLicense
	err := r.pool.QueryRow(ctx,
		`SELECT id, license_key, email, holder_name, tier, status, platform, product, order_ref, device_limit, last_transfer_at, expires_at, notes, created_by, created_at, updated_at
		 FROM public.cad_licenses WHERE license_key = $1`, key).
		Scan(&l.ID, &l.LicenseKey, &l.Email, &l.HolderName, &l.Tier, &l.Status, &l.Platform, &l.Product, &l.OrderRef, &l.DeviceLimit, &l.LastTransferAt, &l.ExpiresAt, &l.Notes, &l.CreatedBy, &l.CreatedAt, &l.UpdatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("finding cad license by key: %w", err)
	}
	return &l, nil
}

// FindByOrderRef returns the license for an order reference (idempotency for
// purchase & refund webhooks), or (nil, nil) if none. Latest first.
func (r *CADRepo) FindByOrderRef(ctx context.Context, orderRef string) (*model.CADLicense, error) {
	var l model.CADLicense
	err := r.pool.QueryRow(ctx,
		`SELECT id, license_key, email, holder_name, tier, status, platform, product, order_ref, device_limit, last_transfer_at, expires_at, notes, created_by, created_at, updated_at
		 FROM public.cad_licenses WHERE order_ref = $1 ORDER BY created_at DESC LIMIT 1`, orderRef).
		Scan(&l.ID, &l.LicenseKey, &l.Email, &l.HolderName, &l.Tier, &l.Status, &l.Platform, &l.Product, &l.OrderRef, &l.DeviceLimit, &l.LastTransferAt, &l.ExpiresAt, &l.Notes, &l.CreatedBy, &l.CreatedAt, &l.UpdatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("finding cad license by order_ref: %w", err)
	}
	return &l, nil
}

func (r *CADRepo) Create(ctx context.Context, l *model.CADLicense) error {
	normalizeCADLicenseDefaults(l)
	return r.pool.QueryRow(ctx,
		`INSERT INTO public.cad_licenses (license_key, email, holder_name, tier, status, platform, product, order_ref, device_limit, expires_at, notes, created_by)
		 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
		 RETURNING id, created_at, updated_at`,
		l.LicenseKey, l.Email, l.HolderName, l.Tier, l.Status, l.Platform, l.Product, l.OrderRef, l.DeviceLimit, l.ExpiresAt, l.Notes, l.CreatedBy).
		Scan(&l.ID, &l.CreatedAt, &l.UpdatedAt)
}

// CreateIfOrderRefAbsent atomically inserts l only when no license with l.OrderRef
// exists yet, using a transaction-scoped advisory lock on order_ref so concurrent
// webhook deliveries (Gumroad, Mayar fallback, Midtrans) can never double-mint.
func (r *CADRepo) CreateIfOrderRefAbsent(ctx context.Context, l *model.CADLicense) (*model.CADLicense, bool, error) {
	if l.OrderRef == nil || strings.TrimSpace(*l.OrderRef) == "" {
		if err := r.Create(ctx, l); err != nil {
			return nil, false, err
		}
		return l, true, nil
	}
	ref := strings.TrimSpace(*l.OrderRef)
	normalizeCADLicenseDefaults(l)

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, false, fmt.Errorf("begin create-if-absent tx: %w", err)
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtext($1))`, ref); err != nil {
		return nil, false, fmt.Errorf("locking order_ref: %w", err)
	}

	var existing model.CADLicense
	err = tx.QueryRow(ctx,
		`SELECT id, license_key, email, holder_name, tier, status, platform, product, order_ref, device_limit, last_transfer_at, expires_at, notes, created_by, created_at, updated_at
		 FROM public.cad_licenses WHERE order_ref = $1 ORDER BY created_at DESC LIMIT 1`, ref).
		Scan(&existing.ID, &existing.LicenseKey, &existing.Email, &existing.HolderName, &existing.Tier, &existing.Status, &existing.Platform, &existing.Product, &existing.OrderRef, &existing.DeviceLimit, &existing.LastTransferAt, &existing.ExpiresAt, &existing.Notes, &existing.CreatedBy, &existing.CreatedAt, &existing.UpdatedAt)
	if err == nil {
		return &existing, false, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return nil, false, fmt.Errorf("checking order_ref in tx: %w", err)
	}

	if err := tx.QueryRow(ctx,
		`INSERT INTO public.cad_licenses (license_key, email, holder_name, tier, status, platform, product, order_ref, device_limit, expires_at, notes, created_by)
		 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
		 RETURNING id, created_at, updated_at`,
		l.LicenseKey, l.Email, l.HolderName, l.Tier, l.Status, l.Platform, l.Product, l.OrderRef, l.DeviceLimit, l.ExpiresAt, l.Notes, l.CreatedBy).
		Scan(&l.ID, &l.CreatedAt, &l.UpdatedAt); err != nil {
		return nil, false, fmt.Errorf("inserting cad license: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, false, fmt.Errorf("commit create-if-absent tx: %w", err)
	}
	return l, true, nil
}

func (r *CADRepo) Update(ctx context.Context, l *model.CADLicense) error {
	_, err := r.UpdateAndRevokeIfNeeded(ctx, l)
	return err
}

// UpdateAndRevokeIfNeeded updates license fields and, whenever l.Status == "revoked",
// atomically revokes all active cad_installations for that license inside the same
// DB transaction. Unconditional on prior license status so retries remain safe.
func (r *CADRepo) UpdateAndRevokeIfNeeded(ctx context.Context, l *model.CADLicense) (int, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return 0, fmt.Errorf("begin update cad license tx: %w", err)
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx,
		`UPDATE public.cad_licenses
		 SET email=$2, tier=$3, status=$4, order_ref=$5, device_limit=$6, expires_at=$7, notes=$8, updated_at=now()
		 WHERE id=$1`,
		l.ID, l.Email, l.Tier, l.Status, l.OrderRef, l.DeviceLimit, l.ExpiresAt, l.Notes); err != nil {
		return 0, fmt.Errorf("updating cad license: %w", err)
	}

	revokedDevs := 0
	if l.Status == "revoked" {
		ct, err := tx.Exec(ctx,
			`UPDATE public.cad_installations
			 SET revoked=true, last_seen=now()
			 WHERE license_id=$1 AND revoked=false`, l.ID)
		if err != nil {
			return 0, fmt.Errorf("cascading revoke cad installations: %w", err)
		}
		revokedDevs = int(ct.RowsAffected())
	}

	if err := tx.Commit(ctx); err != nil {
		return 0, fmt.Errorf("commit update cad license tx: %w", err)
	}
	return revokedDevs, nil
}

// RevokeLicenseAndInstallations atomically marks a license revoked, appends noteAppend
// idempotently to notes, and revokes all active installations bound to it.
// Returns alreadyRevoked=true when status was already 'revoked' prior to this call.
func (r *CADRepo) RevokeLicenseAndInstallations(ctx context.Context, licenseID uuid.UUID, noteAppend string) (bool, int, error) {
	noteAppend = strings.TrimSpace(noteAppend)
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return false, 0, fmt.Errorf("begin revoke cad license tx: %w", err)
	}
	defer tx.Rollback(ctx)

	ctLic, err := tx.Exec(ctx,
		`UPDATE public.cad_licenses
		 SET status = 'revoked',
		     notes = CASE
		         WHEN $2 = '' THEN notes
		         WHEN notes IS NULL OR btrim(notes) = '' THEN $2
		         WHEN position($2 in notes) > 0 THEN notes
		         ELSE notes || E'\n' || $2
		     END,
		     updated_at = now()
		 WHERE id = $1 AND status <> 'revoked'`,
		licenseID, noteAppend)
	if err != nil {
		return false, 0, fmt.Errorf("revoking cad license: %w", err)
	}

	ctDev, err := tx.Exec(ctx,
		`UPDATE public.cad_installations
		 SET revoked = true, last_seen = now()
		 WHERE license_id = $1 AND revoked = false`, licenseID)
	if err != nil {
		return false, 0, fmt.Errorf("revoking cad installations: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return false, 0, fmt.Errorf("commit revoke cad license tx: %w", err)
	}
	return ctLic.RowsAffected() == 0, int(ctDev.RowsAffected()), nil
}

func (r *CADRepo) Delete(ctx context.Context, id uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM public.cad_licenses WHERE id=$1`, id)
	return err
}

// ImportBatch inserts pre-generated CAD Desktop keys (universal, 1 Mac + 1 Windows),
// skipping duplicates. Returns inserted count.
func (r *CADRepo) ImportBatch(ctx context.Context, keys []string, tier string, createdBy *uuid.UUID) (int, error) {
	if tier == "" {
		tier = "lifetime"
	}
	inserted := 0
	for _, k := range keys {
		if k == "" {
			continue
		}
		ct, err := r.pool.Exec(ctx,
			`INSERT INTO public.cad_licenses (license_key, tier, status, platform, product, device_limit, created_by)
			 VALUES ($1,$2,'active','universal','cad',2,$3) ON CONFLICT (license_key) DO NOTHING`, k, tier, createdBy)
		if err != nil {
			return inserted, fmt.Errorf("importing cad license: %w", err)
		}
		inserted += int(ct.RowsAffected())
	}
	return inserted, nil
}

// AssignNextUnsoldLicense claims a CAD Desktop license key from the unsold pool idempotently.
// Checks both prefixed orderRef ("mayar:<txnID>") and legacyOrderRef ("<txnID>")
// under a transaction-scoped advisory lock, and defensively ensures platform='universal'
// and device_limit>=2 plus channel=mayar-id attribution notes.
func (r *CADRepo) AssignNextUnsoldLicense(ctx context.Context, email, orderRef, legacyOrderRef, holderName string) (*model.CADLicense, bool, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, false, fmt.Errorf("begin assign license tx: %w", err)
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtext($1))`, orderRef); err != nil {
		return nil, false, fmt.Errorf("locking mayar order_ref: %w", err)
	}

	var existing model.CADLicense
	err = tx.QueryRow(ctx,
		`SELECT id, license_key, email, holder_name, tier, status, platform, product, order_ref, device_limit, last_transfer_at, expires_at, notes, created_by, created_at, updated_at
		 FROM public.cad_licenses
		 WHERE order_ref = $1 OR ($2 <> '' AND order_ref = $2)
		 ORDER BY created_at DESC LIMIT 1`, orderRef, legacyOrderRef).
		Scan(&existing.ID, &existing.LicenseKey, &existing.Email, &existing.HolderName, &existing.Tier, &existing.Status, &existing.Platform, &existing.Product, &existing.OrderRef, &existing.DeviceLimit, &existing.LastTransferAt, &existing.ExpiresAt, &existing.Notes, &existing.CreatedBy, &existing.CreatedAt, &existing.UpdatedAt)
	if err == nil {
		return &existing, false, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return nil, false, fmt.Errorf("finding cad license by order_ref: %w", err)
	}

	var l model.CADLicense
	err = tx.QueryRow(ctx,
		`UPDATE public.cad_licenses
		 SET email = $1,
		     order_ref = $2,
		     platform = 'universal',
		     device_limit = GREATEST(device_limit, 2),
		     holder_name = COALESCE(NULLIF(btrim($3), ''), holder_name),
		     notes = CASE
		         WHEN notes IS NULL OR btrim(notes) = '' THEN 'channel=mayar-id'
		         WHEN position('channel=mayar-id' in notes) > 0 THEN notes
		         ELSE notes || E'\nchannel=mayar-id'
		     END,
		     updated_at = now()
		 WHERE id = (
		     SELECT id FROM public.cad_licenses
		     WHERE status = 'active' AND order_ref IS NULL AND product = 'cad'
		     ORDER BY created_at
		     LIMIT 1 FOR UPDATE SKIP LOCKED
		 )
		 RETURNING id, license_key, email, holder_name, tier, status, platform, product, order_ref, device_limit, last_transfer_at, expires_at, notes, created_by, created_at, updated_at`,
		email, orderRef, holderName).
		Scan(&l.ID, &l.LicenseKey, &l.Email, &l.HolderName, &l.Tier, &l.Status, &l.Platform, &l.Product, &l.OrderRef, &l.DeviceLimit, &l.LastTransferAt, &l.ExpiresAt, &l.Notes, &l.CreatedBy, &l.CreatedAt, &l.UpdatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, false, nil
		}
		return nil, false, fmt.Errorf("assigning cad license: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, false, fmt.Errorf("commit assign license tx: %w", err)
	}
	return &l, true, nil
}

// ───────────────────────── Installations / devices ─────────────────────────

func (r *CADRepo) CountActiveDevices(ctx context.Context, licenseID uuid.UUID) (int, error) {
	var n int
	err := r.pool.QueryRow(ctx,
		`SELECT count(*) FROM public.cad_installations WHERE license_id=$1 AND revoked=false`, licenseID).Scan(&n)
	return n, err
}

func (r *CADRepo) FindInstallation(ctx context.Context, licenseID uuid.UUID, deviceHash string) (*model.CADInstallation, error) {
	var i model.CADInstallation
	err := r.pool.QueryRow(ctx,
		`SELECT id, license_id, device_hash, platform, app_version, os_version, revoked, first_seen, last_seen
		 FROM public.cad_installations WHERE license_id=$1 AND device_hash=$2`, licenseID, deviceHash).
		Scan(&i.ID, &i.LicenseID, &i.DeviceHash, &i.Platform, &i.AppVersion, &i.OSVersion, &i.Revoked, &i.FirstSeen, &i.LastSeen)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("finding installation: %w", err)
	}
	return &i, nil
}

func (r *CADRepo) FindInstallationByID(ctx context.Context, licenseID, installID uuid.UUID) (*model.CADInstallation, error) {
	var i model.CADInstallation
	err := r.pool.QueryRow(ctx,
		`SELECT id, license_id, device_hash, platform, app_version, os_version, revoked, first_seen, last_seen
		 FROM public.cad_installations WHERE id=$1 AND license_id=$2`, installID, licenseID).
		Scan(&i.ID, &i.LicenseID, &i.DeviceHash, &i.Platform, &i.AppVersion, &i.OSVersion, &i.Revoked, &i.FirstSeen, &i.LastSeen)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("finding installation by id: %w", err)
	}
	return &i, nil
}

// FindActiveInstallationOther finds another ACTIVE device on the SAME platform.
// Slot dihitung per platform (1 macOS + 1 Windows + 1 Android), jadi perangkat
// aktif pada OS lain tidak saling memblokir — hanya perangkat lain pada OS sama.
func (r *CADRepo) FindActiveInstallationOther(ctx context.Context, licenseID uuid.UUID, deviceHash, platform string) (*model.CADInstallation, error) {
	var i model.CADInstallation
	err := r.pool.QueryRow(ctx,
		`SELECT id, license_id, device_hash, platform, app_version, os_version, revoked, first_seen, last_seen
		 FROM public.cad_installations
		 WHERE license_id=$1 AND device_hash<>$2 AND platform=$3 AND revoked=false
		 ORDER BY last_seen DESC LIMIT 1`, licenseID, deviceHash, platform).
		Scan(&i.ID, &i.LicenseID, &i.DeviceHash, &i.Platform, &i.AppVersion, &i.OSVersion, &i.Revoked, &i.FirstSeen, &i.LastSeen)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("finding other active installation: %w", err)
	}
	return &i, nil
}

// MigrateWindowsInstallation atomically revokes a legacy Windows installation row
// (e.g. MAC-derived hash from v1.9.1) and binds/reactivates the new MachineGuid
// device_hash in one transaction without touching last_transfer_at.
func (r *CADRepo) MigrateWindowsInstallation(ctx context.Context, licenseID, oldInstallID uuid.UUID, newDeviceHash string, appVersion, osVersion *string) (*model.CADInstallation, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin windows migration tx: %w", err)
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx,
		`UPDATE public.cad_installations
		 SET revoked=true, last_seen=now()
		 WHERE id=$1 AND license_id=$2 AND platform='windows' AND revoked=false`,
		oldInstallID, licenseID); err != nil {
		return nil, fmt.Errorf("revoking legacy windows installation: %w", err)
	}

	var ni model.CADInstallation
	if err := tx.QueryRow(ctx,
		`INSERT INTO public.cad_installations (license_id, device_hash, platform, app_version, os_version)
		 VALUES ($1,$2,'windows',$3,$4)
		 ON CONFLICT (license_id, device_hash) DO UPDATE
		 SET revoked=false,
		     platform='windows',
		     last_seen=now(),
		     app_version=COALESCE(EXCLUDED.app_version, cad_installations.app_version),
		     os_version=COALESCE(EXCLUDED.os_version, cad_installations.os_version)
		 RETURNING id, license_id, device_hash, platform, app_version, os_version, revoked, first_seen, last_seen`,
		licenseID, newDeviceHash, appVersion, osVersion).
		Scan(&ni.ID, &ni.LicenseID, &ni.DeviceHash, &ni.Platform, &ni.AppVersion, &ni.OSVersion, &ni.Revoked, &ni.FirstSeen, &ni.LastSeen); err != nil {
		return nil, fmt.Errorf("binding migrated windows installation: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit windows migration tx: %w", err)
	}
	return &ni, nil
}

// RevokeInstallation marks the active installation for (license, device) as
// revoked. Returns the number of rows affected (0 = none active).
func (r *CADRepo) RevokeInstallation(ctx context.Context, licenseID uuid.UUID, deviceHash string) (int, error) {
	ct, err := r.pool.Exec(ctx,
		`UPDATE public.cad_installations SET revoked=true, last_seen=now()
		 WHERE license_id=$1 AND device_hash=$2 AND revoked=false`, licenseID, deviceHash)
	if err != nil {
		return 0, fmt.Errorf("revoking installation: %w", err)
	}
	return int(ct.RowsAffected()), nil
}

// RevokeInstallationByID marks one installation revoked by its id (admin
// override). Returns rows affected (0 = not found / already revoked).
func (r *CADRepo) RevokeInstallationByID(ctx context.Context, id uuid.UUID) (int, error) {
	ct, err := r.pool.Exec(ctx,
		`UPDATE public.cad_installations SET revoked=true, last_seen=now()
		 WHERE id=$1 AND revoked=false`, id)
	if err != nil {
		return 0, fmt.Errorf("revoking installation by id: %w", err)
	}
	return int(ct.RowsAffected()), nil
}

// SetLastTransfer stamps the license's last_transfer_at=now() (self-service
// transfer rate-limit clock).
func (r *CADRepo) SetLastTransfer(ctx context.Context, licenseID uuid.UUID) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE public.cad_licenses SET last_transfer_at=now(), updated_at=now() WHERE id=$1`, licenseID)
	return err
}

func (r *CADRepo) CreateInstallation(ctx context.Context, i *model.CADInstallation) error {
	return r.pool.QueryRow(ctx,
		`INSERT INTO public.cad_installations (license_id, device_hash, platform, app_version, os_version)
		 VALUES ($1,$2,$3,$4,$5) RETURNING id, first_seen, last_seen`,
		i.LicenseID, i.DeviceHash, i.Platform, i.AppVersion, i.OSVersion).
		Scan(&i.ID, &i.FirstSeen, &i.LastSeen)
}

// SetHolderName menyimpan nama pemilik yang diisi user saat aktivasi (opsional).
// Hanya menulis bila kolom masih kosong ATAU nilai baru berbeda — tak menimpa
// dengan string kosong (klien yang tak mengirim nama tak boleh menghapus data).
func (r *CADRepo) SetHolderName(ctx context.Context, licenseID uuid.UUID, name string) error {
	if name == "" {
		return nil
	}
	_, err := r.pool.Exec(ctx,
		`UPDATE public.cad_licenses SET holder_name=$2, updated_at=now()
		  WHERE id=$1 AND (holder_name IS NULL OR holder_name <> $2)`, licenseID, name)
	return err
}

// TouchInstallation refreshes last_seen + version info for an existing device
// and clears revoked (used by explicit Activate flow only).
func (r *CADRepo) TouchInstallation(ctx context.Context, id uuid.UUID, appVersion, osVersion *string) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE public.cad_installations SET last_seen=now(), app_version=COALESCE($2,app_version), os_version=COALESCE($3,os_version), revoked=false WHERE id=$1`,
		id, appVersion, osVersion)
	return err
}

// TouchActiveInstallation refreshes last_seen + version info ONLY when the row
// is currently active (revoked=false). NEVER clears revoked=true; returns rows
// affected (0 means missing or concurrently revoked).
func (r *CADRepo) TouchActiveInstallation(ctx context.Context, id uuid.UUID, appVersion, osVersion *string) (int64, error) {
	ct, err := r.pool.Exec(ctx,
		`UPDATE public.cad_installations
		 SET last_seen=now(),
		     app_version=COALESCE($2,app_version),
		     os_version=COALESCE($3,os_version)
		 WHERE id=$1 AND revoked=false`,
		id, appVersion, osVersion)
	if err != nil {
		return 0, fmt.Errorf("touching active installation: %w", err)
	}
	return ct.RowsAffected(), nil
}

// ListInstallations returns recent devices (optionally filtered by license and/or
// platform), including the per-installation platform column for multi-platform display.
func (r *CADRepo) ListInstallations(ctx context.Context, licenseID *uuid.UUID, platform *string, limit int) ([]model.CADInstallation, error) {
	if limit <= 0 || limit > 500 {
		limit = 200
	}
	var conds []string
	var args []any
	if licenseID != nil {
		args = append(args, *licenseID)
		conds = append(conds, fmt.Sprintf("license_id=$%d", len(args)))
	}
	if platform != nil && strings.TrimSpace(*platform) != "" {
		args = append(args, strings.ToLower(strings.TrimSpace(*platform)))
		conds = append(conds, fmt.Sprintf("platform=$%d", len(args)))
	}
	query := `SELECT id, license_id, device_hash, platform, app_version, os_version, revoked, first_seen, last_seen
			  FROM public.cad_installations`
	if len(conds) > 0 {
		query += " WHERE " + strings.Join(conds, " AND ")
	}
	args = append(args, limit)
	query += fmt.Sprintf(" ORDER BY last_seen DESC LIMIT $%d", len(args))

	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("listing installations: %w", err)
	}
	defer rows.Close()

	var out []model.CADInstallation
	for rows.Next() {
		var i model.CADInstallation
		if err := rows.Scan(&i.ID, &i.LicenseID, &i.DeviceHash, &i.Platform, &i.AppVersion, &i.OSVersion, &i.Revoked, &i.FirstSeen, &i.LastSeen); err != nil {
			return nil, fmt.Errorf("scanning installation: %w", err)
		}
		out = append(out, i)
	}
	return out, rows.Err()
}

// ───────────────────────── Analytics ─────────────────────────

func (r *CADRepo) InsertEvent(ctx context.Context, e *model.CADTelemetryRequest, country *string) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO public.cad_analytics_events (install_id, event_type, app_version, os_version, platform, country)
		 VALUES ($1,$2,$3,$4,$5,$6)`,
		e.InstallID, e.EventType, e.AppVersion, e.OSVersion, e.Platform, country)
	return err
}

func (r *CADRepo) Summary(ctx context.Context) (*model.CADAnalyticsSummary, error) {
	s := &model.CADAnalyticsSummary{
		TrialCohorts:     model.CADTrialCohortSummary{TrialWindowDays: 5},
		DailyActive:      []model.CADTimePoint{},
		DailyInstalls:    []model.CADTimePoint{},
		DailyActivations: []model.CADTimePoint{},
		Funnel30d:        []model.CADCount{},
		SalesByRef:       []model.CADCount{},
	}

	_ = r.pool.QueryRow(ctx, `SELECT count(*) FROM public.cad_licenses`).Scan(&s.TotalLicenses)
	_ = r.pool.QueryRow(ctx, `SELECT count(*) FROM public.cad_licenses WHERE status='active'`).Scan(&s.ActiveLicenses)
	_ = r.pool.QueryRow(ctx, `SELECT count(*) FROM public.cad_licenses WHERE product='cad' AND status='active' AND order_ref IS NULL`).Scan(&s.UnsoldPool)
	_ = r.pool.QueryRow(ctx, `SELECT count(*) FROM public.cad_installations WHERE revoked=false`).Scan(&s.TotalDevices)
	_ = r.pool.QueryRow(ctx, `SELECT count(*) FROM public.cad_installations WHERE revoked=false AND last_seen > now() - interval '30 days'`).Scan(&s.ActiveDevices)

	// Engagement windows: DAU (24h), WAU (7d), MAU (30d), and new install velocity.
	_ = r.pool.QueryRow(ctx, `
		SELECT
			count(distinct install_id) FILTER (WHERE created_at > now() - interval '24 hours'),
			count(distinct install_id) FILTER (WHERE created_at > now() - interval '7 days'),
			count(distinct install_id),
			count(distinct install_id) FILTER (WHERE event_type = 'install' AND created_at > now() - interval '7 days'),
			count(distinct install_id) FILTER (WHERE event_type = 'install')
		FROM public.cad_analytics_events
		WHERE created_at > now() - interval '30 days'`).
		Scan(
			&s.Engagement.DAU,
			&s.Engagement.WAU,
			&s.Engagement.MAU,
			&s.Engagement.Installs7d,
			&s.Engagement.Installs30d,
		)
	s.Engagement.StickinessPct = pct1(s.Engagement.DAU, s.Engagement.MAU)

	// 5-day free trial cohorts across unique anonymous installs seen in the last 30 days.
	_ = r.pool.QueryRow(ctx, `
		WITH cohorts AS (
			SELECT
				install_id,
				min(created_at) AS first_seen,
				bool_or(event_type = 'activate') AS is_activated,
				bool_or(event_type = 'trial_expired') AS hit_expired
			FROM public.cad_analytics_events
			WHERE created_at > now() - interval '30 days'
			GROUP BY install_id
		)
		SELECT
			count(*) FILTER (WHERE NOT is_activated AND first_seen >= now() - interval '5 days'),
			count(*) FILTER (WHERE NOT is_activated AND first_seen <  now() - interval '5 days'),
			count(*) FILTER (WHERE is_activated),
			count(*) FILTER (WHERE hit_expired)
		FROM cohorts`).
		Scan(
			&s.TrialCohorts.ActiveTrials,
			&s.TrialCohorts.ExpiredUnconverted,
			&s.TrialCohorts.ConvertedPaid30d,
			&s.TrialCohorts.TrialExpired30d,
		)

	// Download completion health and client stability over the last 30 days.
	_ = r.pool.QueryRow(ctx, `
		SELECT
			count(*) FILTER (WHERE event_type = 'download_started'),
			count(*) FILTER (WHERE event_type = 'download_completed'),
			count(*) FILTER (WHERE event_type = 'crash'),
			count(*) FILTER (WHERE event_type = 'update_applied')
		FROM public.cad_analytics_events
		WHERE created_at > now() - interval '30 days'`).
		Scan(
			&s.DownloadHealth.Started30d,
			&s.DownloadHealth.Completed30d,
			&s.DownloadHealth.Crashes30d,
			&s.DownloadHealth.Updates30d,
		)
	if rate := pct1(s.DownloadHealth.Completed30d, s.DownloadHealth.Started30d); rate > 100 {
		s.DownloadHealth.SuccessRatePct = 100
	} else {
		s.DownloadHealth.SuccessRatePct = rate
	}

	s.ByPlatform = r.platformBreakdown(ctx, `
		SELECT lower(platform), count(*)
		FROM public.cad_installations
		WHERE revoked = false
		GROUP BY lower(platform)`)
	s.EventsByPlatform = r.platformBreakdown(ctx, `
		SELECT COALESCE(
		           NULLIF(lower(platform), ''),
		           CASE
		               WHEN lower(COALESCE(os_version, '')) LIKE 'android%' THEN 'android'
		               WHEN lower(COALESCE(os_version, '')) LIKE 'windows%' THEN 'windows'
		               WHEN lower(COALESCE(os_version, '')) LIKE 'macos%' OR lower(COALESCE(os_version, '')) LIKE 'darwin%' THEN 'macos'
		               ELSE ''
		           END
		       ) AS plat,
		       count(distinct install_id)
		FROM public.cad_analytics_events
		WHERE created_at > now() - interval '30 days'
		GROUP BY plat`)

	s.ByVersion = r.countBy(ctx, `SELECT COALESCE(app_version,'unknown'), count(*) FROM public.cad_installations WHERE revoked=false GROUP BY app_version ORDER BY count(*) DESC LIMIT 10`)
	s.ByOS = r.countBy(ctx, `SELECT COALESCE(os_version,'unknown'), count(*) FROM public.cad_installations WHERE revoked=false GROUP BY os_version ORDER BY count(*) DESC LIMIT 10`)
	s.ByCountry = r.countBy(ctx, `SELECT country, count(distinct install_id) FROM public.cad_analytics_events WHERE country IS NOT NULL AND country <> '' AND created_at > now() - interval '90 days' GROUP BY country ORDER BY count(distinct install_id) DESC LIMIT 20`)

	s.Funnel30d = r.countBy(ctx, `
		WITH stages(stage, ord) AS (
			VALUES
				('install', 1),
				('download_started', 2),
				('download_completed', 3),
				('paywall_shown', 4),
				('buy_click', 5),
				('activate', 6)
		)
		SELECT st.stage, COALESCE(count(distinct e.install_id), 0)
		FROM stages st
		LEFT JOIN public.cad_analytics_events e
		  ON e.event_type = st.stage AND e.created_at > now() - interval '30 days'
		GROUP BY st.stage, st.ord
		ORDER BY st.ord`)

	funnelMap := make(map[string]int64, len(s.Funnel30d))
	for _, row := range s.Funnel30d {
		funnelMap[row.Label] = row.Count
	}
	s.TrialCohorts.ConversionRatePct = pct1(funnelMap["activate"], funnelMap["install"])
	s.TrialCohorts.PaywallToBuyPct = pct1(funnelMap["buy_click"], funnelMap["paywall_shown"])
	s.TrialCohorts.BuyToActivatePct = pct1(funnelMap["activate"], funnelMap["buy_click"])

	s.SalesByRef = r.countBy(ctx, `
		SELECT COALESCE(
		           NULLIF((regexp_match(COALESCE(notes, ''), '(?:^|\s)(?:ref|channel)=([A-Za-z0-9._-]+)'))[1], ''),
		           'direct'
		       ) AS src,
		       count(*)
		FROM public.cad_licenses
		WHERE product IN ('cad', 'cad_android') AND order_ref IS NOT NULL
		GROUP BY src
		ORDER BY count(*) DESC
		LIMIT 15`)

	s.DailyActive = r.dailySeries(ctx, `
		SELECT to_char(created_at::date,'YYYY-MM-DD') AS d, count(distinct install_id)
		FROM public.cad_analytics_events
		WHERE created_at > now() - interval '14 days'
		GROUP BY d ORDER BY d`)
	s.DailyInstalls = r.dailySeries(ctx, `
		SELECT to_char(created_at::date,'YYYY-MM-DD') AS d, count(distinct install_id)
		FROM public.cad_analytics_events
		WHERE event_type = 'install' AND created_at > now() - interval '14 days'
		GROUP BY d ORDER BY d`)
	s.DailyActivations = r.dailySeries(ctx, `
		SELECT to_char(created_at::date,'YYYY-MM-DD') AS d, count(distinct install_id)
		FROM public.cad_analytics_events
		WHERE event_type = 'activate' AND created_at > now() - interval '14 days'
		GROUP BY d ORDER BY d`)
	return s, nil
}

func pct1(num, den int64) float64 {
	if den <= 0 || num <= 0 {
		return 0
	}
	raw := float64(num) * 100.0 / float64(den)
	return float64(int64(raw*10+0.5)) / 10.0
}

func (r *CADRepo) dailySeries(ctx context.Context, query string) []model.CADTimePoint {
	out := []model.CADTimePoint{}
	rows, err := r.pool.Query(ctx, query)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var tp model.CADTimePoint
		if err := rows.Scan(&tp.Date, &tp.Count); err == nil {
			out = append(out, tp)
		}
	}
	return out
}

func (r *CADRepo) platformBreakdown(ctx context.Context, query string) model.CADPlatformBreakdown {
	var b model.CADPlatformBreakdown
	for _, row := range r.countBy(ctx, query) {
		switch strings.ToLower(strings.TrimSpace(row.Label)) {
		case "macos":
			b.MacOS = row.Count
		case "windows":
			b.Windows = row.Count
		case "android":
			b.Android = row.Count
		}
	}
	return b
}

func (r *CADRepo) countBy(ctx context.Context, query string) []model.CADCount {
	out := []model.CADCount{}
	rows, err := r.pool.Query(ctx, query)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var c model.CADCount
		if err := rows.Scan(&c.Label, &c.Count); err == nil {
			out = append(out, c)
		}
	}
	return out
}
