package handler

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coreasia/gateway/internal/auth"
	mw "github.com/coreasia/gateway/internal/middleware"
	"github.com/coreasia/gateway/internal/model"
	"github.com/coreasia/gateway/internal/service"
	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
)

// ───────────────────────── in-memory cadStore stub ─────────────────────────

// fakeCADStore implements cadStore with in-memory state for activate,
// deactivate, admin, telemetry, and payment webhook tests.
type fakeCADStore struct {
	licenses    map[string]*model.CADLicense // by license_key
	insertOrder []string                     // preserves FIFO order for unsold pool
	installs    []*model.CADInstallation     // all installations
	revokedBy   map[uuid.UUID]bool           // revoked-by-id audit
	events      []model.CADTelemetryRequest  // recorded telemetry events
}

func newFakeCADStore() *fakeCADStore {
	return &fakeCADStore{
		licenses:  map[string]*model.CADLicense{},
		revokedBy: map[uuid.UUID]bool{},
	}
}

func (f *fakeCADStore) addLicense(l *model.CADLicense) {
	if l.ID == uuid.Nil {
		l.ID = uuid.New()
	}
	if l.Product == "" {
		l.Product = productCAD
	}
	if _, exists := f.licenses[l.LicenseKey]; !exists {
		f.insertOrder = append(f.insertOrder, l.LicenseKey)
	}
	f.licenses[l.LicenseKey] = l
}

func (f *fakeCADStore) addInstall(i *model.CADInstallation) {
	if i.ID == uuid.Nil {
		i.ID = uuid.New()
	}
	if i.Platform == "" {
		i.Platform = "macos"
	}
	f.installs = append(f.installs, i)
}

func (f *fakeCADStore) FindByKey(_ context.Context, key string) (*model.CADLicense, error) {
	return f.licenses[key], nil
}

func (f *fakeCADStore) FindByID(_ context.Context, id uuid.UUID) (*model.CADLicense, error) {
	for _, l := range f.licenses {
		if l.ID == id {
			return l, nil
		}
	}
	return nil, nil
}

func (f *fakeCADStore) FindInstallation(_ context.Context, licenseID uuid.UUID, deviceHash string) (*model.CADInstallation, error) {
	for _, i := range f.installs {
		if i.LicenseID != nil && *i.LicenseID == licenseID && i.DeviceHash == deviceHash {
			return i, nil
		}
	}
	return nil, nil
}

func (f *fakeCADStore) FindActiveInstallationOther(_ context.Context, licenseID uuid.UUID, deviceHash, platform string) (*model.CADInstallation, error) {
	for _, i := range f.installs {
		if i.LicenseID != nil && *i.LicenseID == licenseID && i.DeviceHash != deviceHash && i.Platform == platform && !i.Revoked {
			return i, nil
		}
	}
	return nil, nil
}

func (f *fakeCADStore) RevokeInstallation(_ context.Context, licenseID uuid.UUID, deviceHash string) (int, error) {
	n := 0
	for _, i := range f.installs {
		if i.LicenseID != nil && *i.LicenseID == licenseID && i.DeviceHash == deviceHash && !i.Revoked {
			i.Revoked = true
			n++
		}
	}
	return n, nil
}

func (f *fakeCADStore) RevokeInstallationByID(_ context.Context, id uuid.UUID) (int, error) {
	for _, i := range f.installs {
		if i.ID == id && !i.Revoked {
			i.Revoked = true
			f.revokedBy[id] = true
			return 1, nil
		}
	}
	return 0, nil
}

func (f *fakeCADStore) SetLastTransfer(_ context.Context, licenseID uuid.UUID) error {
	for _, l := range f.licenses {
		if l.ID == licenseID {
			now := time.Now()
			l.LastTransferAt = &now
		}
	}
	return nil
}

func (f *fakeCADStore) SetHolderName(_ context.Context, licenseID uuid.UUID, holderName string) error {
	for _, l := range f.licenses {
		if l.ID == licenseID {
			l.HolderName = &holderName
		}
	}
	return nil
}

func (f *fakeCADStore) CreateInstallation(_ context.Context, i *model.CADInstallation) error {
	i.ID = uuid.New()
	i.FirstSeen = time.Now()
	i.LastSeen = time.Now()
	f.installs = append(f.installs, i)
	return nil
}

func (f *fakeCADStore) TouchInstallation(_ context.Context, id uuid.UUID, appVersion, osVersion *string) error {
	for _, i := range f.installs {
		if i.ID == id {
			i.LastSeen = time.Now()
			if appVersion != nil {
				i.AppVersion = appVersion
			}
			if osVersion != nil {
				i.OSVersion = osVersion
			}
			i.Revoked = false
		}
	}
	return nil
}

func (f *fakeCADStore) TouchActiveInstallation(_ context.Context, id uuid.UUID, appVersion, osVersion *string) (int64, error) {
	for _, i := range f.installs {
		if i.ID == id && !i.Revoked {
			i.LastSeen = time.Now()
			if appVersion != nil {
				i.AppVersion = appVersion
			}
			if osVersion != nil {
				i.OSVersion = osVersion
			}
			return 1, nil
		}
	}
	return 0, nil
}

// ── repository methods supporting webhooks, admin revoke, and migration ──

func (f *fakeCADStore) FindAll(context.Context) ([]model.CADLicense, error) {
	out := make([]model.CADLicense, 0, len(f.insertOrder))
	for _, k := range f.insertOrder {
		if l, ok := f.licenses[k]; ok {
			out = append(out, *l)
		}
	}
	return out, nil
}

func (f *fakeCADStore) FindByOrderRef(_ context.Context, orderRef string) (*model.CADLicense, error) {
	for _, k := range f.insertOrder {
		if l, ok := f.licenses[k]; ok && l.OrderRef != nil && *l.OrderRef == orderRef {
			return l, nil
		}
	}
	return nil, nil
}

func (f *fakeCADStore) Create(_ context.Context, l *model.CADLicense) error {
	f.addLicense(l)
	return nil
}

func (f *fakeCADStore) CreateIfOrderRefAbsent(ctx context.Context, l *model.CADLicense) (*model.CADLicense, bool, error) {
	if l.OrderRef != nil && *l.OrderRef != "" {
		existing, err := f.FindByOrderRef(ctx, *l.OrderRef)
		if err != nil {
			return nil, false, err
		}
		if existing != nil {
			return existing, false, nil
		}
	}
	f.addLicense(l)
	return l, true, nil
}

func (f *fakeCADStore) Update(_ context.Context, l *model.CADLicense) error {
	f.licenses[l.LicenseKey] = l
	return nil
}

func (f *fakeCADStore) UpdateAndRevokeIfNeeded(_ context.Context, l *model.CADLicense) (int, error) {
	f.licenses[l.LicenseKey] = l
	if l.Status != "revoked" {
		return 0, nil
	}
	n := 0
	for _, i := range f.installs {
		if i.LicenseID != nil && *i.LicenseID == l.ID && !i.Revoked {
			i.Revoked = true
			n++
		}
	}
	return n, nil
}

func (f *fakeCADStore) RevokeLicenseAndInstallations(_ context.Context, licenseID uuid.UUID, noteAppend string) (bool, int, error) {
	var lic *model.CADLicense
	for _, l := range f.licenses {
		if l.ID == licenseID {
			lic = l
			break
		}
	}
	if lic == nil {
		return false, 0, nil
	}
	already := lic.Status == "revoked"
	lic.Status = "revoked"
	if noteAppend != "" {
		cur := ""
		if lic.Notes != nil {
			cur = strings.TrimSpace(*lic.Notes)
		}
		if !strings.Contains(cur, noteAppend) {
			next := noteAppend
			if cur != "" {
				next = cur + " | " + noteAppend
			}
			lic.Notes = &next
		}
	}
	n := 0
	for _, i := range f.installs {
		if i.LicenseID != nil && *i.LicenseID == licenseID && !i.Revoked {
			i.Revoked = true
			n++
		}
	}
	return already, n, nil
}

func (f *fakeCADStore) Delete(_ context.Context, id uuid.UUID) error {
	for k, l := range f.licenses {
		if l.ID == id {
			delete(f.licenses, k)
		}
	}
	return nil
}

func (f *fakeCADStore) ImportBatch(context.Context, []string, string, *uuid.UUID) (int, error) {
	return 0, nil
}

func (f *fakeCADStore) AssignNextUnsoldLicense(ctx context.Context, email, orderRef, legacyOrderRef, holderName string) (*model.CADLicense, bool, error) {
	if existing, _ := f.FindByOrderRef(ctx, orderRef); existing != nil {
		return existing, false, nil
	}
	if legacyOrderRef != "" && legacyOrderRef != orderRef {
		if existing, _ := f.FindByOrderRef(ctx, legacyOrderRef); existing != nil {
			return existing, false, nil
		}
	}
	for _, k := range f.insertOrder {
		l, ok := f.licenses[k]
		if !ok {
			continue
		}
		if l.Email == nil && l.OrderRef == nil && l.Status == "active" && l.Product == productCAD {
			em, ref := email, orderRef
			l.Email = &em
			l.OrderRef = &ref
			l.Platform = "universal"
			if l.DeviceLimit < 2 {
				l.DeviceLimit = 2
			}
			if hn := strings.TrimSpace(holderName); hn != "" && (l.HolderName == nil || strings.TrimSpace(*l.HolderName) == "") {
				l.HolderName = &hn
			}
			cur := ""
			if l.Notes != nil {
				cur = strings.TrimSpace(*l.Notes)
			}
			if !strings.Contains(cur, "channel=mayar-id") {
				note := "channel=mayar-id"
				if cur != "" {
					note = cur + " " + note
				}
				l.Notes = &note
			}
			return l, true, nil
		}
	}
	return nil, false, nil
}

func (f *fakeCADStore) FindInstallationByID(_ context.Context, licenseID, installID uuid.UUID) (*model.CADInstallation, error) {
	for _, i := range f.installs {
		if i.ID == installID && i.LicenseID != nil && *i.LicenseID == licenseID {
			return i, nil
		}
	}
	return nil, nil
}

func (f *fakeCADStore) MigrateWindowsInstallation(_ context.Context, licenseID, oldInstallID uuid.UUID, newDeviceHash string, appVersion, osVersion *string) (*model.CADInstallation, error) {
	for _, i := range f.installs {
		if i.ID == oldInstallID && i.LicenseID != nil && *i.LicenseID == licenseID {
			i.Revoked = true
		}
	}
	for _, i := range f.installs {
		if i.LicenseID != nil && *i.LicenseID == licenseID && i.DeviceHash == newDeviceHash {
			i.Revoked = false
			i.Platform = "windows"
			i.AppVersion = appVersion
			i.OSVersion = osVersion
			i.LastSeen = time.Now()
			return i, nil
		}
	}
	ni := &model.CADInstallation{
		ID:         uuid.New(),
		LicenseID:  &licenseID,
		DeviceHash: newDeviceHash,
		Platform:   "windows",
		AppVersion: appVersion,
		OSVersion:  osVersion,
		FirstSeen:  time.Now(),
		LastSeen:   time.Now(),
	}
	f.installs = append(f.installs, ni)
	return ni, nil
}

func (f *fakeCADStore) ListInstallations(_ context.Context, licenseID *uuid.UUID, platform *string, limit int) ([]model.CADInstallation, error) {
	out := make([]model.CADInstallation, 0, len(f.installs))
	for _, i := range f.installs {
		if licenseID != nil && (i.LicenseID == nil || *i.LicenseID != *licenseID) {
			continue
		}
		if platform != nil && *platform != "" && !strings.EqualFold(i.Platform, *platform) {
			continue
		}
		out = append(out, *i)
		if limit > 0 && len(out) >= limit {
			break
		}
	}
	return out, nil
}

func (f *fakeCADStore) InsertEvent(_ context.Context, e *model.CADTelemetryRequest, _ *string) error {
	f.events = append(f.events, *e)
	return nil
}

func (f *fakeCADStore) Summary(context.Context) (*model.CADAnalyticsSummary, error) {
	s := &model.CADAnalyticsSummary{}
	for _, i := range f.installs {
		if i.Revoked {
			continue
		}
		switch strings.ToLower(i.Platform) {
		case "macos":
			s.ByPlatform.MacOS++
		case "windows":
			s.ByPlatform.Windows++
		case "android":
			s.ByPlatform.Android++
		}
	}
	return s, nil
}

// auditEntry records one audit log invocation for verification.
type auditEntry struct {
	action      string
	resource    string
	resourceID  string
	description string
}

// noopAudit is an auditLogger that records calls in memory (no DB needed).
type noopAudit struct {
	calls   int
	entries []auditEntry
}

func (n *noopAudit) LogAction(_ context.Context, _ *uuid.UUID, _ *string, action, resource string, resourceID *string, description *string, _ string) {
	n.calls++
	rid, desc := "", ""
	if resourceID != nil {
		rid = *resourceID
	}
	if description != nil {
		desc = *description
	}
	n.entries = append(n.entries, auditEntry{
		action:      action,
		resource:    resource,
		resourceID:  rid,
		description: desc,
	})
}

type sentDelivery struct {
	to       string
	delivery service.LicenseDelivery
}

type stubMailer struct {
	sent []sentDelivery
	err  error
}

func (m *stubMailer) SendLicenseDelivery(_ context.Context, toEmail string, d service.LicenseDelivery) error {
	if m.err != nil {
		return m.err
	}
	m.sent = append(m.sent, sentDelivery{to: toEmail, delivery: d})
	return nil
}

func newTestSigner(t *testing.T, seedFill byte) *service.CADKeySigner {
	t.Helper()
	seed := bytes.Repeat([]byte{seedFill}, 32)
	s, err := service.NewCADKeySigner(base64.RawURLEncoding.EncodeToString(seed))
	if err != nil {
		t.Fatalf("newTestSigner: %v", err)
	}
	return s
}

// ───────────────────────── test app wiring ─────────────────────────

func newCADTestApp(store *fakeCADStore, audit *noopAudit) *fiber.App {
	var auditIfc auditLogger
	if audit != nil {
		auditIfc = audit
	}
	h := &CADHandler{repo: store, auditLog: auditIfc}
	app := fiber.New(fiber.Config{ErrorHandler: globalErrorHandler})
	app.Post("/api/cad/activate", h.Activate)
	app.Post("/api/cad/revalidate", h.Revalidate)
	app.Post("/api/cad/deactivate", h.Deactivate)
	app.Post("/api/cad/telemetry", h.Telemetry)
	// Admin routes: inject claims into context (bypass real auth middleware).
	app.Get("/api/admin/cad/devices", h.ListDevices)
	app.Get("/api/admin/cad/analytics", h.Analytics)
	app.Put("/api/admin/cad/licenses/:id", func(c fiber.Ctx) error {
		c.Locals(mw.ClaimsKey, &auth.Claims{UserID: uuid.New(), FullName: "Tester", Role: "admin"})
		return h.Update(c)
	})
	app.Post("/api/admin/cad/devices/:id/deactivate", func(c fiber.Ctx) error {
		c.Locals(mw.ClaimsKey, &auth.Claims{UserID: uuid.New(), FullName: "Tester", Role: "admin"})
		return h.DeviceDeactivate(c)
	})
	return app
}

func doJSON(t *testing.T, app *fiber.App, path string, body any) (*http.Response, map[string]any) {
	t.Helper()
	b, _ := json.Marshal(body)
	req := httptest.NewRequest(http.MethodPost, path, bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	resp, err := app.Test(req, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("app.Test error: %v", err)
	}
	var parsed map[string]any
	_ = json.NewDecoder(resp.Body).Decode(&parsed)
	return resp, parsed
}

func errCode(parsed map[string]any) string {
	if e, ok := parsed["errors"].(map[string]any); ok {
		if code, ok := e["code"].(string); ok {
			return code
		}
	}
	return ""
}

func dataField(parsed map[string]any, key string) any {
	if d, ok := parsed["data"].(map[string]any); ok {
		return d[key]
	}
	return nil
}

// ───────────────────────── Activate ─────────────────────────

func TestActivate_PlatformMismatch(t *testing.T) {
	store := newFakeCADStore()
	store.addLicense(&model.CADLicense{LicenseKey: "KEY-MAC", Status: "active", Tier: "lifetime", Platform: "macos", DeviceLimit: 1})
	app := newCADTestApp(store, &noopAudit{})

	resp, parsed := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
		LicenseKey: "KEY-MAC", DeviceHash: "dev-win", Platform: "windows",
	})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", resp.StatusCode)
	}
	if errCode(parsed) != "BAD_REQUEST" {
		t.Fatalf("error code = %q, want BAD_REQUEST", errCode(parsed))
	}
}

func TestActivate_FirstDeviceBinds(t *testing.T) {
	store := newFakeCADStore()
	store.addLicense(&model.CADLicense{LicenseKey: "KEY-1", Status: "active", Tier: "lifetime", Platform: "macos", DeviceLimit: 1})
	app := newCADTestApp(store, &noopAudit{})

	resp, parsed := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
		LicenseKey: "KEY-1", DeviceHash: "dev-A", Platform: "macos",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	if dataField(parsed, "status") != "active" {
		t.Fatalf("status field = %v, want active", dataField(parsed, "status"))
	}
	if dataField(parsed, "platform") != "macos" {
		t.Fatalf("platform = %v, want macos", dataField(parsed, "platform"))
	}
	if dataField(parsed, "install_id") == nil {
		t.Fatal("install_id missing in response")
	}
}

func TestActivate_PlatformDefaultsMacos(t *testing.T) {
	store := newFakeCADStore()
	store.addLicense(&model.CADLicense{LicenseKey: "KEY-D", Status: "active", Tier: "lifetime", Platform: "macos", DeviceLimit: 1})
	app := newCADTestApp(store, &noopAudit{})

	// Platform omitted → defaults to macos → matches the macos license.
	resp, _ := doJSON(t, app, "/api/cad/activate", map[string]string{
		"license_key": "KEY-D", "device_hash": "dev-A",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200 (platform should default to macos)", resp.StatusCode)
	}
}

func TestActivate_SameDeviceIdempotent(t *testing.T) {
	store := newFakeCADStore()
	lic := &model.CADLicense{LicenseKey: "KEY-2", Status: "active", Tier: "lifetime", Platform: "macos", DeviceLimit: 1}
	store.addLicense(lic)
	store.addInstall(&model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "dev-A", Revoked: false})
	app := newCADTestApp(store, &noopAudit{})

	resp, parsed := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
		LicenseKey: "KEY-2", DeviceHash: "dev-A", Platform: "macos",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200 (idempotent)", resp.StatusCode)
	}
	if dataField(parsed, "status") != "active" {
		t.Fatalf("status = %v, want active", dataField(parsed, "status"))
	}
}

func TestActivate_AlreadyActiveElsewhere409(t *testing.T) {
	store := newFakeCADStore()
	lic := &model.CADLicense{LicenseKey: "KEY-3", Status: "active", Tier: "lifetime", Platform: "macos", DeviceLimit: 1}
	store.addLicense(lic)
	store.addInstall(&model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "dev-OLD", Revoked: false})
	app := newCADTestApp(store, &noopAudit{})

	resp, parsed := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
		LicenseKey: "KEY-3", DeviceHash: "dev-NEW", Platform: "macos",
	})
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("status = %d, want 409", resp.StatusCode)
	}
	if errCode(parsed) != "CONFLICT" {
		t.Fatalf("error code = %q, want CONFLICT", errCode(parsed))
	}
}

func TestActivate_InvalidLicense(t *testing.T) {
	store := newFakeCADStore()
	app := newCADTestApp(store, &noopAudit{})

	resp, _ := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
		LicenseKey: "NOPE", DeviceHash: "dev-A", Platform: "macos",
	})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", resp.StatusCode)
	}
}

// ───────────────────────── Deactivate ─────────────────────────

func TestDeactivate_Success(t *testing.T) {
	store := newFakeCADStore()
	lic := &model.CADLicense{LicenseKey: "KEY-4", Status: "active", Tier: "lifetime", Platform: "macos", DeviceLimit: 1}
	store.addLicense(lic)
	inst := &model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "dev-A", Revoked: false}
	store.addInstall(inst)
	app := newCADTestApp(store, &noopAudit{})

	resp, parsed := doJSON(t, app, "/api/cad/deactivate", model.CADDeactivateRequest{
		LicenseKey: "KEY-4", DeviceHash: "dev-A",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	if dataField(parsed, "ok") != true {
		t.Fatalf("ok = %v, want true", dataField(parsed, "ok"))
	}
	if !inst.Revoked {
		t.Fatal("installation should be revoked after deactivate")
	}
	if lic.LastTransferAt == nil {
		t.Fatal("last_transfer_at should be set after deactivate")
	}
}

func TestDeactivate_DeviceNotFound(t *testing.T) {
	store := newFakeCADStore()
	store.addLicense(&model.CADLicense{LicenseKey: "KEY-5", Status: "active", Platform: "macos", DeviceLimit: 1})
	app := newCADTestApp(store, &noopAudit{})

	resp, _ := doJSON(t, app, "/api/cad/deactivate", model.CADDeactivateRequest{
		LicenseKey: "KEY-5", DeviceHash: "ghost",
	})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", resp.StatusCode)
	}
}

func TestDeactivate_RateLimit429(t *testing.T) {
	store := newFakeCADStore()
	recent := time.Now().Add(-5 * 24 * time.Hour) // 5 days ago, inside 30-day window
	lic := &model.CADLicense{LicenseKey: "KEY-6", Status: "active", Platform: "macos", DeviceLimit: 1, LastTransferAt: &recent}
	store.addLicense(lic)
	store.addInstall(&model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "dev-A", Revoked: false})
	app := newCADTestApp(store, &noopAudit{})

	resp, parsed := doJSON(t, app, "/api/cad/deactivate", model.CADDeactivateRequest{
		LicenseKey: "KEY-6", DeviceHash: "dev-A",
	})
	if resp.StatusCode != http.StatusTooManyRequests {
		t.Fatalf("status = %d, want 429", resp.StatusCode)
	}
	if errCode(parsed) != "TOO_MANY_REQUESTS" {
		t.Fatalf("error code = %q, want TOO_MANY_REQUESTS", errCode(parsed))
	}
}

func TestDeactivate_RateLimitExpired_Allows(t *testing.T) {
	store := newFakeCADStore()
	old := time.Now().Add(-40 * 24 * time.Hour) // 40 days ago, outside 30-day window
	lic := &model.CADLicense{LicenseKey: "KEY-7", Status: "active", Platform: "macos", DeviceLimit: 1, LastTransferAt: &old}
	store.addLicense(lic)
	store.addInstall(&model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "dev-A", Revoked: false})
	app := newCADTestApp(store, &noopAudit{})

	resp, _ := doJSON(t, app, "/api/cad/deactivate", model.CADDeactivateRequest{
		LicenseKey: "KEY-7", DeviceHash: "dev-A",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200 (transfer window expired)", resp.StatusCode)
	}
}

// ───────────────────────── Admin override ─────────────────────────

func TestDeviceDeactivate_AdminOverride(t *testing.T) {
	store := newFakeCADStore()
	lic := &model.CADLicense{LicenseKey: "KEY-8", Status: "active", Platform: "macos", DeviceLimit: 1}
	store.addLicense(lic)
	recent := time.Now()
	lic.LastTransferAt = &recent // even with a recent transfer, admin override must work
	inst := &model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "dev-A", Revoked: false}
	store.addInstall(inst)
	audit := &noopAudit{}
	app := newCADTestApp(store, audit)

	resp, parsed := doJSON(t, app, "/api/admin/cad/devices/"+inst.ID.String()+"/deactivate", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	if dataField(parsed, "ok") != true {
		t.Fatalf("ok = %v, want true", dataField(parsed, "ok"))
	}
	if !inst.Revoked {
		t.Fatal("installation should be revoked by admin override")
	}
	// Admin override must NOT change last_transfer_at.
	if lic.LastTransferAt == nil || !lic.LastTransferAt.Equal(recent) {
		t.Fatal("admin override must not touch last_transfer_at")
	}
	if audit.calls != 1 {
		t.Fatalf("audit calls = %d, want 1", audit.calls)
	}
}

func TestDeviceDeactivate_NotFound(t *testing.T) {
	store := newFakeCADStore()
	app := newCADTestApp(store, &noopAudit{})

	resp, _ := doJSON(t, app, "/api/admin/cad/devices/"+uuid.New().String()+"/deactivate", nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", resp.StatusCode)
	}
}

func TestDeviceDeactivate_InvalidID(t *testing.T) {
	store := newFakeCADStore()
	app := newCADTestApp(store, &noopAudit{})

	resp, _ := doJSON(t, app, "/api/admin/cad/devices/not-a-uuid/deactivate", nil)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", resp.StatusCode)
	}
}

// ───────────────────────── Wave 1 additions: email, Win migration, revoke cascade, telemetry ─────────────────────────

func strPtr(s string) *string { return &s }

func TestActivate_ReturnsBuyerEmail(t *testing.T) {
	store := newFakeCADStore()
	store.addLicense(&model.CADLicense{
		LicenseKey:  "KEY-EMAIL",
		Email:       strPtr("buyer@coreasia.id"),
		Status:      "active",
		Tier:        "lifetime",
		Platform:    "universal",
		DeviceLimit: 2,
	})
	app := newCADTestApp(store, &noopAudit{})

	resp, parsed := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
		LicenseKey: "KEY-EMAIL", DeviceHash: "dev-mac-1", Platform: "macos",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	if dataField(parsed, "email") != "buyer@coreasia.id" {
		t.Fatalf("email = %v, want buyer@coreasia.id", dataField(parsed, "email"))
	}
}

func TestIsPre192Version(t *testing.T) {
	cases := []struct {
		v    *string
		want bool
	}{
		{nil, true},
		{strPtr(""), true},
		{strPtr("1.9.1"), true},
		{strPtr("v1.9.1-beta"), true},
		{strPtr("1.8.9"), true},
		{strPtr("0.9.9"), true},
		{strPtr("1.9.2"), false},
		{strPtr("1.9.3"), false},
		{strPtr("1.10.0"), false},
		{strPtr("2.0.0"), false},
		{strPtr("not-a-version"), false},
	}
	for _, tc := range cases {
		if got := isPre192Version(tc.v); got != tc.want {
			label := "<nil>"
			if tc.v != nil {
				label = *tc.v
			}
			t.Errorf("isPre192Version(%s) = %v, want %v", label, got, tc.want)
		}
	}
}

func TestActivate_WindowsDeviceHashMigration(t *testing.T) {
	t.Run("migrates seamlessly via previous_device_hash without touching last_transfer_at", func(t *testing.T) {
		store := newFakeCADStore()
		lic := &model.CADLicense{LicenseKey: "KEY-WIN-1", Email: strPtr("w@example.com"), Status: "active", Tier: "lifetime", Platform: "universal", DeviceLimit: 2}
		store.addLicense(lic)
		oldInst := &model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "legacy-mac-hash", Platform: "windows", AppVersion: strPtr("1.9.1")}
		store.addInstall(oldInst)
		audit := &noopAudit{}
		app := newCADTestApp(store, audit)

		resp, parsed := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
			LicenseKey:         "KEY-WIN-1",
			DeviceHash:         "machineguid-hash-new",
			PreviousDeviceHash: "legacy-mac-hash",
			Platform:           "windows",
			AppVersion:         strPtr("1.9.2"),
		})
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("status = %d, want 200", resp.StatusCode)
		}
		if !oldInst.Revoked {
			t.Fatal("old legacy installation must be revoked")
		}
		if lic.LastTransferAt != nil {
			t.Fatal("migration must NOT consume last_transfer_at")
		}
		if dataField(parsed, "email") != "w@example.com" {
			t.Fatalf("email = %v, want w@example.com", dataField(parsed, "email"))
		}
		if audit.calls != 1 || audit.entries[0].action != "migrate_device_hash" {
			t.Fatalf("unexpected audit entries: %+v", audit.entries)
		}
	})

	t.Run("migrates via one-time pre-1.9.2 install_id even when auditLog is nil", func(t *testing.T) {
		store := newFakeCADStore()
		lic := &model.CADLicense{LicenseKey: "KEY-WIN-2", Status: "active", Tier: "lifetime", Platform: "universal", DeviceLimit: 2}
		store.addLicense(lic)
		oldInst := &model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "legacy-mac-hash", Platform: "windows", AppVersion: strPtr("1.9.1")}
		store.addInstall(oldInst)
		app := newCADTestApp(store, nil)

		resp, _ := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
			LicenseKey: "KEY-WIN-2",
			DeviceHash: "machineguid-hash-new",
			InstallID:  oldInst.ID.String(),
			Platform:   "windows",
			AppVersion: strPtr("1.9.2"),
		})
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("status = %d, want 200", resp.StatusCode)
		}
		if !oldInst.Revoked {
			t.Fatal("old installation must be revoked")
		}
	})

	t.Run("rejects install_id migration on post-1.9.2 and 1.10.0 installations (prevents slot hijack)", func(t *testing.T) {
		for _, ver := range []string{"1.9.2", "1.10.0"} {
			store := newFakeCADStore()
			lic := &model.CADLicense{LicenseKey: "KEY-WIN-3", Status: "active", Tier: "lifetime", Platform: "universal", DeviceLimit: 2}
			store.addLicense(lic)
			activeInst := &model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "guid-pc-1", Platform: "windows", AppVersion: strPtr(ver)}
			store.addInstall(activeInst)
			app := newCADTestApp(store, &noopAudit{})

			resp, _ := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
				LicenseKey: "KEY-WIN-3",
				DeviceHash: "guid-pc-2",
				InstallID:  activeInst.ID.String(),
				Platform:   "windows",
				AppVersion: strPtr("1.9.2"),
			})
			if resp.StatusCode != http.StatusConflict {
				t.Fatalf("version %s: status = %d, want 409", ver, resp.StatusCode)
			}
			if activeInst.Revoked {
				t.Fatalf("version %s: existing installation must NOT be revoked", ver)
			}
		}
	})

	t.Run("unrelated second Windows PC without matching proof still returns 409", func(t *testing.T) {
		store := newFakeCADStore()
		lic := &model.CADLicense{LicenseKey: "KEY-WIN-4", Status: "active", Tier: "lifetime", Platform: "universal", DeviceLimit: 2}
		store.addLicense(lic)
		store.addInstall(&model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "legacy-mac-hash", Platform: "windows", AppVersion: strPtr("1.9.1")})
		app := newCADTestApp(store, &noopAudit{})

		resp, _ := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
			LicenseKey:         "KEY-WIN-4",
			DeviceHash:         "pc-2-guid",
			PreviousDeviceHash: "wrong-hash",
			Platform:           "windows",
		})
		if resp.StatusCode != http.StatusConflict {
			t.Fatalf("status = %d, want 409", resp.StatusCode)
		}
	})
}

func TestDeactivate_WindowsPreMigrationFallback(t *testing.T) {
	t.Run("deactivates via previous_device_hash when new hash is not yet migrated", func(t *testing.T) {
		store := newFakeCADStore()
		lic := &model.CADLicense{LicenseKey: "KEY-DW-1", Status: "active", Platform: "universal", DeviceLimit: 2}
		store.addLicense(lic)
		inst := &model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "legacy-mac-hash", Platform: "windows", AppVersion: strPtr("1.9.1")}
		store.addInstall(inst)
		app := newCADTestApp(store, &noopAudit{})

		resp, _ := doJSON(t, app, "/api/cad/deactivate", model.CADDeactivateRequest{
			LicenseKey:         "KEY-DW-1",
			DeviceHash:         "machineguid-hash-new",
			PreviousDeviceHash: "legacy-mac-hash",
		})
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("status = %d, want 200", resp.StatusCode)
		}
		if !inst.Revoked {
			t.Fatal("legacy windows installation must be revoked")
		}
	})

	t.Run("deactivates via pre-1.9.2 install_id, rejects post-1.9.2 install_id", func(t *testing.T) {
		store := newFakeCADStore()
		lic := &model.CADLicense{LicenseKey: "KEY-DW-2", Status: "active", Platform: "universal", DeviceLimit: 2}
		store.addLicense(lic)
		preInst := &model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "legacy-mac", Platform: "windows", AppVersion: strPtr("1.9.1")}
		store.addInstall(preInst)
		app := newCADTestApp(store, &noopAudit{})

		resp, _ := doJSON(t, app, "/api/cad/deactivate", model.CADDeactivateRequest{
			LicenseKey: "KEY-DW-2",
			DeviceHash: "machineguid-new",
			InstallID:  preInst.ID.String(),
		})
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("pre-1.9.2 install_id deactivate status = %d, want 200", resp.StatusCode)
		}

		// Post-1.9.2 install_id fallback must NOT deactivate an unrelated device.
		store2 := newFakeCADStore()
		lic2 := &model.CADLicense{LicenseKey: "KEY-DW-3", Status: "active", Platform: "universal", DeviceLimit: 2}
		store2.addLicense(lic2)
		postInst := &model.CADInstallation{LicenseID: &lic2.ID, DeviceHash: "guid-a", Platform: "windows", AppVersion: strPtr("1.9.2")}
		store2.addInstall(postInst)
		app2 := newCADTestApp(store2, &noopAudit{})

		resp2, _ := doJSON(t, app2, "/api/cad/deactivate", model.CADDeactivateRequest{
			LicenseKey: "KEY-DW-3",
			DeviceHash: "guid-b",
			InstallID:  postInst.ID.String(),
		})
		if resp2.StatusCode != http.StatusBadRequest {
			t.Fatalf("post-1.9.2 install_id deactivate status = %d, want 400", resp2.StatusCode)
		}
		if postInst.Revoked {
			t.Fatal("post-1.9.2 installation must remain active")
		}
	})
}

func TestUpdate_ManualRevokeCascadesInstallations(t *testing.T) {
	store := newFakeCADStore()
	lic := &model.CADLicense{LicenseKey: "KEY-REV", Status: "active", Tier: "lifetime", Platform: "universal", DeviceLimit: 2}
	store.addLicense(lic)
	macInst := &model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "mac-1", Platform: "macos"}
	winInst := &model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "win-1", Platform: "windows"}
	store.addInstall(macInst)
	store.addInstall(winInst)
	audit := &noopAudit{}
	app := newCADTestApp(store, audit)

	b, _ := json.Marshal(map[string]string{"status": "revoked"})
	req := httptest.NewRequest(http.MethodPut, "/api/admin/cad/licenses/"+lic.ID.String(), bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	resp, err := app.Test(req, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	if lic.Status != "revoked" {
		t.Fatalf("license status = %q, want revoked", lic.Status)
	}
	if !macInst.Revoked || !winInst.Revoked {
		t.Fatal("manual revoke must cascade to both macOS and Windows active installations")
	}
	if audit.calls != 1 {
		t.Fatalf("audit calls = %d, want 1", audit.calls)
	}
}

func TestTelemetry_PaywallAndBuyClickWhitelisted(t *testing.T) {
	store := newFakeCADStore()
	app := newCADTestApp(store, &noopAudit{})

	for _, ev := range []string{"paywall_shown", "buy_click", "trial_expired", "deactivate"} {
		resp, _ := doJSON(t, app, "/api/cad/telemetry", model.CADTelemetryRequest{
			InstallID: "inst-abc-123",
			EventType: ev,
			OSVersion: strPtr("Windows 11"),
		})
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("event %q status = %d, want 200", ev, resp.StatusCode)
		}
	}
	if len(store.events) != 4 {
		t.Fatalf("recorded events = %d, want 4", len(store.events))
	}

	resp, _ := doJSON(t, app, "/api/cad/telemetry", model.CADTelemetryRequest{
		InstallID: "inst-abc-123",
		EventType: "evil_unknown_event",
	})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("unknown event status = %d, want 400", resp.StatusCode)
	}
}

// ───────────────────────── Android Platform, Revalidate & Rate Limits ─────────────────────────

func TestActivate_TriplePlatformAndroidAndConflictCopy(t *testing.T) {
	store := newFakeCADStore()
	lic := &model.CADLicense{
		LicenseKey:  "KEY-UNIV-3",
		Email:       strPtr("pro@coreasia.id"),
		Status:      "active",
		Tier:        "lifetime",
		Platform:    "universal",
		Product:     productCAD,
		DeviceLimit: 3,
	}
	store.addLicense(lic)
	app := newCADTestApp(store, &noopAudit{})

	// 1. Activate macOS, Windows, and Android simultaneously on the same Universal Pro key.
	for _, tc := range []struct {
		platform string
		hash     string
		ver      string
		osVer    string
	}{
		{"macos", "mac-hash-1", "1.9.2", "macOS 15.2"},
		{"windows", "win-hash-1", "1.9.2", "Windows 11"},
		{"android", "and-hash-1", "1.0.0", "Android 15 (API 35)"},
	} {
		resp, parsed := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
			LicenseKey: "KEY-UNIV-3",
			DeviceHash: tc.hash,
			Platform:   tc.platform,
			Email:      "pro@coreasia.id",
			AppVersion: strPtr(tc.ver),
			OSVersion:  strPtr(tc.osVer),
		})
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("activate %s status = %d, want 200; body=%+v", tc.platform, resp.StatusCode, parsed)
		}
		if dataField(parsed, "status") != "active" || dataField(parsed, "install_id") == nil {
			t.Fatalf("activate %s unexpected response: %+v", tc.platform, parsed)
		}
	}

	// 2. Second Android device MUST return 409 Conflict with Android-specific message.
	resp409, parsed409 := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
		LicenseKey: "KEY-UNIV-3",
		DeviceHash: "and-hash-2",
		Platform:   "android",
		Email:      "pro@coreasia.id",
	})
	if resp409.StatusCode != http.StatusConflict {
		t.Fatalf("second android status = %d, want 409", resp409.StatusCode)
	}
	if errCode(parsed409) != "CONFLICT" {
		t.Fatalf("error code = %q, want CONFLICT", errCode(parsed409))
	}
	errObj, _ := parsed409["errors"].(map[string]any)
	errMsg, _ := errObj["message"].(string)
	if !strings.Contains(errMsg, "perangkat Android") || !strings.Contains(errMsg, "Mac, Windows, dan Android") {
		t.Fatalf("409 message missing Android slot text: %q", errMsg)
	}

	// 3. Mounter (macos-only) license MUST reject platform="android" with 400.
	store.addLicense(&model.CADLicense{
		LicenseKey:  "KEY-MOUNTER-1",
		Status:      "active",
		Tier:        "lifetime",
		Platform:    "macos",
		Product:     productMounter,
		DeviceLimit: 1,
	})
	respM, _ := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
		LicenseKey: "KEY-MOUNTER-1",
		DeviceHash: "and-hash-m",
		Platform:   "android",
	})
	if respM.StatusCode != http.StatusBadRequest {
		t.Fatalf("mounter android activate status = %d, want 400", respM.StatusCode)
	}
}

func TestActivate_StandaloneAndroidSKUAndDesktopIsolation(t *testing.T) {
	store := newFakeCADStore()
	audit := &noopAudit{}
	mailer := &stubMailer{}
	h := &CADHandler{
		repo:     store,
		auditLog: audit,
		email:    mailer,
		signer:   newTestSigner(t, 0x77),
	}
	app := fiber.New(fiber.Config{ErrorHandler: globalErrorHandler})
	app.Post("/api/cad/activate", h.Activate)
	app.Post("/api/cad/revalidate", h.Revalidate)
	app.Get("/api/admin/cad/licenses", h.List)
	app.Post("/api/admin/cad/licenses/generate", func(c fiber.Ctx) error {
		c.Locals(mw.ClaimsKey, &auth.Claims{UserID: uuid.New(), FullName: "Admin", Role: "admin"})
		return h.Generate(c)
	})

	// 1. Admin generates a standalone cad_android license with SendEmail=true.
	respGen, parsedGen := doJSON(t, app, "/api/admin/cad/licenses/generate", model.GenerateCADLicenseRequest{
		Email:     "hp@coreasia.id",
		Product:   productCADAndroid,
		Count:     1,
		SendEmail: true,
	})
	if respGen.StatusCode != http.StatusOK {
		t.Fatalf("generate cad_android status = %d, want 200; body=%+v", respGen.StatusCode, parsedGen)
	}
	keysRaw, _ := dataField(parsedGen, "keys").([]any)
	if len(keysRaw) != 1 {
		t.Fatalf("expected 1 generated key, got %+v", parsedGen)
	}
	androidKey, _ := keysRaw[0].(string)
	licAnd, _ := store.FindByKey(context.Background(), androidKey)
	if licAnd == nil || licAnd.Product != productCADAndroid || licAnd.Platform != "android" || licAnd.DeviceLimit != 1 {
		t.Fatalf("unexpected generated cad_android row: %+v", licAnd)
	}
	if len(mailer.sent) != 1 || mailer.sent[0].delivery.AndroidDownloadURL == "" || mailer.sent[0].delivery.MacDownloadURL != "" || mailer.sent[0].delivery.WinDownloadURL != "" {
		t.Fatalf("cad_android generate email must be Android-only, got %+v", mailer.sent)
	}

	// 2. Admin list filter ?product=cad_android returns ONLY cad_android rows.
	store.addLicense(&model.CADLicense{
		LicenseKey:  "KEY-DESK-2",
		Email:       strPtr("desk@coreasia.id"),
		Status:      "active",
		Tier:        "lifetime",
		Platform:    "universal",
		Product:     productCAD,
		DeviceLimit: 2,
	})
	reqList := httptest.NewRequest(http.MethodGet, "/api/admin/cad/licenses?product=cad_android", nil)
	respList, err := app.Test(reqList, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil || respList.StatusCode != http.StatusOK {
		t.Fatalf("list?product=cad_android failed: status=%d err=%v", respList.StatusCode, err)
	}
	var listBody struct {
		Data []model.CADLicenseResponse `json:"data"`
	}
	_ = json.NewDecoder(respList.Body).Decode(&listBody)
	if len(listBody.Data) != 1 || listBody.Data[0].Product != productCADAndroid {
		t.Fatalf("expected 1 cad_android license from filter, got %+v", listBody.Data)
	}

	// 3. cad_android activates on Android (200), rejects macOS (400) & Windows (400).
	respOK, _ := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
		LicenseKey: androidKey, DeviceHash: "phone-1", Platform: "android", Email: "hp@coreasia.id",
	})
	if respOK.StatusCode != http.StatusOK {
		t.Fatalf("cad_android on android status = %d, want 200", respOK.StatusCode)
	}
	for _, badPlat := range []string{"macos", "windows"} {
		respBad, _ := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
			LicenseKey: androidKey, DeviceHash: "desk-1", Platform: badPlat,
		})
		if respBad.StatusCode != http.StatusBadRequest {
			t.Fatalf("cad_android on %s status = %d, want 400", badPlat, respBad.StatusCode)
		}
	}

	// 4. Second Android phone on cad_android returns 409 with Android-only message (NO Mac/Windows mention).
	resp409, parsed409 := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
		LicenseKey: androidKey, DeviceHash: "phone-2", Platform: "android",
	})
	if resp409.StatusCode != http.StatusConflict {
		t.Fatalf("second phone on cad_android status = %d, want 409", resp409.StatusCode)
	}
	errObj, _ := parsed409["errors"].(map[string]any)
	errMsg, _ := errObj["message"].(string)
	if !strings.Contains(errMsg, "Lisensi Android") || strings.Contains(errMsg, "Mac") || strings.Contains(errMsg, "Windows") {
		t.Fatalf("cad_android 409 copy must NOT mention Mac/Windows: %q", errMsg)
	}

	// 5. Revalidate works on cad_android for Android and rejects cross-platform requests.
	respRevOK, parsedRevOK := doJSON(t, app, "/api/cad/revalidate", model.CADRevalidateRequest{
		LicenseKey: androidKey, DeviceHash: "phone-1", Platform: "android",
	})
	if respRevOK.StatusCode != http.StatusOK || dataField(parsedRevOK, "valid") != true {
		t.Fatalf("cad_android revalidate failed: status=%d body=%+v", respRevOK.StatusCode, parsedRevOK)
	}

	// 6. Standard Desktop `cad` (universal, device_limit=2) activates on Mac & Windows, REJECTS Android (400).
	for _, okPlat := range []string{"macos", "windows"} {
		r, _ := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
			LicenseKey: "KEY-DESK-2", DeviceHash: okPlat + "-1", Platform: okPlat,
		})
		if r.StatusCode != http.StatusOK {
			t.Fatalf("desktop cad on %s status = %d, want 200", okPlat, r.StatusCode)
		}
	}
	respDeskAnd, parsedDeskAnd := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
		LicenseKey: "KEY-DESK-2", DeviceHash: "and-blocked", Platform: "android",
	})
	if respDeskAnd.StatusCode != http.StatusBadRequest {
		t.Fatalf("desktop cad (limit=2) on android status = %d, want 400; body=%+v", respDeskAnd.StatusCode, parsedDeskAnd)
	}
	// Second Mac on Desktop `cad` (limit=2) returns 409 saying Mac & Windows only (NO Android mention).
	respDesk409, parsedDesk409 := doJSON(t, app, "/api/cad/activate", model.CADActivateRequest{
		LicenseKey: "KEY-DESK-2", DeviceHash: "macos-2", Platform: "macos",
	})
	if respDesk409.StatusCode != http.StatusConflict {
		t.Fatalf("second mac on desktop cad status = %d, want 409", respDesk409.StatusCode)
	}
	deskErrObj, _ := parsedDesk409["errors"].(map[string]any)
	deskErrMsg, _ := deskErrObj["message"].(string)
	if !strings.Contains(deskErrMsg, "Slot Mac dan Windows terpisah") || strings.Contains(deskErrMsg, "Android") {
		t.Fatalf("desktop cad 409 copy must NOT mention Android: %q", deskErrMsg)
	}
}

func TestRevalidate_NeverUnrevokesAndStructuredReasons(t *testing.T) {
	store := newFakeCADStore()
	lic := &model.CADLicense{
		LicenseKey:  "KEY-REVAL-1",
		Email:       strPtr("android@coreasia.id"),
		Status:      "active",
		Tier:        "lifetime",
		Platform:    "universal",
		Product:     productCAD,
		DeviceLimit: 3,
	}
	store.addLicense(lic)
	inst := &model.CADInstallation{
		LicenseID:  &lic.ID,
		DeviceHash: "and-dev-001",
		Platform:   "android",
		AppVersion: strPtr("1.0.0"),
		OSVersion:  strPtr("Android 15"),
	}
	store.addInstall(inst)
	app := newCADTestApp(store, &noopAudit{})

	// 1. Active installation -> 200 valid=true & refreshes app_version.
	resp, parsed := doJSON(t, app, "/api/cad/revalidate", model.CADRevalidateRequest{
		LicenseKey: "KEY-REVAL-1",
		DeviceHash: "and-dev-001",
		Platform:   "android",
		AppVersion: strPtr("1.0.1"),
		OSVersion:  strPtr("Android 16"),
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("revalidate active status = %d, want 200", resp.StatusCode)
	}
	if dataField(parsed, "valid") != true || dataField(parsed, "email") != "android@coreasia.id" {
		t.Fatalf("unexpected active revalidate payload: %+v", parsed)
	}
	if inst.AppVersion == nil || *inst.AppVersion != "1.0.1" {
		t.Fatalf("revalidate should refresh app_version, got %v", inst.AppVersion)
	}

	// 2. Unregistered device hash -> 200 valid=false reason=unregistered (NEVER allocates slot).
	countBefore := len(store.installs)
	respU, parsedU := doJSON(t, app, "/api/cad/revalidate", model.CADRevalidateRequest{
		LicenseKey: "KEY-REVAL-1",
		DeviceHash: "brand-new-phone",
		Platform:   "android",
	})
	if respU.StatusCode != http.StatusOK || dataField(parsedU, "valid") != false || dataField(parsedU, "reason") != "unregistered" {
		t.Fatalf("unregistered revalidate unexpected: status=%d body=%+v", respU.StatusCode, parsedU)
	}
	if len(store.installs) != countBefore {
		t.Fatal("revalidate must NEVER allocate a new installation row")
	}

	// 3. Admin revokes installation (license stays active) -> MUST return revoked and NEVER un-revoke!
	revResp, _ := doJSON(t, app, "/api/admin/cad/devices/"+inst.ID.String()+"/deactivate", nil)
	if revResp.StatusCode != http.StatusOK || !inst.Revoked {
		t.Fatalf("admin device revoke failed: status=%d revoked=%v", revResp.StatusCode, inst.Revoked)
	}
	respRev, parsedRev := doJSON(t, app, "/api/cad/revalidate", model.CADRevalidateRequest{
		LicenseKey: "KEY-REVAL-1",
		DeviceHash: "and-dev-001",
		Platform:   "android",
		AppVersion: strPtr("1.0.2"),
	})
	if respRev.StatusCode != http.StatusOK || dataField(parsedRev, "valid") != false || dataField(parsedRev, "reason") != "revoked" {
		t.Fatalf("revoked device revalidate unexpected: status=%d body=%+v", respRev.StatusCode, parsedRev)
	}
	if !inst.Revoked {
		t.Fatal("CRITICAL: /api/cad/revalidate MUST NEVER un-revoke a revoked installation")
	}

	// 4. Expired license -> 200 valid=false reason=expired.
	past := time.Now().Add(-2 * time.Hour)
	expLic := &model.CADLicense{
		LicenseKey:  "KEY-EXP-1",
		Status:      "active",
		Tier:        "day",
		Platform:    "universal",
		Product:     productCAD,
		DeviceLimit: 3,
		ExpiresAt:   &past,
	}
	store.addLicense(expLic)
	store.addInstall(&model.CADInstallation{LicenseID: &expLic.ID, DeviceHash: "and-exp-1", Platform: "android"})
	respExp, parsedExp := doJSON(t, app, "/api/cad/revalidate", model.CADRevalidateRequest{
		LicenseKey: "KEY-EXP-1",
		DeviceHash: "and-exp-1",
		Platform:   "android",
	})
	if respExp.StatusCode != http.StatusOK || dataField(parsedExp, "valid") != false || dataField(parsedExp, "reason") != "expired" {
		t.Fatalf("expired license revalidate unexpected: status=%d body=%+v", respExp.StatusCode, parsedExp)
	}

	// 5. Unknown license -> 200 valid=false reason=unregistered.
	respMiss, parsedMiss := doJSON(t, app, "/api/cad/revalidate", model.CADRevalidateRequest{
		LicenseKey: "KEY-DOES-NOT-EXIST",
		DeviceHash: "and-dev-001",
		Platform:   "android",
	})
	if respMiss.StatusCode != http.StatusOK || dataField(parsedMiss, "valid") != false || dataField(parsedMiss, "reason") != "unregistered" {
		t.Fatalf("missing license revalidate unexpected: status=%d body=%+v", respMiss.StatusCode, parsedMiss)
	}

	// 6. Revoked license -> 200 valid=false reason=revoked.
	revLic := &model.CADLicense{
		LicenseKey:  "KEY-LIC-REV",
		Status:      "revoked",
		Platform:    "universal",
		Product:     productCAD,
		DeviceLimit: 3,
	}
	store.addLicense(revLic)
	store.addInstall(&model.CADInstallation{LicenseID: &revLic.ID, DeviceHash: "and-r-1", Platform: "android"})
	respLicRev, parsedLicRev := doJSON(t, app, "/api/cad/revalidate", model.CADRevalidateRequest{
		LicenseKey: "KEY-LIC-REV",
		DeviceHash: "and-r-1",
		Platform:   "android",
	})
	if respLicRev.StatusCode != http.StatusOK || dataField(parsedLicRev, "valid") != false || dataField(parsedLicRev, "reason") != "revoked" {
		t.Fatalf("revoked license revalidate unexpected: status=%d body=%+v", respLicRev.StatusCode, parsedLicRev)
	}
}

func TestListDevicesAndAnalytics_PlatformBreakdown(t *testing.T) {
	store := newFakeCADStore()
	lic := &model.CADLicense{LicenseKey: "KEY-ANA", Status: "active", Platform: "universal", DeviceLimit: 3}
	store.addLicense(lic)
	store.addInstall(&model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "m1", Platform: "macos"})
	store.addInstall(&model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "w1", Platform: "windows"})
	store.addInstall(&model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "a1", Platform: "android"})
	store.addInstall(&model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "a2", Platform: "android", Revoked: true})
	app := newCADTestApp(store, &noopAudit{})

	// Filter devices by platform=android (returns active+revoked Android rows, excludes macOS/Windows).
	req := httptest.NewRequest(http.MethodGet, "/api/admin/cad/devices?platform=android", nil)
	resp, err := app.Test(req, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("devices?platform=android status = %d, want 200", resp.StatusCode)
	}
	var devBody struct {
		Data []model.CADInstallation `json:"data"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&devBody)
	if len(devBody.Data) != 2 {
		t.Fatalf("android devices = %d, want 2", len(devBody.Data))
	}
	for _, d := range devBody.Data {
		if d.Platform != "android" {
			t.Fatalf("unexpected platform in android filter: %q", d.Platform)
		}
	}

	// Reject unknown platform query param.
	reqBad := httptest.NewRequest(http.MethodGet, "/api/admin/cad/devices?platform=linux", nil)
	respBad, err := app.Test(reqBad, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	if respBad.StatusCode != http.StatusBadRequest {
		t.Fatalf("invalid platform filter status = %d, want 400", respBad.StatusCode)
	}

	// Analytics returns by_platform {macos:1, windows:1, android:1} (revoked excluded).
	reqAna := httptest.NewRequest(http.MethodGet, "/api/admin/cad/analytics", nil)
	respAna, err := app.Test(reqAna, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	var anaBody struct {
		Data model.CADAnalyticsSummary `json:"data"`
	}
	_ = json.NewDecoder(respAna.Body).Decode(&anaBody)
	if anaBody.Data.ByPlatform.MacOS != 1 || anaBody.Data.ByPlatform.Windows != 1 || anaBody.Data.ByPlatform.Android != 1 {
		t.Fatalf("unexpected by_platform: %+v", anaBody.Data.ByPlatform)
	}
}

func TestTelemetry_AndroidExplicitAndDesktopV192Inference(t *testing.T) {
	store := newFakeCADStore()
	app := newCADTestApp(store, &noopAudit{})

	// 1. Android sends explicit platform="android".
	respA, _ := doJSON(t, app, "/api/cad/telemetry", model.CADTelemetryRequest{
		InstallID:  "and-anon-1",
		EventType:  "install",
		Platform:   strPtr("android"),
		AppVersion: strPtr("1.0.0"),
		OSVersion:  strPtr("Android 16 (API 36)"),
	})
	if respA.StatusCode != http.StatusOK {
		t.Fatalf("android telemetry status = %d, want 200", respA.StatusCode)
	}

	// 2. Desktop v1.9.2 omits platform -> still 200, inferred from OSVersion.
	respMac, _ := doJSON(t, app, "/api/cad/telemetry", map[string]string{
		"install_id":  "mac-anon-1",
		"event_type":  "app_open",
		"app_version": "1.9.2",
		"os_version":  "macOS 15.2",
	})
	if respMac.StatusCode != http.StatusOK {
		t.Fatalf("desktop v1.9.2 telemetry status = %d, want 200", respMac.StatusCode)
	}
	if len(store.events) != 2 {
		t.Fatalf("events = %d, want 2", len(store.events))
	}
	if store.events[0].Platform == nil || *store.events[0].Platform != "android" {
		t.Fatalf("event 0 platform = %v, want android", store.events[0].Platform)
	}
	if store.events[1].Platform == nil || *store.events[1].Platform != "macos" {
		t.Fatalf("event 1 inferred platform = %v, want macos", store.events[1].Platform)
	}
}

func TestCADRateLimiter_CGNATIPAndPerLicenseKeyBucket(t *testing.T) {
	store := newFakeCADStore()
	store.addLicense(&model.CADLicense{LicenseKey: "KEY-RL-1", Status: "active", Platform: "universal", DeviceLimit: 3})
	store.addLicense(&model.CADLicense{LicenseKey: "KEY-RL-2", Status: "active", Platform: "universal", DeviceLimit: 3})
	h := &CADHandler{repo: store, auditLog: &noopAudit{}}

	ipLimit := mw.NewIPRateLimiter(5, time.Minute, false)
	keyLimit := mw.NewIPRateLimiter(2, time.Minute, false)

	app := fiber.New(fiber.Config{ErrorHandler: globalErrorHandler})
	app.Post("/api/cad/revalidate", ipLimit.MiddlewareBy(mw.ClientIPKey), keyLimit.MiddlewareBy(cadLicenseRateLimitKey), h.Revalidate)

	// 2 requests for KEY-RL-1 pass; 3rd request for KEY-RL-1 hits per-key 429 even from a different XFF IP.
	for i := 1; i <= 3; i++ {
		b, _ := json.Marshal(model.CADRevalidateRequest{LicenseKey: "KEY-RL-1", DeviceHash: "d1", Platform: "android"})
		req := httptest.NewRequest(http.MethodPost, "/api/cad/revalidate", bytes.NewReader(b))
		req.Header.Set("Content-Type", "application/json")
		resp, err := app.Test(req, fiber.TestConfig{Timeout: 5 * time.Second})
		if err != nil {
			t.Fatalf("app.Test: %v", err)
		}
		want := http.StatusOK
		if i == 3 {
			want = http.StatusTooManyRequests
		}
		if resp.StatusCode != want {
			t.Fatalf("KEY-RL-1 attempt %d status = %d, want %d", i, resp.StatusCode, want)
		}
	}

	// Meanwhile, another user on the same CGNAT IP with KEY-RL-2 still succeeds (under IP limit of 5).
	b2, _ := json.Marshal(model.CADRevalidateRequest{LicenseKey: "KEY-RL-2", DeviceHash: "d2", Platform: "android"})
	req2 := httptest.NewRequest(http.MethodPost, "/api/cad/revalidate", bytes.NewReader(b2))
	req2.Header.Set("Content-Type", "application/json")
	resp2, err := app.Test(req2, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	if resp2.StatusCode != http.StatusOK {
		t.Fatalf("KEY-RL-2 on same CGNAT IP status = %d, want 200", resp2.StatusCode)
	}
}
