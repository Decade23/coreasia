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

func (f *fakeCADStore) TouchInstallation(_ context.Context, id uuid.UUID, _, _ *string) error {
	for _, i := range f.installs {
		if i.ID == id {
			i.LastSeen = time.Now()
			i.Revoked = false
		}
	}
	return nil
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

func (f *fakeCADStore) ListInstallations(context.Context, *uuid.UUID, int) ([]model.CADInstallation, error) {
	return nil, nil
}

func (f *fakeCADStore) InsertEvent(_ context.Context, e *model.CADTelemetryRequest, _ *string) error {
	f.events = append(f.events, *e)
	return nil
}

func (f *fakeCADStore) Summary(context.Context) (*model.CADAnalyticsSummary, error) {
	return &model.CADAnalyticsSummary{}, nil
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
	app.Post("/api/cad/deactivate", h.Deactivate)
	app.Post("/api/cad/telemetry", h.Telemetry)
	// Admin routes: inject claims into context (bypass real auth middleware).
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

	for _, ev := range []string{"paywall_shown", "buy_click"} {
		resp, _ := doJSON(t, app, "/api/cad/telemetry", model.CADTelemetryRequest{
			InstallID: "inst-abc-123",
			EventType: ev,
			OSVersion: strPtr("Windows 11"),
		})
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("event %q status = %d, want 200", ev, resp.StatusCode)
		}
	}
	if len(store.events) != 2 {
		t.Fatalf("recorded events = %d, want 2", len(store.events))
	}

	resp, _ := doJSON(t, app, "/api/cad/telemetry", model.CADTelemetryRequest{
		InstallID: "inst-abc-123",
		EventType: "evil_unknown_event",
	})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("unknown event status = %d, want 400", resp.StatusCode)
	}
}
