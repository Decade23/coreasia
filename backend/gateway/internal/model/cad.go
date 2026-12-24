package model

import (
	"time"

	"github.com/google/uuid"
)

// ───────────────────────── License ─────────────────────────

type CADLicense struct {
	ID             uuid.UUID  `json:"id"`
	LicenseKey     string     `json:"license_key"`
	Email          *string    `json:"email"`
	HolderName     *string    `json:"holder_name"` // nama pemilik (opsional, diisi saat aktivasi)
	Tier           string     `json:"tier"`
	Status         string     `json:"status"`
	Platform       string     `json:"platform"` // "universal" (CAD Desktop) | "android" (CAD Android) | "macos" (Mounter)
	Product        string     `json:"product"`  // "cad" | "cad_android" | "mounter" — produk pemilik key
	OrderRef       *string    `json:"order_ref"`
	DeviceLimit    int        `json:"device_limit"`
	LastTransferAt *time.Time `json:"last_transfer_at"`
	ExpiresAt      *time.Time `json:"expires_at"`
	Notes          *string    `json:"notes"`
	CreatedBy      *uuid.UUID `json:"created_by"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`

	// DeviceCount is query-computed (active installations), not a DB column.
	DeviceCount int `json:"device_count"`
}

// CADLicenseResponse masks the (long) license key; full value via copy endpoint.
type CADLicenseResponse struct {
	ID             uuid.UUID  `json:"id"`
	KeyMasked      string     `json:"key_masked"`
	Email          *string    `json:"email"`
	HolderName     *string    `json:"holder_name"`
	Tier           string     `json:"tier"`
	Status         string     `json:"status"`
	Platform       string     `json:"platform"`
	Product        string     `json:"product"`
	OrderRef       *string    `json:"order_ref"`
	DeviceLimit    int        `json:"device_limit"`
	DeviceCount    int        `json:"device_count"`
	LastTransferAt *time.Time `json:"last_transfer_at"`
	ExpiresAt      *time.Time `json:"expires_at"`
	Notes          *string    `json:"notes"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
}

func (l *CADLicense) ToResponse() CADLicenseResponse {
	return CADLicenseResponse{
		ID:             l.ID,
		KeyMasked:      maskKey(l.LicenseKey),
		Email:          l.Email,
		HolderName:     l.HolderName,
		Tier:           l.Tier,
		Status:         l.Status,
		Platform:       l.Platform,
		Product:        l.Product,
		OrderRef:       l.OrderRef,
		DeviceLimit:    l.DeviceLimit,
		DeviceCount:    l.DeviceCount,
		LastTransferAt: l.LastTransferAt,
		ExpiresAt:      l.ExpiresAt,
		Notes:          l.Notes,
		CreatedAt:      l.CreatedAt,
		UpdatedAt:      l.UpdatedAt,
	}
}

type CreateCADLicenseRequest struct {
	LicenseKey  string  `json:"license_key" validate:"required,min=8"`
	Email       *string `json:"email" validate:"omitempty,email"`
	Tier        string  `json:"tier"`
	Product     string  `json:"product" validate:"omitempty,oneof=cad cad_android mounter"`
	OrderRef    *string `json:"order_ref"`
	DeviceLimit *int    `json:"device_limit"`
	Notes       *string `json:"notes"`
}

type UpdateCADLicenseRequest struct {
	Email       *string `json:"email" validate:"omitempty,email"`
	Tier        *string `json:"tier"`
	Status      *string `json:"status"`
	OrderRef    *string `json:"order_ref"`
	DeviceLimit *int    `json:"device_limit"`
	Notes       *string `json:"notes"`
}

// ImportCADLicensesRequest bulk-imports pre-generated keys (e.g. the offline batch).
type ImportCADLicensesRequest struct {
	Keys []string `json:"keys" validate:"required,min=1"`
	Tier string   `json:"tier"`
}

// GenerateCADLicenseRequest mints NEW signed keys server-side (admin "Generate").
type GenerateCADLicenseRequest struct {
	Email       string `json:"email" validate:"required,email"`
	Tier        string `json:"tier"`
	Count       int    `json:"count" validate:"omitempty,min=1,max=100"`
	DeviceLimit *int   `json:"device_limit"`
	SendEmail   bool   `json:"send_email"` // email the key(s) to Email after generating
	Product     string `json:"product" validate:"omitempty,oneof=cad cad_android mounter"`
}

// ───────────────────────── Installation / device ─────────────────────────

type CADInstallation struct {
	ID         uuid.UUID  `json:"id"`
	LicenseID  *uuid.UUID `json:"license_id"`
	DeviceHash string     `json:"device_hash"`
	Platform   string     `json:"platform"` // "macos" | "windows" | "android" — slot dihitung per platform
	AppVersion *string    `json:"app_version"`
	OSVersion  *string    `json:"os_version"`
	Revoked    bool       `json:"revoked"`
	FirstSeen  time.Time  `json:"first_seen"`
	LastSeen   time.Time  `json:"last_seen"`
}

// ───────────────────────── App-facing (public) payloads ─────────────────────────

// CADActivateRequest is sent by the CAD app to bind a device to a license.
// Desktop CAD (`cad`) = 1 macOS slot + 1 Windows slot; standalone Android
// (`cad_android`) = 1 Android slot. Platform defaults to "macos" when empty
// (klien lama <1.9.1 tak mengirimnya).
//
// Email = verifikasi pemilik: bila dikirim, HARUS cocok dengan email pembeli.
// Sengaja TIDAK `required` — klien 1.9.0 yang sudah beredar belum mengirimnya,
// dan menolak mereka berarti mematikan re-aktivasi pengguna berbayar yang sah.
// Name opsional (catatan pemilik saja).
type CADActivateRequest struct {
	LicenseKey         string  `json:"license_key" validate:"required"`
	DeviceHash         string  `json:"device_hash" validate:"required"`
	PreviousDeviceHash string  `json:"previous_device_hash" validate:"omitempty,max=128"`
	InstallID          string  `json:"install_id" validate:"omitempty,max=64"`
	Platform           string  `json:"platform" validate:"omitempty,oneof=macos windows android"`
	Email              string  `json:"email" validate:"omitempty,email"`
	Name               string  `json:"name" validate:"omitempty,max=120"`
	AppVersion         *string `json:"app_version"`
	OSVersion          *string `json:"os_version"`
}

// CADRevalidateRequest verifies whether an already-bound device installation is
// still active. Unlike Activate, Revalidate NEVER creates a new installation row
// and NEVER un-revokes a revoked installation.
type CADRevalidateRequest struct {
	LicenseKey string  `json:"license_key" validate:"required"`
	DeviceHash string  `json:"device_hash" validate:"required"`
	Platform   string  `json:"platform" validate:"omitempty,oneof=macos windows android"`
	AppVersion *string `json:"app_version"`
	OSVersion  *string `json:"os_version"`
}

// CADDeactivateRequest is sent by the CAD app for self-service device transfer:
// the user releases the current device so they can activate on another one.
// Optional PreviousDeviceHash + InstallID allow Windows users upgrading from v1.9.1
// to release their legacy MAC-derived binding before boot revalidation migrates it.
type CADDeactivateRequest struct {
	LicenseKey         string `json:"license_key" validate:"required"`
	DeviceHash         string `json:"device_hash" validate:"required"`
	PreviousDeviceHash string `json:"previous_device_hash" validate:"omitempty,max=128"`
	InstallID          string `json:"install_id" validate:"omitempty,max=64"`
}

// CADMidtransCheckoutRequest creates a dormant fallback Midtrans Snap checkout session
// for a CAD Desktop Lifetime license (1 Mac + 1 Windows).
type CADMidtransCheckoutRequest struct {
	Email string `json:"email" validate:"required,email,max=255"`
	Name  string `json:"name" validate:"omitempty,max=120"`
	Ref   string `json:"ref" validate:"omitempty,max=64"`
}

// CADTelemetryRequest is an anonymous, privacy-first event. NO URLs / download history ever.
// Platform is optional so Desktop v1.9.2 clients remain 100% compatible.
type CADTelemetryRequest struct {
	InstallID  string  `json:"install_id" validate:"required"`
	EventType  string  `json:"event_type" validate:"required"`
	Platform   *string `json:"platform" validate:"omitempty,oneof=macos windows android"`
	AppVersion *string `json:"app_version"`
	OSVersion  *string `json:"os_version"`
}

// ───────────────────────── Analytics aggregates (admin) ─────────────────────────

type CADCount struct {
	Label string `json:"label"`
	Count int64  `json:"count"`
}

type CADTimePoint struct {
	Date  string `json:"date"`
	Count int64  `json:"count"`
}

// CADPlatformBreakdown provides fixed-key counts per supported CAD platform.
type CADPlatformBreakdown struct {
	MacOS   int64 `json:"macos"`
	Windows int64 `json:"windows"`
	Android int64 `json:"android"`
}

// CADEngagementSummary tracks active usage and acquisition velocity across rolling windows.
type CADEngagementSummary struct {
	DAU           int64   `json:"dau"`
	WAU           int64   `json:"wau"`
	MAU           int64   `json:"mau"`
	Installs7d    int64   `json:"installs_7d"`
	Installs30d   int64   `json:"installs_30d"`
	StickinessPct float64 `json:"stickiness_pct"`
}

// CADTrialCohortSummary breaks down the 5-day free trial pipeline and conversion efficiency.
type CADTrialCohortSummary struct {
	TrialWindowDays    int     `json:"trial_window_days"`
	ActiveTrials       int64   `json:"active_trials"`
	ExpiredUnconverted int64   `json:"expired_unconverted"`
	ConvertedPaid30d   int64   `json:"converted_paid_30d"`
	TrialExpired30d    int64   `json:"trial_expired_30d"`
	ConversionRatePct  float64 `json:"conversion_rate_pct"`
	PaywallToBuyPct    float64 `json:"paywall_to_buy_pct"`
	BuyToActivatePct   float64 `json:"buy_to_activate_pct"`
}

// CADDownloadHealthSummary aggregates download completion reliability and client stability (30d).
type CADDownloadHealthSummary struct {
	Started30d     int64   `json:"started_30d"`
	Completed30d   int64   `json:"completed_30d"`
	SuccessRatePct float64 `json:"success_rate_pct"`
	Crashes30d     int64   `json:"crashes_30d"`
	Updates30d     int64   `json:"updates_30d"`
}

type CADAnalyticsSummary struct {
	TotalLicenses    int64                    `json:"total_licenses"`
	ActiveLicenses   int64                    `json:"active_licenses"`
	UnsoldPool       int64                    `json:"unsold_pool"`
	TotalDevices     int64                    `json:"total_devices"`
	ActiveDevices    int64                    `json:"active_devices"` // last 30 days
	Engagement       CADEngagementSummary     `json:"engagement"`
	TrialCohorts     CADTrialCohortSummary    `json:"trial_cohorts"`
	DownloadHealth   CADDownloadHealthSummary `json:"download_health"`
	ByPlatform       CADPlatformBreakdown     `json:"by_platform"`
	EventsByPlatform CADPlatformBreakdown     `json:"events_by_platform"`
	ByVersion        []CADCount               `json:"by_version"`
	ByOS             []CADCount               `json:"by_os"`
	ByCountry        []CADCount               `json:"by_country"`        // unique installs per country (90d)
	DailyActive      []CADTimePoint           `json:"daily_active"`      // last 14 days
	DailyInstalls    []CADTimePoint           `json:"daily_installs"`    // last 14 days
	DailyActivations []CADTimePoint           `json:"daily_activations"` // last 14 days
	Funnel30d        []CADCount               `json:"funnel_30d"`        // unique installs by funnel stage (30d)
	SalesByRef       []CADCount               `json:"sales_by_ref"`      // sold CAD licenses grouped by ref/channel
}
