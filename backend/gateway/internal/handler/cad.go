package handler

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/coreasia/gateway/internal/config"
	"github.com/coreasia/gateway/internal/middleware"
	"github.com/coreasia/gateway/internal/model"
	"github.com/coreasia/gateway/internal/repository"
	"github.com/coreasia/gateway/internal/service"
	"github.com/coreasia/gateway/pkg/apperr"
	"github.com/coreasia/gateway/pkg/validate"
	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
)

// cadDownloadURL, cadWinDownloadURL, and cadAndroidDownloadURL are the public R2
// installer links emailed to buyers on purchase:
// - Desktop SKU (`cad`): macOS (.dmg) + Windows (.exe), 1 Mac + 1 Windows
// - Android SKU (`cad_android`): Android (.apk) only, 1 Android device
const (
	cadDownloadURL        = "https://assets.coreasia.id/CoreAsia-Download-Manager.dmg"
	cadWinDownloadURL     = "https://assets.coreasia.id/CoreAsia-Download-Manager-Setup.exe"
	cadAndroidDownloadURL = "https://assets.coreasia.id/CoreAsia-Download-Manager.apk"
	cadRecoverURL         = "https://coreasia.id/downloader/recover"
	cadFAQURL             = "https://coreasia.id/downloader/faq"
	cadSupportEmail       = "hello@coreasia.id"

	// Dormant Midtrans fallback checkout price (IDR normal price; 0 or unconfigured Midtrans = disabled).
	cadMidtransFallbackPriceIDR int64 = 299000
	cadMidtransFinishURL              = "https://coreasia.id/downloader/checkout?status=finish"
	cadMidtransWebhookPath            = "/api/cad/purchase/midtrans"
	cadMidtransProdWebhookURL         = "https://api.coreasia.id" + cadMidtransWebhookPath
)

// mounterDownloadURL — link unduhan yang diemail ke pembeli CoreAsia Mounter.
// DMG di R2 (assets.coreasia.id), sejajar dengan CAD (macOS-only).
const mounterDownloadURL = "https://assets.coreasia.id/CoreAsia-Mounter.dmg"

// Kode produk (kolom cad_licenses.product) + nama tampilan untuk email.
const (
	productCAD            = "cad"
	productCADAndroid     = "cad_android"
	productMounter        = "mounter"
	cadProductName        = "CoreAsia Download Manager"
	cadAndroidProductName = "CoreAsia Download Manager Android"
	mounterProductName    = "CoreAsia Mounter"
)

type cadProductProfile struct {
	name            string
	macURL          string
	winURL          string
	androidURL      string
	defaultPlatform string
	defaultLimit    int
	recoverURL      string
	faqURL          string
	signer          *service.CADKeySigner
}

func (p cadProductProfile) delivery(key, idempotencyKey string) service.LicenseDelivery {
	return service.LicenseDelivery{
		ProductName:        p.name,
		LicenseKey:         key,
		MacDownloadURL:     p.macURL,
		WinDownloadURL:     p.winURL,
		AndroidDownloadURL: p.androidURL,
		SupportEmail:       cadSupportEmail,
		RecoverURL:         p.recoverURL,
		FAQURL:             p.faqURL,
		IdempotencyKey:     idempotencyKey,
	}
}

// mayarVerifier independently confirms a Mayar transaction is genuinely PAID.
type mayarVerifier interface {
	VerifyTransactionPaid(ctx context.Context, transactionID string) (bool, error)
}

// licenseEmailer is the narrow email dependency for CADHandler so webhook and
// fulfillment flows can be unit-tested without hitting Resend.
type licenseEmailer interface {
	SendLicenseDelivery(ctx context.Context, toEmail string, d service.LicenseDelivery) error
}

// cadMidtransClient is the narrow subset of *service.MidtransService used by the
// dormant CAD Midtrans fallback checkout & webhook.
type cadMidtransClient interface {
	IsConfigured() bool
	CreateCADSnapTransaction(ctx context.Context, input service.CreateCADPaymentInput) (*service.CreatePaymentResult, error)
	VerifySignature(payload service.MidtransNotification) bool
	MapPaymentStatus(status *service.MidtransTransactionStatus) (paymentStatus string, shouldProvision bool)
}

// cadStore is the subset of *repository.CADRepo the handler depends on. Declared
// as an interface so handler logic (activate/deactivate/webhooks/admin) can be
// unit-tested with an in-memory stub, no live DB required.
type cadStore interface {
	FindAll(ctx context.Context) ([]model.CADLicense, error)
	FindByID(ctx context.Context, id uuid.UUID) (*model.CADLicense, error)
	FindByKey(ctx context.Context, key string) (*model.CADLicense, error)
	FindByOrderRef(ctx context.Context, orderRef string) (*model.CADLicense, error)
	Create(ctx context.Context, l *model.CADLicense) error
	CreateIfOrderRefAbsent(ctx context.Context, l *model.CADLicense) (*model.CADLicense, bool, error)
	Update(ctx context.Context, l *model.CADLicense) error
	UpdateAndRevokeIfNeeded(ctx context.Context, l *model.CADLicense) (int, error)
	RevokeLicenseAndInstallations(ctx context.Context, licenseID uuid.UUID, noteAppend string) (alreadyRevoked bool, devicesRevoked int, err error)
	Delete(ctx context.Context, id uuid.UUID) error
	ImportBatch(ctx context.Context, keys []string, tier string, createdBy *uuid.UUID) (int, error)
	AssignNextUnsoldLicense(ctx context.Context, email, orderRef, legacyOrderRef, holderName string) (*model.CADLicense, bool, error)
	FindInstallation(ctx context.Context, licenseID uuid.UUID, deviceHash string) (*model.CADInstallation, error)
	FindInstallationByID(ctx context.Context, licenseID, installID uuid.UUID) (*model.CADInstallation, error)
	FindActiveInstallationOther(ctx context.Context, licenseID uuid.UUID, deviceHash, platform string) (*model.CADInstallation, error)
	MigrateWindowsInstallation(ctx context.Context, licenseID, oldInstallID uuid.UUID, newDeviceHash string, appVersion, osVersion *string) (*model.CADInstallation, error)
	SetHolderName(ctx context.Context, licenseID uuid.UUID, name string) error
	RevokeInstallation(ctx context.Context, licenseID uuid.UUID, deviceHash string) (int, error)
	RevokeInstallationByID(ctx context.Context, id uuid.UUID) (int, error)
	SetLastTransfer(ctx context.Context, licenseID uuid.UUID) error
	CreateInstallation(ctx context.Context, i *model.CADInstallation) error
	TouchInstallation(ctx context.Context, id uuid.UUID, appVersion, osVersion *string) error
	TouchActiveInstallation(ctx context.Context, id uuid.UUID, appVersion, osVersion *string) (int64, error)
	ListInstallations(ctx context.Context, licenseID *uuid.UUID, platform *string, limit int) ([]model.CADInstallation, error)
	InsertEvent(ctx context.Context, e *model.CADTelemetryRequest, country *string) error
	Summary(ctx context.Context) (*model.CADAnalyticsSummary, error)
}

// auditLogger is the subset of *repository.AuditLogRepo the handler uses.
type auditLogger interface {
	LogAction(ctx context.Context, userID *uuid.UUID, userName *string, action, resource string, resourceID *string, description *string, ip string)
}

type CADHandler struct {
	repo                  cadStore
	auditLog              auditLogger
	email                 licenseEmailer
	signer                *service.CADKeySigner // CAD (Desktop & Android) server-side key generation; nil = disabled
	mounterSigner         *service.CADKeySigner // CoreAsia Mounter signer (keypair TERPISAH); nil = disabled
	mayarSecret           string
	mayar                 mayarVerifier // outbound callback-verifier (may be nil)
	mayarVerify           bool          // when true, REQUIRE callback verification before minting a key
	cadAndroidMayarProdID string        // optional: exact Mayar productId for standalone Android SKU
	gumroadToken          string        // shared secret in Gumroad Ping / Resource Subscription URL (?token=)
	gumroadSeller         string        // optional: expected seller_id
	cadAndroidGumroadSlug string        // Gumroad permalink slug for standalone Android SKU (default "cad-android")
	midtrans              cadMidtransClient
	midtransNotif         string
}

func NewCADHandler(repo *repository.CADRepo, auditLog *repository.AuditLogRepo, email *service.EmailService, signer *service.CADKeySigner, mounterSigner *service.CADKeySigner, payments config.PaymentsConfig, mayar mayarVerifier) *CADHandler {
	var mailer licenseEmailer
	if email != nil {
		mailer = email
	}
	var audit auditLogger
	if auditLog != nil {
		audit = auditLog
	}
	return &CADHandler{
		repo:                  repo,
		auditLog:              audit,
		email:                 mailer,
		signer:                signer,
		mounterSigner:         mounterSigner,
		mayarSecret:           payments.MayarWebhookToken,
		mayar:                 mayar,
		mayarVerify:           payments.MayarVerify,
		cadAndroidMayarProdID: strings.TrimSpace(payments.CADAndroidMayarProductID),
		gumroadToken:          payments.GumroadPingToken,
		gumroadSeller:         payments.GumroadSellerID,
		cadAndroidGumroadSlug: strings.TrimSpace(payments.CADAndroidGumroadPermalink),
	}
}

// SetMidtrans wires the dormant Midtrans fallback client without changing NewCADHandler's signature.
func (h *CADHandler) SetMidtrans(m cadMidtransClient, notificationURL string) {
	h.midtrans = m
	h.midtransNotif = strings.TrimSpace(notificationURL)
}

// resolveCADMidtransNotificationURL ensures CAD Snap transactions NEVER send the
// shared SaaS onboarding webhook (/api/onboarding/webhook) as X-Override-Notification.
// Precedence: explicit CAD_MIDTRANS_NOTIFICATION_URL → scheme+host derived from
// MIDTRANS_NOTIFICATION_URL + "/api/cad/purchase/midtrans" → prod default when
// isProduction=true → empty string in dev/sandbox.
func resolveCADMidtransNotificationURL(explicit, sharedMidtransNotif string, isProduction bool) string {
	if v := strings.TrimSpace(explicit); v != "" {
		return v
	}
	if shared := strings.TrimSpace(sharedMidtransNotif); shared != "" {
		if u, err := url.Parse(shared); err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != "" {
			return u.Scheme + "://" + u.Host + cadMidtransWebhookPath
		}
	}
	if isProduction {
		return cadMidtransProdWebhookURL
	}
	return ""
}

// truncateRunes safely trims s to at most max Unicode runes without splitting multi-byte UTF-8 sequences.
func truncateRunes(s string, max int) string {
	if max <= 0 || len(s) <= max {
		return s
	}
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	return string(runes[:max])
}

func (h *CADHandler) logAudit(ctx context.Context, userID *uuid.UUID, userName *string, action, resource string, resourceID, description *string, ip string) {
	if h.auditLog == nil {
		return
	}
	h.auditLog.LogAction(ctx, userID, userName, action, resource, resourceID, description, ip)
}

func (h *CADHandler) sendDelivery(ctx context.Context, toEmail string, d service.LicenseDelivery) (bool, error) {
	if h.email == nil {
		slog.Warn("email service nil — lewati pengiriman license key", "to", toEmail, "product", d.ProductName)
		return false, nil
	}
	if err := h.email.SendLicenseDelivery(ctx, toEmail, d); err != nil {
		return false, err
	}
	return true, nil
}

// productProfile memetakan kode produk → profil fulfillment (nama email, link
// unduhan, platform default, batas perangkat default, signer).
func (h *CADHandler) productProfile(code string) (cadProductProfile, bool) {
	switch code {
	case productMounter:
		return cadProductProfile{
			name:            mounterProductName,
			macURL:          mounterDownloadURL,
			winURL:          "",
			androidURL:      "",
			defaultPlatform: "macos",
			defaultLimit:    1,
			signer:          h.mounterSigner,
		}, true
	case productCADAndroid:
		return cadProductProfile{
			name:            cadAndroidProductName,
			macURL:          "",
			winURL:          "",
			androidURL:      cadAndroidDownloadURL,
			defaultPlatform: "android",
			defaultLimit:    1,
			recoverURL:      cadRecoverURL,
			faqURL:          cadFAQURL,
			signer:          h.signer,
		}, true
	case productCAD, "":
		return cadProductProfile{
			name:            cadProductName,
			macURL:          cadDownloadURL,
			winURL:          cadWinDownloadURL,
			androidURL:      "",
			defaultPlatform: "universal",
			defaultLimit:    2,
			recoverURL:      cadRecoverURL,
			faqURL:          cadFAQURL,
			signer:          h.signer,
		}, true
	default:
		return cadProductProfile{}, false
	}
}

// cadAllowedEvents whitelists telemetry events; unknown events are rejected.
var cadAllowedEvents = map[string]bool{
	"install": true, "app_open": true, "activate": true, "deactivate": true,
	"download_started": true, "download_completed": true,
	"format_selected": true, "update_applied": true, "crash": true,
	"trial_expired": true, "paywall_shown": true, "buy_click": true,
}

// ───────────────────────── Admin: licenses ─────────────────────────

func (h *CADHandler) List(c fiber.Ctx) error {
	items, err := h.repo.FindAll(c.Context())
	if err != nil {
		slog.Error("gagal list cad licenses", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	// Filter opsional per produk (?product=cad|cad_android|mounter); tanpa param = semua.
	product := strings.ToLower(strings.TrimSpace(c.Query("product")))
	resp := make([]model.CADLicenseResponse, 0, len(items))
	for i := range items {
		if product != "" && items[i].Product != product {
			continue
		}
		resp = append(resp, items[i].ToResponse())
	}
	return ok(c, resp)
}

func (h *CADHandler) GetByID(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return errResponse(c, apperr.NewBadRequest("ID tidak valid"))
	}
	lic, err := h.repo.FindByID(c.Context(), id)
	if err != nil {
		slog.Error("gagal cari cad license", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if lic == nil {
		return errResponse(c, apperr.NewNotFound("Lisensi"))
	}
	return ok(c, lic.ToResponse())
}

// CopyKey returns the full license key (copy-to-clipboard). Audit logged.
func (h *CADHandler) CopyKey(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return errResponse(c, apperr.NewBadRequest("ID tidak valid"))
	}
	lic, err := h.repo.FindByID(c.Context(), id)
	if err != nil {
		slog.Error("gagal cari cad license", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if lic == nil {
		return errResponse(c, apperr.NewNotFound("Lisensi"))
	}
	claims := middleware.GetClaims(c)
	desc := "Salin license key CAD"
	idStr := lic.ID.String()
	h.logAudit(c.Context(), &claims.UserID, &claims.FullName, "copy", "cad_licenses", &idStr, &desc, middleware.ClientIP(c))
	return ok(c, fiber.Map{"license_key": lic.LicenseKey})
}

func (h *CADHandler) Create(c fiber.Ctx) error {
	claims := middleware.GetClaims(c)
	var req model.CreateCADLicenseRequest
	if err := c.Bind().JSON(&req); err != nil {
		return errResponse(c, apperr.NewBadRequest("Format request tidak valid"))
	}
	if appErr := validate.Struct(&req); appErr != nil {
		return errResponse(c, appErr)
	}
	tier := req.Tier
	if tier == "" {
		tier = "lifetime"
	}
	product := strings.ToLower(strings.TrimSpace(req.Product))
	if product == "" {
		product = productCAD
	}
	prof, okProd := h.productProfile(product)
	if !okProd {
		return errResponse(c, apperr.NewBadRequest("Produk tidak dikenal (cad|cad_android|mounter)"))
	}
	limit := prof.defaultLimit
	if req.DeviceLimit != nil {
		limit = *req.DeviceLimit
	}
	lic := model.CADLicense{
		LicenseKey:  req.LicenseKey,
		Email:       req.Email,
		Tier:        tier,
		Status:      "active",
		Platform:    prof.defaultPlatform,
		Product:     product,
		OrderRef:    req.OrderRef,
		DeviceLimit: limit,
		Notes:       req.Notes,
		CreatedBy:   &claims.UserID,
	}
	if err := h.repo.Create(c.Context(), &lic); err != nil {
		slog.Error("gagal buat cad license", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	desc := "Tambah license CAD"
	idStr := lic.ID.String()
	h.logAudit(c.Context(), &claims.UserID, &claims.FullName, "create", "cad_licenses", &idStr, &desc, middleware.ClientIP(c))
	return created(c, lic.ToResponse())
}

// Generate mints NEW signed keys server-side (Ed25519) and stores them. Returns the
// full keys ONCE (admin copies them). Requires CAD_LICENSE_SIGNING_KEY configured.
func (h *CADHandler) Generate(c fiber.Ctx) error {
	claims := middleware.GetClaims(c)
	var req model.GenerateCADLicenseRequest
	if err := c.Bind().JSON(&req); err != nil {
		return errResponse(c, apperr.NewBadRequest("Format request tidak valid"))
	}
	if appErr := validate.Struct(&req); appErr != nil {
		return errResponse(c, appErr)
	}
	product := strings.ToLower(strings.TrimSpace(req.Product))
	if product == "" {
		product = productCAD
	}
	prof, okProd := h.productProfile(product)
	if !okProd {
		return errResponse(c, apperr.NewBadRequest("Produk tidak dikenal (cad|cad_android|mounter)"))
	}
	if prof.signer == nil {
		return errResponse(c, apperr.NewInternal(fmt.Errorf("signing key %s belum dikonfigurasi di server (set %s)", prof.name,
			map[string]string{
				productCAD:        "CAD_LICENSE_SIGNING_KEY",
				productCADAndroid: "CAD_LICENSE_SIGNING_KEY",
				productMounter:    "MOUNTER_LICENSE_SIGNING_KEY",
			}[product])))
	}
	tier := req.Tier
	if tier == "" {
		tier = "lifetime"
	}
	count := req.Count
	if count < 1 {
		count = 1
	}
	limit := prof.defaultLimit
	if req.DeviceLimit != nil {
		limit = *req.DeviceLimit
	}
	keys := make([]string, 0, count)
	emailed := 0
	for i := 0; i < count; i++ {
		key, err := prof.signer.Sign(req.Email, tier, 0) // exp=0 → lifetime
		if err != nil {
			slog.Error("gagal sign license key", "product", product, "error", err)
			return errResponse(c, apperr.NewInternal(err))
		}
		em := req.Email
		lic := model.CADLicense{
			LicenseKey:  key,
			Email:       &em,
			Tier:        tier,
			Status:      "active",
			Platform:    prof.defaultPlatform,
			Product:     product,
			DeviceLimit: limit,
			CreatedBy:   &claims.UserID,
		}
		if err := h.repo.Create(c.Context(), &lic); err != nil {
			slog.Error("gagal simpan license (generate)", "product", product, "error", err)
			return errResponse(c, apperr.NewInternal(err))
		}
		keys = append(keys, key)
		if req.SendEmail {
			sent, err := h.sendDelivery(c.Context(), req.Email, prof.delivery(key, "gen-"+lic.ID.String()))
			if err != nil {
				slog.Error("gagal kirim email license key (generate)", "email", req.Email, "error", err)
			} else if sent {
				emailed++
			}
		}
	}
	desc := fmt.Sprintf("Generate %d license %s untuk %s (emailed: %d)", len(keys), prof.name, req.Email, emailed)
	h.logAudit(c.Context(), &claims.UserID, &claims.FullName, "generate", "cad_licenses", nil, &desc, middleware.ClientIP(c))
	return ok(c, fiber.Map{"keys": keys, "count": len(keys), "emailed": emailed})
}

func (h *CADHandler) Update(c fiber.Ctx) error {
	claims := middleware.GetClaims(c)
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return errResponse(c, apperr.NewBadRequest("ID tidak valid"))
	}
	existing, err := h.repo.FindByID(c.Context(), id)
	if err != nil {
		slog.Error("gagal cari cad license", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if existing == nil {
		return errResponse(c, apperr.NewNotFound("Lisensi"))
	}
	var req model.UpdateCADLicenseRequest
	if err := c.Bind().JSON(&req); err != nil {
		return errResponse(c, apperr.NewBadRequest("Format request tidak valid"))
	}
	if req.Email != nil {
		existing.Email = req.Email
	}
	if req.Tier != nil {
		existing.Tier = *req.Tier
	}
	if req.Status != nil {
		existing.Status = *req.Status
	}
	if req.OrderRef != nil {
		existing.OrderRef = req.OrderRef
	}
	if req.DeviceLimit != nil {
		existing.DeviceLimit = *req.DeviceLimit
	}
	if req.Notes != nil {
		existing.Notes = req.Notes
	}
	// Single-transaction update + unconditional installation revocation whenever status == "revoked".
	revokedDevs, err := h.repo.UpdateAndRevokeIfNeeded(c.Context(), existing)
	if err != nil {
		slog.Error("gagal update cad license", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if existing.Status == "revoked" {
		existing.DeviceCount = 0
	}
	desc := "Update license CAD"
	if existing.Status == "revoked" {
		desc = fmt.Sprintf("Revoke license CAD (%d perangkat dicabut)", revokedDevs)
	}
	idStr := existing.ID.String()
	h.logAudit(c.Context(), &claims.UserID, &claims.FullName, "update", "cad_licenses", &idStr, &desc, middleware.ClientIP(c))
	return ok(c, existing.ToResponse())
}

func (h *CADHandler) Delete(c fiber.Ctx) error {
	claims := middleware.GetClaims(c)
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return errResponse(c, apperr.NewBadRequest("ID tidak valid"))
	}
	existing, err := h.repo.FindByID(c.Context(), id)
	if err != nil {
		slog.Error("gagal cari cad license", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if existing == nil {
		return errResponse(c, apperr.NewNotFound("Lisensi"))
	}
	if err := h.repo.Delete(c.Context(), id); err != nil {
		slog.Error("gagal hapus cad license", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	desc := "Hapus license CAD"
	idStr := existing.ID.String()
	h.logAudit(c.Context(), &claims.UserID, &claims.FullName, "delete", "cad_licenses", &idStr, &desc, middleware.ClientIP(c))
	return c.Status(fiber.StatusNoContent).Send(nil)
}

// Import bulk-inserts pre-generated CAD keys (skips duplicates).
func (h *CADHandler) Import(c fiber.Ctx) error {
	claims := middleware.GetClaims(c)
	var req model.ImportCADLicensesRequest
	if err := c.Bind().JSON(&req); err != nil {
		return errResponse(c, apperr.NewBadRequest("Format request tidak valid"))
	}
	if appErr := validate.Struct(&req); appErr != nil {
		return errResponse(c, appErr)
	}
	n, err := h.repo.ImportBatch(c.Context(), req.Keys, req.Tier, &claims.UserID)
	if err != nil {
		slog.Error("gagal import cad licenses", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	desc := fmt.Sprintf("Import %d license CAD", n)
	h.logAudit(c.Context(), &claims.UserID, &claims.FullName, "import", "cad_licenses", nil, &desc, middleware.ClientIP(c))
	return ok(c, fiber.Map{"imported": n, "submitted": len(req.Keys)})
}

// ───────────────────────── Admin: devices + analytics ─────────────────────────

func (h *CADHandler) ListDevices(c fiber.Ctx) error {
	var licenseID *uuid.UUID
	if q := c.Query("license_id"); q != "" {
		if id, err := uuid.Parse(q); err == nil {
			licenseID = &id
		}
	}
	var platform *string
	if p := strings.ToLower(strings.TrimSpace(c.Query("platform"))); p != "" {
		if p != "macos" && p != "windows" && p != "android" {
			return errResponse(c, apperr.NewBadRequest("Platform tidak valid (macos|windows|android)"))
		}
		platform = &p
	}
	items, err := h.repo.ListInstallations(c.Context(), licenseID, platform, 200)
	if err != nil {
		slog.Error("gagal list cad devices", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	return ok(c, items)
}

func (h *CADHandler) Analytics(c fiber.Ctx) error {
	s, err := h.repo.Summary(c.Context())
	if err != nil {
		slog.Error("gagal cad analytics", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	return ok(c, s)
}

// ───────────────────────── Public (app-facing) ─────────────────────────

func activateResponse(lic *model.CADLicense, installID uuid.UUID) fiber.Map {
	resp := fiber.Map{
		"status":     "active",
		"tier":       lic.Tier,
		"platform":   lic.Platform,
		"install_id": installID,
	}
	if lic.Email != nil && strings.TrimSpace(*lic.Email) != "" {
		resp["email"] = strings.TrimSpace(*lic.Email)
	}
	return resp
}

// isPre192Version reports whether an installation's app_version predates the
// Windows MachineGuid device_hash migration (v1.9.2). Compares semver numerically
// so "1.10.0" is never misclassified as < "1.9.2". Empty/nil returns true (legacy
// clients that omitted app_version); unparseable non-empty strings fail closed (false).
func isPre192Version(v *string) bool {
	if v == nil {
		return true
	}
	s := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(*v), "v"))
	if s == "" {
		return true
	}
	// Strip optional prerelease/build suffix (e.g. 1.9.1-beta)
	if idx := strings.IndexAny(s, "-+"); idx >= 0 {
		s = s[:idx]
	}
	parts := strings.Split(s, ".")
	if len(parts) < 2 || len(parts) > 3 {
		return false
	}
	nums := [3]int{}
	for i := 0; i < len(parts); i++ {
		n, err := strconv.Atoi(parts[i])
		if err != nil || n < 0 {
			return false
		}
		nums[i] = n
	}
	if nums[0] != 1 {
		return nums[0] < 1
	}
	if nums[1] != 9 {
		return nums[1] < 9
	}
	return nums[2] < 2
}

// licenseAllowsPlatform enforces strict SKU platform isolation:
// - `cad_android` (platform="android"): Android ONLY (rejects macos/windows).
// - `cad` Desktop (platform="universal", device_limit=2): macOS & Windows ONLY
//   (rejects android unless manually overridden with device_limit>=3).
// - `mounter` (platform="macos"): macOS ONLY.
func licenseAllowsPlatform(lic *model.CADLicense, platform string) bool {
	if lic.Platform == platform {
		return true
	}
	if lic.Platform == "universal" {
		if platform == "macos" || platform == "windows" {
			return true
		}
		if platform == "android" {
			return lic.DeviceLimit >= 3
		}
	}
	return false
}

// Activate binds a device to a license (device-locked online activation).
//
// Kebijakan SKU terpisah:
// - CAD Desktop (`cad`, platform="universal", device_limit=2): 1 Mac + 1 Windows.
// - CAD Android (`cad_android`, platform="android", device_limit=1): 1 perangkat Android.
// - Override manual (`universal` dengan device_limit>=3): 1 Mac + 1 Windows + 1 Android.
// Perangkat kedua pada platform yang SAMA ditolak 409 (user harus deaktivasi yang lama dulu).
func (h *CADHandler) Activate(c fiber.Ctx) error {
	var req model.CADActivateRequest
	if err := c.Bind().JSON(&req); err != nil {
		return errResponse(c, apperr.NewBadRequest("Format request tidak valid"))
	}
	if appErr := validate.Struct(&req); appErr != nil {
		return errResponse(c, appErr)
	}
	if req.Platform == "" {
		req.Platform = "macos"
	}
	lic, err := h.repo.FindByKey(c.Context(), req.LicenseKey)
	if err != nil {
		slog.Error("gagal cari license utk aktivasi", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if lic == nil || lic.Status != "active" {
		return errResponse(c, apperr.NewBadRequest("Lisensi tidak valid atau dinonaktifkan"))
	}
	if lic.ExpiresAt != nil && time.Now().After(*lic.ExpiresAt) {
		return errResponse(c, apperr.NewBadRequest("Lisensi sudah kedaluwarsa"))
	}
	if !licenseAllowsPlatform(lic, req.Platform) {
		if req.Platform == "android" && lic.Platform == "universal" {
			return errResponse(c, apperr.NewBadRequest(
				"Lisensi Desktop ini hanya mencakup macOS & Windows. Gunakan lisensi CoreAsia Download Manager Android untuk perangkat Android."))
		}
		if lic.Platform == "android" {
			return errResponse(c, apperr.NewBadRequest(
				fmt.Sprintf("Lisensi Android ini hanya berlaku di perangkat Android, tidak bisa dipakai di %s", req.Platform)))
		}
		return errResponse(c, apperr.NewBadRequest(
			fmt.Sprintf("Lisensi ini untuk %s, tidak bisa dipakai di %s", lic.Platform, req.Platform)))
	}
	if req.Email != "" && lic.Email != nil && *lic.Email != "" {
		if !strings.EqualFold(strings.TrimSpace(req.Email), strings.TrimSpace(*lic.Email)) {
			return errResponse(c, apperr.NewBadRequest(
				"Email tidak cocok dengan pemilik lisensi ini. Pakai email yang Anda gunakan saat membeli."))
		}
	}
	if req.Name != "" {
		if err := h.repo.SetHolderName(c.Context(), lic.ID, strings.TrimSpace(req.Name)); err != nil {
			slog.Warn("gagal simpan holder_name", "error", err) // non-fatal
		}
	}
	// Idempotent: same device already active → just refresh.
	if inst, err := h.repo.FindInstallation(c.Context(), lic.ID, req.DeviceHash); err != nil {
		return errResponse(c, apperr.NewInternal(err))
	} else if inst != nil && !inst.Revoked {
		_ = h.repo.TouchInstallation(c.Context(), inst.ID, req.AppVersion, req.OSVersion)
		return ok(c, activateResponse(lic, inst.ID))
	}
	// Slot PER-PLATFORM: hanya perangkat lain di platform yang SAMA yang memblokir.
	if other, err := h.repo.FindActiveInstallationOther(c.Context(), lic.ID, req.DeviceHash, req.Platform); err != nil {
		slog.Error("gagal cek perangkat aktif lain", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	} else if other != nil {
		// Transparent in-place Windows device_hash migration (v1.9.1 MAC -> v1.9.2 MachineGuid).
		// Requires proof of continuity: matching legacy MAC hash OR one-time pre-1.9.2 install_id.
		if req.Platform == "windows" && other.Platform == "windows" {
			prevHash := strings.TrimSpace(req.PreviousDeviceHash)
			prevMatch := prevHash != "" && len(prevHash) == len(other.DeviceHash) &&
				subtle.ConstantTimeCompare([]byte(prevHash), []byte(other.DeviceHash)) == 1
			idMatch := false
			if pid, parseErr := uuid.Parse(strings.TrimSpace(req.InstallID)); parseErr == nil &&
				pid == other.ID && isPre192Version(other.AppVersion) {
				idMatch = true
			}
			if prevMatch || idMatch {
				ni, mErr := h.repo.MigrateWindowsInstallation(c.Context(), lic.ID, other.ID, req.DeviceHash, req.AppVersion, req.OSVersion)
				if mErr != nil {
					slog.Error("gagal migrasi device_hash windows", "license_id", lic.ID, "error", mErr)
					return errResponse(c, apperr.NewInternal(mErr))
				}
				actor := "system"
				idStr := ni.ID.String()
				desc := fmt.Sprintf("Migrasi device_hash Windows dari instalasi %s ke %s (tanpa konsumsi kuota transfer)", other.ID, ni.ID)
				h.logAudit(c.Context(), nil, &actor, "migrate_device_hash", "cad_installations", &idStr, &desc, middleware.ClientIP(c))
				return ok(c, activateResponse(lic, ni.ID))
			}
		}
		devName := "Mac"
		switch req.Platform {
		case "windows":
			devName = "PC Windows"
		case "android":
			devName = "perangkat Android"
		}
		if lic.Platform == "android" || lic.Product == productCADAndroid {
			return errResponse(c, apperr.NewConflict(
				"Lisensi Android ini sudah aktif di perangkat Android lain. Buka CoreAsia di perangkat Android tersebut -> Settings -> License -> Deactivate, lalu aktifkan di sini."))
		}
		slotNote := ""
		if lic.Platform == "universal" {
			if lic.DeviceLimit >= 3 {
				slotNote = " (Slot Mac, Windows, dan Android terpisah.)"
			} else {
				slotNote = " (Slot Mac dan Windows terpisah.)"
			}
		}
		return errResponse(c, apperr.NewConflict(fmt.Sprintf(
			"Lisensi ini sudah aktif di %s lain. Buka CoreAsia di %s tersebut -> Settings -> License -> Deactivate, lalu aktifkan di sini.%s",
			devName, devName, slotNote)))
	}
	// No active device → bind. A previously-revoked row for this same device is
	// re-activated via TouchInstallation (which clears revoked).
	if inst, err := h.repo.FindInstallation(c.Context(), lic.ID, req.DeviceHash); err != nil {
		return errResponse(c, apperr.NewInternal(err))
	} else if inst != nil {
		_ = h.repo.TouchInstallation(c.Context(), inst.ID, req.AppVersion, req.OSVersion)
		return ok(c, activateResponse(lic, inst.ID))
	}
	ni := model.CADInstallation{LicenseID: &lic.ID, DeviceHash: req.DeviceHash, Platform: req.Platform, AppVersion: req.AppVersion, OSVersion: req.OSVersion}
	if err := h.repo.CreateInstallation(c.Context(), &ni); err != nil {
		slog.Error("gagal create installation", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	return ok(c, activateResponse(lic, ni.ID))
}

// Revalidate verifies an existing bound installation without allocating a new
// device slot and without EVER un-revoking a revoked installation. Returns HTTP
// 200 with structured {valid, reason?} so mobile clients cleanly distinguish
// authoritative revocation/expiry from transient network or 5xx errors.
func (h *CADHandler) Revalidate(c fiber.Ctx) error {
	var req model.CADRevalidateRequest
	if err := c.Bind().JSON(&req); err != nil {
		return errResponse(c, apperr.NewBadRequest("Format request tidak valid"))
	}
	if appErr := validate.Struct(&req); appErr != nil {
		return errResponse(c, appErr)
	}
	lic, err := h.repo.FindByKey(c.Context(), req.LicenseKey)
	if err != nil {
		slog.Error("gagal cari license utk revalidasi", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if lic == nil {
		return ok(c, fiber.Map{"valid": false, "reason": "unregistered"})
	}
	if lic.Status == "expired" || (lic.ExpiresAt != nil && time.Now().After(*lic.ExpiresAt)) {
		return ok(c, fiber.Map{"valid": false, "reason": "expired"})
	}
	if lic.Status != "active" {
		return ok(c, fiber.Map{"valid": false, "reason": "revoked"})
	}
	if req.Platform != "" && !licenseAllowsPlatform(lic, req.Platform) {
		return ok(c, fiber.Map{"valid": false, "reason": "revoked"})
	}
	inst, err := h.repo.FindInstallation(c.Context(), lic.ID, req.DeviceHash)
	if err != nil {
		slog.Error("gagal cari installation utk revalidasi", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if inst == nil {
		return ok(c, fiber.Map{"valid": false, "reason": "unregistered"})
	}
	if inst.Revoked {
		return ok(c, fiber.Map{"valid": false, "reason": "revoked"})
	}
	if req.Platform != "" && inst.Platform != "" && inst.Platform != req.Platform {
		return ok(c, fiber.Map{"valid": false, "reason": "unregistered"})
	}
	affected, err := h.repo.TouchActiveInstallation(c.Context(), inst.ID, req.AppVersion, req.OSVersion)
	if err != nil {
		slog.Error("gagal touch active installation utk revalidasi", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if affected == 0 {
		return ok(c, fiber.Map{"valid": false, "reason": "revoked"})
	}
	resp := activateResponse(lic, inst.ID)
	resp["valid"] = true
	return ok(c, resp)
}

// cadLicenseRateLimitKey builds a per-license_key rate-limit bucket key (hashed
// via SHA-256 so raw license keys are never kept in memory map keys or logs),
// falling back to the client IP bucket when the payload carries no license_key.
func cadLicenseRateLimitKey(c fiber.Ctx) string {
	var body struct {
		LicenseKey string `json:"license_key"`
	}
	if len(c.Body()) > 0 && json.Unmarshal(c.Body(), &body) == nil {
		if k := strings.TrimSpace(body.LicenseKey); k != "" {
			sum := sha256.Sum256([]byte(k))
			return "cad-key:" + hex.EncodeToString(sum[:16])
		}
	}
	return "cad-ip:" + middleware.ClientIPKey(c)
}

func inferCADPlatformFromOS(osVersion *string) *string {
	if osVersion == nil {
		return nil
	}
	low := strings.ToLower(strings.TrimSpace(*osVersion))
	if low == "" {
		return nil
	}
	var p string
	switch {
	case strings.HasPrefix(low, "android"):
		p = "android"
	case strings.HasPrefix(low, "windows"):
		p = "windows"
	case strings.HasPrefix(low, "macos") || strings.HasPrefix(low, "darwin"):
		p = "macos"
	default:
		return nil
	}
	return &p
}

// Deactivate releases the current device for a license (self-service transfer).
// Rate-limited to once / 30 days via license.last_transfer_at; admins can
// override without limit via DeviceDeactivate.
func (h *CADHandler) Deactivate(c fiber.Ctx) error {
	var req model.CADDeactivateRequest
	if err := c.Bind().JSON(&req); err != nil {
		return errResponse(c, apperr.NewBadRequest("Format request tidak valid"))
	}
	if appErr := validate.Struct(&req); appErr != nil {
		return errResponse(c, appErr)
	}
	lic, err := h.repo.FindByKey(c.Context(), req.LicenseKey)
	if err != nil {
		slog.Error("gagal cari license utk deaktivasi", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if lic == nil {
		return errResponse(c, apperr.NewBadRequest("Perangkat tidak ditemukan atau sudah nonaktif"))
	}
	inst, err := h.repo.FindInstallation(c.Context(), lic.ID, req.DeviceHash)
	if err != nil {
		return errResponse(c, apperr.NewInternal(err))
	}
	// Pre-migration Windows fallback: user upgraded to v1.9.2 and clicked Deactivate
	// before boot revalidation migrated their legacy MAC-derived device_hash row.
	if inst == nil || inst.Revoked {
		if prevHash := strings.TrimSpace(req.PreviousDeviceHash); prevHash != "" {
			cand, pErr := h.repo.FindInstallation(c.Context(), lic.ID, prevHash)
			if pErr != nil {
				return errResponse(c, apperr.NewInternal(pErr))
			}
			if cand != nil && !cand.Revoked && cand.Platform == "windows" {
				inst = cand
			}
		}
	}
	if inst == nil || inst.Revoked {
		if pid, parseErr := uuid.Parse(strings.TrimSpace(req.InstallID)); parseErr == nil {
			cand, iErr := h.repo.FindInstallationByID(c.Context(), lic.ID, pid)
			if iErr != nil {
				return errResponse(c, apperr.NewInternal(iErr))
			}
			if cand != nil && !cand.Revoked && cand.Platform == "windows" && isPre192Version(cand.AppVersion) {
				inst = cand
			}
		}
	}
	if inst == nil || inst.Revoked {
		return errResponse(c, apperr.NewBadRequest("Perangkat tidak ditemukan atau sudah nonaktif"))
	}
	// Rate-limit: self-service transfer allowed once / 30 days.
	if lic.LastTransferAt != nil {
		next := lic.LastTransferAt.Add(30 * 24 * time.Hour)
		if time.Now().Before(next) {
			return errResponse(c, apperr.NewTooManyRequests(
				fmt.Sprintf("Batas pindah perangkat tercapai. Coba lagi setelah %s atau hubungi support.", next.Format("2006-01-02"))))
		}
	}
	if _, err := h.repo.RevokeInstallation(c.Context(), lic.ID, inst.DeviceHash); err != nil {
		slog.Error("gagal deaktivasi perangkat", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if err := h.repo.SetLastTransfer(c.Context(), lic.ID); err != nil {
		slog.Error("gagal set last_transfer_at", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	return ok(c, fiber.Map{"ok": true})
}

// DeviceDeactivate is an admin override: revoke an installation by id, with no
// rate-limit and without touching last_transfer_at. Audit logged.
func (h *CADHandler) DeviceDeactivate(c fiber.Ctx) error {
	claims := middleware.GetClaims(c)
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return errResponse(c, apperr.NewBadRequest("ID tidak valid"))
	}
	n, err := h.repo.RevokeInstallationByID(c.Context(), id)
	if err != nil {
		slog.Error("gagal deaktivasi perangkat (admin)", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if n == 0 {
		return errResponse(c, apperr.NewNotFound("Perangkat"))
	}
	desc := "Deaktivasi perangkat CAD (admin override)"
	idStr := id.String()
	h.logAudit(c.Context(), &claims.UserID, &claims.FullName, "deactivate", "cad_installations", &idStr, &desc, middleware.ClientIP(c))
	return ok(c, fiber.Map{"ok": true})
}

// Telemetry ingests one pseudonymized event. NEVER stores URLs / download history / PII.
func (h *CADHandler) Telemetry(c fiber.Ctx) error {
	var req model.CADTelemetryRequest
	if err := c.Bind().JSON(&req); err != nil {
		return errResponse(c, apperr.NewBadRequest("Format request tidak valid"))
	}
	if appErr := validate.Struct(&req); appErr != nil {
		return errResponse(c, appErr)
	}
	if !cadAllowedEvents[req.EventType] {
		return errResponse(c, apperr.NewBadRequest("event_type tidak dikenal"))
	}
	if req.Platform == nil || strings.TrimSpace(*req.Platform) == "" {
		req.Platform = inferCADPlatformFromOS(req.OSVersion)
	}
	var country *string
	if cc := c.Get("CF-IPCountry"); len(cc) == 2 && cc != "XX" && cc != "T1" {
		country = &cc
	}
	if err := h.repo.InsertEvent(c.Context(), &req, country); err != nil {
		slog.Error("gagal insert telemetry", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	return ok(c, fiber.Map{"ok": true})
}

// ───────────────────────── Public (payment webhooks & dormant fallback) ─────────────────────────

// MayarWebhookPayload mirrors Mayar's webhook body for payment events.
type MayarWebhookPayload struct {
	Event string `json:"event"`
	Data  struct {
		ID            string          `json:"id"`
		Status        json.RawMessage `json:"status"`
		CustomerEmail string          `json:"customerEmail"`
		CustomerName  string          `json:"customerName"`
		Amount        int64           `json:"amount"`
		ProductID     string          `json:"productId"`
		ProductName   string          `json:"productName"`
	} `json:"data"`
}

func (h *CADHandler) resolveMayarProduct(p *MayarWebhookPayload) string {
	if h.cadAndroidMayarProdID != "" &&
		strings.EqualFold(strings.TrimSpace(p.Data.ProductID), strings.TrimSpace(h.cadAndroidMayarProdID)) {
		return productCADAndroid
	}
	if strings.Contains(strings.ToLower(strings.TrimSpace(p.Data.ProductName)), "android") {
		return productCADAndroid
	}
	return productCAD
}

func (p *MayarWebhookPayload) statusString() string {
	raw := strings.TrimSpace(string(p.Data.Status))
	if raw == "" || raw == "null" {
		return ""
	}
	raw = strings.Trim(raw, `"`)
	return strings.ToLower(strings.TrimSpace(raw))
}

func parseMayarWebhook(body []byte) (*MayarWebhookPayload, error) {
	var p MayarWebhookPayload
	if err := json.Unmarshal(body, &p); err != nil {
		return nil, err
	}
	return &p, nil
}

func mayarIsPaid(p *MayarWebhookPayload) bool {
	if !strings.EqualFold(p.Event, "payment.received") {
		return false
	}
	s := p.statusString()
	return s == "" || s == "success" || s == "paid" || s == "settled" || s == "settlement" || s == "true"
}

// PurchaseWebhookMayar handles Mayar payment webhooks: on a verified "paid"
// event it fulfills either:
// - Standalone Android (`cad_android`): on-demand Ed25519 mint (platform="android",
//   device_limit=1), NEVER consuming the Desktop `cad` unsold pool, and emails
//   the Android (.apk) download link only.
// - Desktop (`cad`): claims the next unsold Desktop pool key (fallback mint if
//   pool exhausted) and emails macOS (.dmg) + Windows (.exe) links.
func (h *CADHandler) PurchaseWebhookMayar(c fiber.Ctx) error {
	if !h.verifyMayar(c) {
		slog.Warn("mayar webhook token tidak valid", "ip", middleware.ClientIP(c))
		return errResponse(c, apperr.NewUnauthorized("Token webhook tidak valid"))
	}

	payload, err := parseMayarWebhook(c.Body())
	if err != nil {
		slog.Warn("mayar webhook payload tidak valid", "error", err)
		return errResponse(c, apperr.NewBadRequest("Payload webhook Mayar tidak valid"))
	}

	if !mayarIsPaid(payload) {
		return ok(c, fiber.Map{"received": true, "ignored": true})
	}

	email := strings.TrimSpace(payload.Data.CustomerEmail)
	txnID := strings.TrimSpace(payload.Data.ID)
	holderName := strings.TrimSpace(payload.Data.CustomerName)
	if email == "" || txnID == "" {
		slog.Error("mayar webhook paid tapi email/order id kosong", "txn_id", txnID, "has_email", email != "")
		return ok(c, fiber.Map{"received": true, "ignored": true})
	}

	// CRITICAL: callbackVerified MUST receive raw txnID (NO "mayar:" prefix),
	// because Mayar's GET /transactions API matches against raw transaction IDs.
	verified, transientErr := h.callbackVerifyStatus(c.Context(), txnID, email)
	if transientErr {
		return errResponse(c, apperr.NewServiceUnavailable("Verifikasi pembayaran sedang tidak tersedia, silakan coba lagi"))
	}
	if !verified {
		return ok(c, fiber.Map{"received": true, "verified": false})
	}

	orderRef := "mayar:" + txnID
	product := h.resolveMayarProduct(payload)
	prof, _ := h.productProfile(product)

	var (
		lic     *model.CADLicense
		created bool
	)

	if product == productCADAndroid {
		if existing, fErr := h.repo.FindByOrderRef(c.Context(), orderRef); fErr == nil && existing != nil {
			slog.Info("webhook Mayar Android duplikat — license sudah terbit sebelumnya",
				"order_ref", orderRef, "license_id", existing.ID)
			return ok(c, fiber.Map{"received": true, "fulfilled": true, "emailed": false, "duplicate": true})
		}
		if prof.signer == nil {
			slog.Error("mayar webhook cad_android: signer nonaktif — pembelian tidak bisa dipenuhi otomatis",
				"order_ref", orderRef, "email", email, "amount", payload.Data.Amount)
			return ok(c, fiber.Map{"received": true, "fulfilled": false, "reason": "signer disabled"})
		}
		key, sErr := prof.signer.Sign(email, "lifetime", 0)
		if sErr != nil {
			slog.Error("mayar cad_android: gagal sign key", "order_ref", orderRef, "error", sErr)
			return errResponse(c, apperr.NewInternal(sErr))
		}
		em, ref := email, orderRef
		notes := "channel=mayar-android"
		var holderPtr *string
		if holderName != "" {
			hn := truncateRunes(holderName, 120)
			holderPtr = &hn
		}
		candidate := &model.CADLicense{
			LicenseKey:  key,
			Email:       &em,
			HolderName:  holderPtr,
			Tier:        "lifetime",
			Status:      "active",
			Platform:    prof.defaultPlatform,
			Product:     productCADAndroid,
			OrderRef:    &ref,
			DeviceLimit: prof.defaultLimit,
			Notes:       &notes,
		}
		lic, created, err = h.repo.CreateIfOrderRefAbsent(c.Context(), candidate)
		if err != nil {
			slog.Error("mayar cad_android: gagal simpan license", "order_ref", orderRef, "error", err)
			return errResponse(c, apperr.NewInternal(err))
		}
	} else {
		lic, created, err = h.repo.AssignNextUnsoldLicense(c.Context(), email, orderRef, txnID, holderName)
		if err != nil {
			slog.Error("gagal assign license CAD utk pembelian", "order_ref", orderRef, "error", err)
			return errResponse(c, apperr.NewInternal(err))
		}

		// Pool-exhaustion fallback: mint a Desktop CAD key on-demand when signer is configured.
		if lic == nil {
			if prof.signer == nil {
				slog.Error("STOK LICENSE KEY CAD HABIS & signer nonaktif — pembelian tidak bisa dipenuhi otomatis",
					"order_ref", orderRef, "email", email, "amount", payload.Data.Amount)
				return ok(c, fiber.Map{"received": true, "fulfilled": false})
			}
			key, sErr := prof.signer.Sign(email, "lifetime", 0)
			if sErr != nil {
				slog.Error("mayar fallback: gagal sign key", "order_ref", orderRef, "error", sErr)
				return errResponse(c, apperr.NewInternal(sErr))
			}
			em, ref := email, orderRef
			notes := "channel=mayar-id fallback=mint"
			var holderPtr *string
			if holderName != "" {
				hn := truncateRunes(holderName, 120)
				holderPtr = &hn
			}
			candidate := &model.CADLicense{
				LicenseKey:  key,
				Email:       &em,
				HolderName:  holderPtr,
				Tier:        "lifetime",
				Status:      "active",
				Platform:    prof.defaultPlatform,
				Product:     productCAD,
				OrderRef:    &ref,
				DeviceLimit: prof.defaultLimit,
				Notes:       &notes,
			}
			lic, created, err = h.repo.CreateIfOrderRefAbsent(c.Context(), candidate)
			if err != nil {
				slog.Error("mayar fallback: gagal simpan license", "order_ref", orderRef, "error", err)
				return errResponse(c, apperr.NewInternal(err))
			}
			if created {
				slog.Warn("STOK POOL MAYAR HABIS — fallback mint key baru sukses", "order_ref", orderRef, "license_id", lic.ID)
			}
		}
	}

	if !created {
		slog.Info("webhook Mayar duplikat — license sudah terbit sebelumnya, email tidak dikirim ulang",
			"product", product, "order_ref", orderRef, "license_id", lic.ID)
		return ok(c, fiber.Map{"received": true, "fulfilled": true, "emailed": false, "duplicate": true})
	}

	emailed, err := h.sendDelivery(c.Context(), email, prof.delivery(lic.LicenseKey, orderRef))
	if err != nil {
		slog.Error("gagal kirim email license key CAD", "product", product, "order_ref", orderRef, "email", email, "error", err)
		return ok(c, fiber.Map{"received": true, "fulfilled": true, "emailed": false})
	}

	slog.Info("license key CAD terkirim", "product", product, "order_ref", orderRef, "email", email, "license_id", lic.ID, "emailed", emailed)
	return ok(c, fiber.Map{"received": true, "fulfilled": true, "emailed": emailed})
}

// callbackVerified preserves the boolean helper tested by TestCallbackVerifiedGating.
func (h *CADHandler) callbackVerified(ctx context.Context, txnID, email string) bool {
	ok, _ := h.callbackVerifyStatus(ctx, txnID, email)
	return ok
}

// callbackVerifyStatus distinguishes transient Mayar API errors (transient=true -> 503
// so Mayar retries) from confirmed unpaid / missing-client failures (transient=false -> 200).
func (h *CADHandler) callbackVerifyStatus(ctx context.Context, txnID, email string) (verified bool, transientErr bool) {
	if !h.mayarVerify {
		return true, false
	}
	if h.mayar == nil {
		slog.Error("MAYAR_VERIFY aktif tapi MayarClient tidak tersedia — tolak (fail closed)", "txn_id", txnID)
		return false, false
	}
	paid, err := h.mayar.VerifyTransactionPaid(ctx, txnID)
	if err != nil {
		slog.Error("verifikasi callback Mayar gagal (error sementara) — tolak (tidak assign key)", "txn_id", txnID, "error", err)
		return false, true
	}
	if !paid {
		slog.Warn("verifikasi callback Mayar: transaksi TIDAK lunas — tolak (kemungkinan webhook palsu)", "txn_id", txnID, "email", email)
		return false, false
	}
	slog.Info("verifikasi callback Mayar lolos", "txn_id", txnID)
	return true, false
}

func (h *CADHandler) verifyMayar(c fiber.Ctx) bool {
	secret := strings.TrimSpace(h.mayarSecret)
	if secret == "" {
		slog.Warn("MAYAR_WEBHOOK_TOKEN belum dikonfigurasi — webhook ditolak (fail closed)")
		return false
	}
	got := strings.TrimSpace(c.Get("X-Webhook-Token"))
	if got == "" {
		got = strings.TrimSpace(strings.TrimPrefix(c.Get("Authorization"), "Bearer "))
	}
	if got == "" {
		return false
	}
	return len(got) == len(secret) && subtle.ConstantTimeCompare([]byte(got), []byte(secret)) == 1
}

// PurchaseWebhookGumroad handles BOTH Gumroad Settings Ping (initial `sale`) AND
// Gumroad Resource Subscriptions (`refund`, `dispute`, `dispute_won`).
//
// Security: constant-time shared token (?token=) + optional seller_id check
// enforced BEFORE any event branching.
// Multi-product safe: isolates CAD (`coreasia-download-manager`) and Mounter
// (`mounter`); unknown products are cleanly acked without DB writes.
func (h *CADHandler) PurchaseWebhookGumroad(c fiber.Ctx) error {
	want := strings.TrimSpace(h.gumroadToken)
	if want == "" {
		slog.Warn("GUMROAD_PING_TOKEN belum dikonfigurasi — webhook ditolak (fail closed)")
		return errResponse(c, apperr.NewUnauthorized("Webhook belum dikonfigurasi"))
	}
	got := strings.TrimSpace(c.Query("token"))
	if len(got) != len(want) || subtle.ConstantTimeCompare([]byte(got), []byte(want)) != 1 {
		slog.Warn("gumroad webhook token tidak valid", "ip", middleware.ClientIP(c))
		return errResponse(c, apperr.NewUnauthorized("Token webhook tidak valid"))
	}
	// Verify seller_id BEFORE any refund/test/purchase branching.
	if h.gumroadSeller != "" &&
		!strings.EqualFold(strings.TrimSpace(c.FormValue("seller_id")), strings.TrimSpace(h.gumroadSeller)) {
		slog.Warn("gumroad webhook seller_id tidak cocok", "ip", middleware.ClientIP(c))
		return errResponse(c, apperr.NewUnauthorized("seller_id tidak cocok"))
	}
	// Ignore Gumroad "Send test ping" so test traffic never pollutes production DB.
	if strings.EqualFold(strings.TrimSpace(c.FormValue("test")), "true") {
		return ok(c, fiber.Map{"received": true, "ignored": "test"})
	}

	resourceName := strings.ToLower(strings.TrimSpace(c.FormValue("resource_name")))
	isRefunded := strings.EqualFold(strings.TrimSpace(c.FormValue("refunded")), "true")
	isDisputed := strings.EqualFold(strings.TrimSpace(c.FormValue("disputed")), "true")
	isDisputeWon := strings.EqualFold(strings.TrimSpace(c.FormValue("dispute_won")), "true")
	isChargebacked := strings.EqualFold(strings.TrimSpace(c.FormValue("chargebacked")), "true")

	// 1) Dispute won: log for manual Console review; NEVER revoke and NEVER fall through to mint!
	if resourceName == "dispute_won" || (isDisputed && isDisputeWon && !isRefunded && !isChargebacked) {
		slog.Info("gumroad dispute won — tinjau re-aktivasi manual di console", "sale_id", gumroadSaleID(c))
		return ok(c, fiber.Map{"received": true, "ignored": "dispute_won"})
	}

	// 2) Refund / dispute / chargeback auto-revoke (works via resource_name OR boolean flags; never requires email).
	if resourceName == "refund" || resourceName == "dispute" || resourceName == "dispute_lost" ||
		isRefunded || isDisputed || isChargebacked {
		return h.handleGumroadRevoke(c, resourceName, isRefunded, isDisputed, isChargebacked)
	}

	// 3) Reject any other non-sale resource_name (e.g. cancellation, subscription_*) so it NEVER mints.
	if resourceName != "" && resourceName != "sale" {
		return ok(c, fiber.Map{"received": true, "ignored": "unsupported_resource", "resource_name": resourceName})
	}

	email := strings.TrimSpace(c.FormValue("email"))
	saleID := gumroadSaleID(c)
	if email == "" || saleID == "" {
		slog.Error("gumroad webhook tanpa email/sale_id", "has_email", email != "", "sale_id", saleID)
		return ok(c, fiber.Map{"received": true, "ignored": "no email/sale_id"})
	}

	product := h.resolveGumroadProduct(c)
	prof, okProd := h.productProfile(product)
	if !okProd {
		slog.Warn("gumroad webhook: produk tidak dikenal — di-ack tanpa terbit key",
			"permalink", c.FormValue("permalink"), "product_permalink", c.FormValue("product_permalink"),
			"product_id", c.FormValue("product_id"), "sale_id", saleID)
		return ok(c, fiber.Map{"received": true, "ignored": "unknown product"})
	}
	orderRef := "gumroad:" + saleID

	if existing, err := h.repo.FindByOrderRef(c.Context(), orderRef); err == nil && existing != nil {
		slog.Info("gumroad webhook duplikat — key sudah terbit", "order_ref", orderRef)
		return ok(c, fiber.Map{"received": true, "fulfilled": true, "duplicate": true})
	}

	if prof.signer == nil {
		slog.Error("gumroad webhook: signer nonaktif — perlu terbit manual",
			"product", product, "order_ref", orderRef, "email", email)
		return ok(c, fiber.Map{"received": true, "fulfilled": false, "reason": "signer disabled"})
	}
	key, err := prof.signer.Sign(email, "lifetime", 0)
	if err != nil {
		slog.Error("gumroad webhook: gagal sign key", "product", product, "order_ref", orderRef, "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	em, ref := email, orderRef
	var holderPtr *string
	if fn := truncateRunes(strings.TrimSpace(c.FormValue("full_name")), 120); fn != "" {
		holderPtr = &fn
	}
	lic := &model.CADLicense{
		LicenseKey:  key,
		Email:       &em,
		HolderName:  holderPtr,
		Tier:        "lifetime",
		Status:      "active",
		Platform:    prof.defaultPlatform,
		Product:     product,
		DeviceLimit: prof.defaultLimit,
		OrderRef:    &ref,
		Notes:       extractGumroadAttribution(c),
	}
	saved, created, err := h.repo.CreateIfOrderRefAbsent(c.Context(), lic)
	if err != nil {
		slog.Error("gumroad webhook: gagal simpan license", "product", product, "order_ref", orderRef, "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if !created {
		slog.Info("gumroad webhook duplikat (race) — key sudah terbit", "order_ref", orderRef)
		return ok(c, fiber.Map{"received": true, "fulfilled": true, "duplicate": true})
	}

	emailed, err := h.sendDelivery(c.Context(), email, prof.delivery(saved.LicenseKey, orderRef))
	if err != nil {
		slog.Error("gumroad webhook: key terbit tapi email GAGAL", "product", product, "order_ref", orderRef, "email", email, "error", err)
		return ok(c, fiber.Map{"received": true, "fulfilled": true, "emailed": false})
	}
	slog.Info("gumroad: license key terbit & terkirim", "product", product, "order_ref", orderRef, "email", email, "license_id", saved.ID, "emailed", emailed)
	return ok(c, fiber.Map{"received": true, "fulfilled": true, "emailed": emailed})
}

func (h *CADHandler) handleGumroadRevoke(c fiber.Ctx, resourceName string, isRefunded, isDisputed, isChargebacked bool) error {
	// Partial-refund guard: when Gumroad reports a pure refund with remaining
	// refundable cents > 0 (goodwill discount, not full refund), do NOT kill a valid license.
	isPureRefund := (resourceName == "refund" || isRefunded) &&
		resourceName != "dispute" && resourceName != "dispute_lost" && !isDisputed && !isChargebacked
	if isPureRefund {
		if remStr := strings.TrimSpace(c.FormValue("amount_refundable_in_cents")); remStr != "" {
			if rem, err := strconv.Atoi(remStr); err == nil && rem > 0 {
				slog.Warn("gumroad partial refund — tidak auto-revoke; tinjau manual di console",
					"sale_id", gumroadSaleID(c), "amount_refundable_in_cents", rem)
				return ok(c, fiber.Map{"received": true, "ignored": "partial_refund"})
			}
		}
	}

	saleID := gumroadSaleID(c)
	if saleID == "" {
		slog.Warn("gumroad revoke webhook tanpa sale_id")
		return ok(c, fiber.Map{"received": true, "revoked": false, "reason": "no sale_id"})
	}

	rawSlug := strings.TrimSpace(c.FormValue("permalink"))
	if rawSlug == "" {
		rawSlug = strings.TrimSpace(c.FormValue("product_permalink"))
	}
	product := h.resolveGumroadProduct(c)
	if _, okProd := h.productProfile(product); !okProd {
		slog.Warn("gumroad revoke webhook: produk tidak dikenal — di-ack tanpa ubah DB",
			"permalink", rawSlug, "sale_id", saleID)
		return ok(c, fiber.Map{"received": true, "ignored": "unknown product"})
	}

	orderRef := "gumroad:" + saleID
	lic, err := h.repo.FindByOrderRef(c.Context(), orderRef)
	if err != nil {
		slog.Error("gumroad revoke: gagal cari license", "order_ref", orderRef, "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if lic == nil {
		slog.Info("gumroad revoke: license tidak ditemukan untuk order_ref", "order_ref", orderRef)
		return ok(c, fiber.Map{"received": true, "revoked": false, "reason": "not found"})
	}
	if rawSlug != "" && lic.Product != product {
		slog.Warn("gumroad revoke: produk permalink tidak cocok dgn baris DB — diabaikan",
			"order_ref", orderRef, "webhook_product", product, "db_product", lic.Product)
		return ok(c, fiber.Map{"received": true, "ignored": "product mismatch"})
	}

	reason := "refund"
	if isChargebacked || resourceName == "dispute_lost" {
		reason = "chargeback"
	} else if isDisputed || resourceName == "dispute" {
		reason = "dispute"
	}

	alreadyRevoked, devCount, err := h.repo.RevokeLicenseAndInstallations(c.Context(), lic.ID, "auto_revoked="+reason)
	if err != nil {
		slog.Error("gumroad revoke: gagal cabut license", "order_ref", orderRef, "license_id", lic.ID, "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if alreadyRevoked && devCount == 0 {
		return ok(c, fiber.Map{"received": true, "revoked": true, "already_revoked": true})
	}

	actor := "gumroad-webhook"
	idStr := lic.ID.String()
	desc := fmt.Sprintf("Auto-revoke %s (%s) karena Gumroad %s; %d perangkat dicabut", lic.Product, orderRef, reason, devCount)
	h.logAudit(c.Context(), nil, &actor, "auto_revoke", "cad_licenses", &idStr, &desc, middleware.ClientIP(c))
	slog.Info("gumroad auto-revoke selesai", "product", lic.Product, "order_ref", orderRef, "reason", reason, "devices_revoked", devCount)
	return ok(c, fiber.Map{"received": true, "revoked": true, "devices_revoked": devCount})
}

// CreateMidtransCheckout creates a dormant fallback Midtrans Snap checkout session
// for CoreAsia Download Manager (activated <1h if Gumroad restricts).
func (h *CADHandler) CreateMidtransCheckout(c fiber.Ctx) error {
	if h.midtrans == nil || !h.midtrans.IsConfigured() {
		return errResponse(c, apperr.NewServiceUnavailable("Checkout Midtrans belum diaktifkan"))
	}
	if h.signer == nil {
		return errResponse(c, apperr.NewServiceUnavailable("Penerbit lisensi sementara tidak tersedia"))
	}
	var req model.CADMidtransCheckoutRequest
	if err := c.Bind().JSON(&req); err != nil {
		return errResponse(c, apperr.NewBadRequest("Format request tidak valid"))
	}
	if appErr := validate.Struct(&req); appErr != nil {
		return errResponse(c, appErr)
	}
	orderID := "cad-" + uuid.NewString()
	res, err := h.midtrans.CreateCADSnapTransaction(c.Context(), service.CreateCADPaymentInput{
		OrderID:       orderID,
		CustomerName:  strings.TrimSpace(req.Name),
		CustomerEmail: strings.TrimSpace(req.Email),
		Amount:        cadMidtransFallbackPriceIDR,
		Ref:           sanitizeAttrToken(req.Ref),
		FinishURL:     cadMidtransFinishURL,
		Notification:  h.midtransNotif,
	})
	if err != nil {
		slog.Error("gagal buat checkout Midtrans CAD", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	return ok(c, fiber.Map{
		"order_id":     res.Reference,
		"token":        res.Token,
		"checkout_url": res.CheckoutURL,
		"amount_idr":   cadMidtransFallbackPriceIDR,
	})
}

// PurchaseWebhookMidtrans handles Midtrans Snap payment notifications for the
// dormant CAD fallback checkout. Verifies SHA-512 signature_key, handles settlement
// (idempotent mint via order_ref="midtrans:<order_id>") and refund/chargeback auto-revoke.
func (h *CADHandler) PurchaseWebhookMidtrans(c fiber.Ctx) error {
	if h.midtrans == nil || !h.midtrans.IsConfigured() {
		return errResponse(c, apperr.NewServiceUnavailable("Webhook Midtrans belum dikonfigurasi"))
	}
	var notif service.MidtransNotification
	if err := c.Bind().JSON(&notif); err != nil {
		return errResponse(c, apperr.NewBadRequest("Payload Midtrans tidak valid"))
	}
	if !h.midtrans.VerifySignature(notif) {
		slog.Warn("midtrans cad webhook signature tidak valid", "order_id", notif.OrderID, "ip", middleware.ClientIP(c))
		return errResponse(c, apperr.NewUnauthorized("Signature Midtrans tidak valid"))
	}
	orderID := strings.TrimSpace(notif.OrderID)
	if orderID == "" {
		return ok(c, fiber.Map{"received": true, "ignored": "empty order_id"})
	}
	// Cross-product isolation: shared MIDTRANS_SERVER_KEY also signs SaaS onboarding
	// orders ("reg-<uuid>"). Only "cad-" orders belong to this webhook.
	if !strings.HasPrefix(orderID, "cad-") {
		slog.Info("midtrans cad webhook: order_id bukan prefix cad- — diabaikan", "order_id", orderID)
		return ok(c, fiber.Map{"received": true, "ignored": "non_cad_order"})
	}
	orderRef := "midtrans:" + orderID

	paymentStatus, shouldProvision := h.midtrans.MapPaymentStatus(&service.MidtransTransactionStatus{
		OrderID:           notif.OrderID,
		TransactionStatus: notif.TransactionStatus,
		FraudStatus:       notif.FraudStatus,
	})

	if paymentStatus == "refunded" {
		lic, err := h.repo.FindByOrderRef(c.Context(), orderRef)
		if err != nil {
			slog.Error("midtrans cad revoke: gagal cari license", "order_ref", orderRef, "error", err)
			return errResponse(c, apperr.NewInternal(err))
		}
		if lic == nil {
			return ok(c, fiber.Map{"received": true, "revoked": false, "reason": "not found"})
		}
		already, devCount, err := h.repo.RevokeLicenseAndInstallations(c.Context(), lic.ID, "auto_revoked=midtrans-"+strings.ToLower(strings.TrimSpace(notif.TransactionStatus)))
		if err != nil {
			slog.Error("midtrans cad revoke: gagal cabut license", "order_ref", orderRef, "error", err)
			return errResponse(c, apperr.NewInternal(err))
		}
		if already && devCount == 0 {
			return ok(c, fiber.Map{"received": true, "revoked": true, "already_revoked": true})
		}
		actor := "midtrans-webhook"
		idStr := lic.ID.String()
		desc := fmt.Sprintf("Auto-revoke CAD (%s) karena Midtrans %s; %d perangkat dicabut", orderRef, notif.TransactionStatus, devCount)
		h.logAudit(c.Context(), nil, &actor, "auto_revoke", "cad_licenses", &idStr, &desc, middleware.ClientIP(c))
		return ok(c, fiber.Map{"received": true, "revoked": true, "devices_revoked": devCount})
	}

	if !shouldProvision {
		return ok(c, fiber.Map{"received": true, "ignored": paymentStatus})
	}

	email := strings.TrimSpace(notif.CustomField1)
	if email == "" || !strings.Contains(email, "@") {
		slog.Error("midtrans cad webhook paid tapi email (custom_field1) kosong/tidak valid", "order_ref", orderRef)
		return ok(c, fiber.Map{"received": true, "ignored": "invalid email"})
	}

	if existing, err := h.repo.FindByOrderRef(c.Context(), orderRef); err == nil && existing != nil {
		return ok(c, fiber.Map{"received": true, "fulfilled": true, "duplicate": true})
	}

	if h.signer == nil {
		slog.Error("midtrans cad webhook: signer nonaktif", "order_ref", orderRef, "email", email)
		return ok(c, fiber.Map{"received": true, "fulfilled": false, "reason": "signer disabled"})
	}
	key, err := h.signer.Sign(email, "lifetime", 0)
	if err != nil {
		slog.Error("midtrans cad webhook: gagal sign key", "order_ref", orderRef, "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}

	em, ref := email, orderRef
	var holderPtr *string
	if hn := truncateRunes(strings.TrimSpace(notif.CustomField2), 120); hn != "" {
		holderPtr = &hn
	}
	note := "channel=midtrans-fallback"
	if refTok := sanitizeAttrToken(notif.CustomField3); refTok != "" {
		note = "ref=" + refTok + " " + note
	}
	prof, _ := h.productProfile(productCAD)
	saved, created, err := h.repo.CreateIfOrderRefAbsent(c.Context(), &model.CADLicense{
		LicenseKey:  key,
		Email:       &em,
		HolderName:  holderPtr,
		Tier:        "lifetime",
		Status:      "active",
		Platform:    prof.defaultPlatform,
		Product:     productCAD,
		OrderRef:    &ref,
		DeviceLimit: prof.defaultLimit,
		Notes:       &note,
	})
	if err != nil {
		slog.Error("midtrans cad webhook: gagal simpan license", "order_ref", orderRef, "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	if !created {
		return ok(c, fiber.Map{"received": true, "fulfilled": true, "duplicate": true})
	}

	emailed, err := h.sendDelivery(c.Context(), email, prof.delivery(saved.LicenseKey, orderRef))
	if err != nil {
		slog.Error("midtrans cad webhook: key terbit tapi email GAGAL", "order_ref", orderRef, "email", email, "error", err)
		return ok(c, fiber.Map{"received": true, "fulfilled": true, "emailed": false})
	}
	return ok(c, fiber.Map{"received": true, "fulfilled": true, "emailed": emailed})
}

func gumroadSaleID(c fiber.Ctx) string {
	saleID := strings.TrimSpace(c.FormValue("sale_id"))
	if saleID == "" {
		saleID = strings.TrimSpace(c.FormValue("order_number"))
	}
	return saleID
}

// extractGumroadAttribution reads `?ref=` / UTM / host-only referrer from a Gumroad
// Ping payload, sanitizing every token to [A-Za-z0-9._-] (max 64 chars/token, 255 total).
func extractGumroadAttribution(c fiber.Ctx) *string {
	var urlParamsJSON map[string]any
	if rawJSON := strings.TrimSpace(c.FormValue("url_params")); strings.HasPrefix(rawJSON, "{") {
		_ = json.Unmarshal([]byte(rawJSON), &urlParamsJSON)
	}
	fromParams := func(key string) string {
		if v := strings.TrimSpace(c.FormValue("url_params[" + key + "]")); v != "" {
			return v
		}
		if urlParamsJSON != nil {
			if raw, ok := urlParamsJSON[key]; ok {
				if s, ok := raw.(string); ok {
					return strings.TrimSpace(s)
				}
			}
		}
		return ""
	}

	ref := sanitizeAttrToken(fromParams("ref"))
	if ref == "" {
		ref = sanitizeAttrToken(c.FormValue("custom_fields[ref]"))
	}
	utmSource := sanitizeAttrToken(fromParams("utm_source"))
	utmMedium := sanitizeAttrToken(fromParams("utm_medium"))
	utmCampaign := sanitizeAttrToken(fromParams("utm_campaign"))

	parts := make([]string, 0, 5)
	if ref != "" {
		parts = append(parts, "ref="+ref)
	}
	if utmSource != "" {
		parts = append(parts, "utm_source="+utmSource)
	}
	if utmMedium != "" {
		parts = append(parts, "utm_medium="+utmMedium)
	}
	if utmCampaign != "" {
		parts = append(parts, "utm_campaign="+utmCampaign)
	}
	if len(parts) == 0 {
		if refHost := extractReferrerHost(c.FormValue("referrer")); refHost != "" {
			parts = append(parts, "referrer="+refHost)
		}
	}
	if len(parts) == 0 {
		return nil
	}
	out := strings.Join(parts, " ")
	if len(out) > 255 {
		out = out[:255]
	}
	return &out
}

func sanitizeAttrToken(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	var b strings.Builder
	b.Grow(min(len(raw), 64))
	for i := 0; i < len(raw) && b.Len() < 64; i++ {
		ch := raw[i]
		if (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') ||
			(ch >= '0' && ch <= '9') || ch == '.' || ch == '_' || ch == '-' {
			b.WriteByte(ch)
		}
	}
	return b.String()
}

func extractReferrerHost(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	if !strings.Contains(raw, "://") {
		raw = "https://" + raw
	}
	u, err := url.Parse(raw)
	if err != nil {
		return ""
	}
	return sanitizeAttrToken(strings.ToLower(u.Hostname()))
}

// resolveGumroadProduct menentukan kode produk dari field permalink pada Gumroad
// Ping. `permalink` berisi slug produk; `product_permalink` bisa berupa URL penuh
// (ambil segmen path terakhir). Ping lama tanpa permalink dianggap CAD (perilaku
// sebelum multi-produk). Slug tak dikenal → string apa adanya (ditolak caller).
func (h *CADHandler) resolveGumroadProduct(c fiber.Ctx) string {
	slug := strings.TrimSpace(c.FormValue("permalink"))
	if slug == "" {
		slug = strings.TrimSpace(c.FormValue("product_permalink"))
	}
	slug = strings.TrimRight(slug, "/")
	if i := strings.LastIndexByte(slug, '/'); i >= 0 {
		slug = slug[i+1:]
	}
	low := strings.ToLower(slug)
	if cfgSlug := strings.TrimRight(strings.TrimSpace(h.cadAndroidGumroadSlug), "/"); cfgSlug != "" {
		if i := strings.LastIndexByte(cfgSlug, '/'); i >= 0 {
			cfgSlug = cfgSlug[i+1:]
		}
		if low != "" && low == strings.ToLower(cfgSlug) {
			return productCADAndroid
		}
	}
	switch low {
	case "mounter":
		return productMounter
	case "cad-android", "coreasia-download-manager-android":
		return productCADAndroid
	case "coreasia-download-manager", "":
		return productCAD
	default:
		return low
	}
}
