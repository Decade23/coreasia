package handler

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/coreasia/gateway/internal/auth"
	mw "github.com/coreasia/gateway/internal/middleware"
	"github.com/coreasia/gateway/internal/model"
	"github.com/coreasia/gateway/internal/rbac"
	"github.com/coreasia/gateway/internal/service"
	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
)

type stubCADPlayService struct {
	overview  *model.CADPlayOverview
	syncErr   error
	rtdnToken string
	reviews   map[string]model.CADPlayReviewRow
	rtdnSeen  map[string]bool
	syncCalls int
}

func newStubCADPlayService() *stubCADPlayService {
	ov := &model.CADPlayOverview{
		PackageName: "id.coreasia.downloader",
		ProductID:   "cad_android_pro_lifetime",
		Sync: model.CADPlaySyncInfo{
			GCSConfigured:        true,
			PublisherConfigured:  true,
			RTDNSecretConfigured: true,
		},
	}
	ov.NormalizeSlices()
	return &stubCADPlayService{
		overview:  ov,
		rtdnToken: "rtdn-shared-secret-token",
		reviews:   map[string]model.CADPlayReviewRow{},
		rtdnSeen:  map[string]bool{},
	}
}

func (s *stubCADPlayService) Overview(_ context.Context) (*model.CADPlayOverview, error) {
	cp := *s.overview
	cp.NormalizeSlices()
	return &cp, nil
}

func (s *stubCADPlayService) Sync(_ context.Context) error {
	s.syncCalls++
	return s.syncErr
}

func (s *stubCADPlayService) ReplyReview(_ context.Context, reviewID, replyText string) (*model.CADPlayReviewRow, error) {
	clean := strings.TrimSpace(replyText)
	if n := len([]rune(clean)); n < 1 || n > 350 {
		return nil, service.ErrInvalidReplyLength
	}
	rev, ok := s.reviews[reviewID]
	if !ok {
		return nil, service.ErrPlayReviewNotFound
	}
	now := time.Date(2026, 12, 25, 6, 30, 0, 0, time.UTC)
	rev.ReplyText = &clean
	rev.RepliedAt = &now
	s.reviews[reviewID] = rev
	return &rev, nil
}

func (s *stubCADPlayService) VerifyRTDNToken(candidate string) (bool, bool) {
	if s.rtdnToken == "" {
		return false, false
	}
	return true, candidate != "" && candidate == s.rtdnToken
}

func (s *stubCADPlayService) HandleRTDN(_ context.Context, rawBody []byte) (*service.CADPlayRTDNResult, error) {
	var env struct {
		Message struct {
			Data      string `json:"data"`
			MessageID string `json:"messageId"`
		} `json:"message"`
	}
	if json.Unmarshal(rawBody, &env) != nil || env.Message.MessageID == "" || env.Message.Data == "" {
		return nil, service.ErrInvalidRTDNPayload
	}
	raw, err := base64.StdEncoding.DecodeString(env.Message.Data)
	if err != nil {
		return nil, service.ErrInvalidRTDNPayload
	}
	var payload map[string]any
	if json.Unmarshal(raw, &payload) != nil {
		return nil, service.ErrInvalidRTDNPayload
	}
	if s.rtdnSeen[env.Message.MessageID] {
		return &service.CADPlayRTDNResult{Received: true, Duplicate: true}, nil
	}
	s.rtdnSeen[env.Message.MessageID] = true
	return &service.CADPlayRTDNResult{Received: true, Kind: "one_time_product", NotificationType: 1}, nil
}

type recordedAudit struct {
	action     string
	resource   string
	resourceID string
}

type recordingAuditLogger struct {
	entries []recordedAudit
}

func (a *recordingAuditLogger) LogAction(_ context.Context, _ *uuid.UUID, _ *string, action, resource string, resourceID *string, _ *string, _ string) {
	rid := ""
	if resourceID != nil {
		rid = *resourceID
	}
	a.entries = append(a.entries, recordedAudit{action: action, resource: resource, resourceID: rid})
}

func buildCADPlayTestApp(t *testing.T, playSvc *stubCADPlayService, cadStore *fakeCADStore) (*fiber.App, *auth.JWTProvider, *recordingAuditLogger) {
	t.Helper()
	jwtProv := auth.NewJWTProvider("test-jwt-secret-minimum-32-bytes-long-12345", time.Hour, 24*time.Hour, "coreasia-gateway")
	audit := &recordingAuditLogger{}
	playHandler := NewCADPlayHandler(playSvc, audit)
	cadHandler := &CADHandler{repo: cadStore, auditLog: audit}

	app := fiber.New(fiber.Config{ErrorHandler: globalErrorHandler})
	api := app.Group("/api")
	admin := api.Group("/admin", mw.AuthMiddleware(jwtProv))

	admin.Get("/cad/play/overview", mw.RequirePermission(rbac.CADAnalyticsView), playHandler.Overview)
	admin.Post("/cad/play/sync", mw.RequirePermission(rbac.CADLicensesUpdate), playHandler.Sync)
	admin.Post("/cad/play/reviews/:reviewId/reply", mw.RequirePermission(rbac.CADLicensesUpdate), playHandler.ReplyReview)

	cadPublicIPLimit := mw.NewIPRateLimiter(150, time.Minute, true)
	cadLicenseKeyLimit := mw.NewIPRateLimiter(30, time.Minute, true)
	api.Post("/cad/revalidate", cadPublicIPLimit.MiddlewareBy(mw.ClientIPKey), cadLicenseKeyLimit.MiddlewareBy(cadLicenseRateLimitKey), cadHandler.Revalidate)
	api.Post("/cad/validate", cadPublicIPLimit.MiddlewareBy(mw.ClientIPKey), cadLicenseKeyLimit.MiddlewareBy(cadLicenseRateLimitKey), cadHandler.Revalidate)
	api.Post("/cad/play/rtdn", playHandler.RTDNWebhook)

	return app, jwtProv, audit
}

func issueTestAdminToken(t *testing.T, jwtProv *auth.JWTProvider, role string) string {
	t.Helper()
	pair, err := jwtProv.GenerateTokenPair(uuid.New(), "console-operator", role, "Test Admin", true, 1)
	if err != nil {
		t.Fatalf("generate token: %v", err)
	}
	return pair.AccessToken
}

func TestCADPlayHandler_OverviewLockedContractAndEmptyArrays(t *testing.T) {
	svc := newStubCADPlayService()
	app, jwtProv, _ := buildCADPlayTestApp(t, svc, newFakeCADStore())

	// 1. Unauthenticated -> 401
	reqUnauth := httptest.NewRequest(http.MethodGet, "/api/admin/cad/play/overview", nil)
	resUnauth, err := app.Test(reqUnauth)
	if err != nil || resUnauth.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 unauthenticated, got %v err=%v", resUnauth, err)
	}

	// 2. Authenticated admin (has cad:analytics:view) -> 200 with exact locked JSON keys & non-null slices
	adminTok := issueTestAdminToken(t, jwtProv, "admin")
	req := httptest.NewRequest(http.MethodGet, "/api/admin/cad/play/overview", nil)
	req.Header.Set("Authorization", "Bearer "+adminTok)
	res, err := app.Test(req)
	if err != nil || res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200, got %v err=%v", res, err)
	}
	rawBytes, _ := io.ReadAll(res.Body)
	rawJSON := string(rawBytes)

	// Verify zero null arrays on empty overview
	for _, arrayKey := range []string{
		`"top_issues":[]`,
		`"daily_installs":[]`,
		`"store_by_source":[]`,
		`"by_country":[]`,
		`"recent_orders":[]`,
		`"reviews":[]`,
	} {
		if !strings.Contains(rawJSON, arrayKey) {
			t.Fatalf("expected non-null empty array %s in JSON: %s", arrayKey, rawJSON)
		}
	}

	var envelope struct {
		Data map[string]any `json:"data"`
	}
	if err := json.Unmarshal(rawBytes, &envelope); err != nil {
		t.Fatalf("unmarshal overview: %v", err)
	}
	for _, topKey := range []string{
		"package_name", "product_id", "sync", "kpis", "vitals",
		"daily_installs", "store_by_source", "by_country", "recent_orders", "reviews",
	} {
		if _, ok := envelope.Data[topKey]; !ok {
			t.Fatalf("missing locked top-level key %q in overview", topKey)
		}
	}
	syncMap := envelope.Data["sync"].(map[string]any)
	for _, k := range []string{"gcs_configured", "publisher_configured", "rtdn_secret_configured", "last_attempt", "last_success", "error"} {
		if _, ok := syncMap[k]; !ok {
			t.Fatalf("missing sync.%s", k)
		}
	}
	kpisMap := envelope.Data["kpis"].(map[string]any)
	for _, k := range []string{
		"active_devices", "installs_30d", "uninstalls_30d",
		"store_visitors_30d", "store_acquisitions_30d", "store_cvr_pct",
		"purchases_total", "purchases_30d", "refunds_30d", "avg_rating", "reviews_count",
	} {
		if _, ok := kpisMap[k]; !ok {
			t.Fatalf("missing kpis.%s", k)
		}
	}
	vitalsMap := envelope.Data["vitals"].(map[string]any)
	for _, k := range []string{
		"crash_rate_pct", "anr_rate_pct", "slow_start_rate_pct",
		"stuck_wakelock_rate_pct", "distinct_users_7d", "fresh_until", "top_issues",
	} {
		if _, ok := vitalsMap[k]; !ok {
			t.Fatalf("missing vitals.%s", k)
		}
	}
}

func TestCADPlayHandler_SyncAndReplyRBACValidationAndAudit(t *testing.T) {
	svc := newStubCADPlayService()
	svc.reviews["gp:AOqpTOH123"] = model.CADPlayReviewRow{
		ReviewID:   "gp:AOqpTOH123",
		AuthorName: "Rina",
		StarRating: 5,
		Comment:    "Mantap cepat!",
		ReviewedAt: time.Date(2026, 12, 24, 9, 0, 0, 0, time.UTC),
	}
	app, jwtProv, audit := buildCADPlayTestApp(t, svc, newFakeCADStore())

	adminTok := issueTestAdminToken(t, jwtProv, "admin")
	superTok := issueTestAdminToken(t, jwtProv, "super_admin")

	// admin role lacks cad:licenses:update -> 403 on sync & reply
	for _, path := range []string{"/api/admin/cad/play/sync", "/api/admin/cad/play/reviews/gp%3AAOqpTOH123/reply"} {
		req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(`{"reply_text":"Halo"}`))
		req.Header.Set("Authorization", "Bearer "+adminTok)
		req.Header.Set("Content-Type", "application/json")
		res, _ := app.Test(req)
		if res.StatusCode != http.StatusForbidden {
			t.Fatalf("expected 403 for non-super_admin on %s, got %d", path, res.StatusCode)
		}
	}

	// super_admin POST /api/admin/cad/play/sync -> 200 + audit
	reqSync := httptest.NewRequest(http.MethodPost, "/api/admin/cad/play/sync", nil)
	reqSync.Header.Set("Authorization", "Bearer "+superTok)
	resSync, err := app.Test(reqSync)
	if err != nil || resSync.StatusCode != http.StatusOK || svc.syncCalls != 1 {
		t.Fatalf("sync failed: status=%d calls=%d err=%v", resSync.StatusCode, svc.syncCalls, err)
	}

	// Reply validation: >350 runes -> 400
	tooLongBody, _ := json.Marshal(map[string]string{"reply_text": strings.Repeat("א", 351)})
	reqLong := httptest.NewRequest(http.MethodPost, "/api/admin/cad/play/reviews/gp%3AAOqpTOH123/reply", bytes.NewReader(tooLongBody))
	reqLong.Header.Set("Authorization", "Bearer "+superTok)
	reqLong.Header.Set("Content-Type", "application/json")
	resLong, _ := app.Test(reqLong)
	if resLong.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 on 351-rune reply, got %d", resLong.StatusCode)
	}

	// Valid 350-rune limit reply with URL-encoded reviewId -> 200 + audit
	reqReply := httptest.NewRequest(http.MethodPost, "/api/admin/cad/play/reviews/gp%3AAOqpTOH123/reply",
		strings.NewReader(`{"reply_text":"Terima kasih atas ulasannya!"}`))
	reqReply.Header.Set("Authorization", "Bearer "+superTok)
	reqReply.Header.Set("Content-Type", "application/json")
	resReply, _ := app.Test(reqReply)
	if resReply.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(resReply.Body)
		t.Fatalf("expected 200 on valid reply, got %d: %s", resReply.StatusCode, string(raw))
	}

	if len(audit.entries) != 2 || audit.entries[0].action != "play_sync" || audit.entries[1].action != "reply_review" {
		t.Fatalf("expected play_sync + reply_review audits, got %+v", audit.entries)
	}
}

func TestCADPlayHandler_RTDNWebhookSecurityAndIdempotency(t *testing.T) {
	svc := newStubCADPlayService()
	app, _, _ := buildCADPlayTestApp(t, svc, newFakeCADStore())

	validData := base64.StdEncoding.EncodeToString([]byte(`{"version":"1.0","packageName":"id.coreasia.downloader","oneTimeProductNotification":{"notificationType":1,"purchaseToken":"tok123","sku":"cad_android_pro_lifetime"}}`))
	validPayload := `{"message":{"messageId":"m-42","data":"` + validData + `"}}`

	// 1. Unconfigured secret -> 503
	svc.rtdnToken = ""
	req503 := httptest.NewRequest(http.MethodPost, "/api/cad/play/rtdn?token=anything", strings.NewReader(validPayload))
	req503.Header.Set("Content-Type", "application/json")
	res503, _ := app.Test(req503)
	if res503.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 when RTDN token unconfigured, got %d", res503.StatusCode)
	}

	// 2. Wrong token -> 401
	svc.rtdnToken = "super-secret-rtdn"
	req401 := httptest.NewRequest(http.MethodPost, "/api/cad/play/rtdn?token=wrong", strings.NewReader(validPayload))
	req401.Header.Set("Content-Type", "application/json")
	res401, _ := app.Test(req401)
	if res401.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 on invalid RTDN token, got %d", res401.StatusCode)
	}

	// 3. Valid ?token= -> 200
	req200 := httptest.NewRequest(http.MethodPost, "/api/cad/play/rtdn?token=super-secret-rtdn", strings.NewReader(validPayload))
	req200.Header.Set("Content-Type", "application/json")
	res200, _ := app.Test(req200)
	if res200.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on valid ?token=, got %d", res200.StatusCode)
	}

	// 4. Valid Authorization: Bearer <token> with duplicate messageId -> 200 duplicate:true
	reqBearer := httptest.NewRequest(http.MethodPost, "/api/cad/play/rtdn", strings.NewReader(validPayload))
	reqBearer.Header.Set("Authorization", "Bearer super-secret-rtdn")
	reqBearer.Header.Set("Content-Type", "application/json")
	resBearer, _ := app.Test(reqBearer)
	if resBearer.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on Bearer RTDN token, got %d", resBearer.StatusCode)
	}
	raw, _ := io.ReadAll(resBearer.Body)
	if !strings.Contains(string(raw), `"duplicate":true`) {
		t.Fatalf("expected duplicate:true on repeated messageId, got %s", string(raw))
	}
}

func TestCADHandler_DesktopV2ValidateRouteAlias(t *testing.T) {
	cadStore := newFakeCADStore()
	lic := &model.CADLicense{
		ID:          uuid.New(),
		LicenseKey:  "CAD-PRO-V2-KEY-0001",
		Tier:        "lifetime",
		Status:      "active",
		Platform:    "universal",
		Product:     "cad",
		DeviceLimit: 2,
	}
	cadStore.addLicense(lic)
	cadStore.addInstall(&model.CADInstallation{
		ID:         uuid.New(),
		LicenseID:  &lic.ID,
		DeviceHash: "rust-desktop-v2-devhash-abc",
		Platform:   "macos",
	})

	app, _, _ := buildCADPlayTestApp(t, newStubCADPlayService(), cadStore)

	body := `{"license_key":"CAD-PRO-V2-KEY-0001","device_hash":"rust-desktop-v2-devhash-abc","platform":"macos"}`
	req := httptest.NewRequest(http.MethodPost, "/api/cad/validate", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	res, err := app.Test(req)
	if err != nil || res.StatusCode != http.StatusOK {
		t.Fatalf("POST /api/cad/validate failed: status=%d err=%v", res.StatusCode, err)
	}
	raw, _ := io.ReadAll(res.Body)
	if !strings.Contains(string(raw), `"valid":true`) || !strings.Contains(string(raw), `"status":"active"`) {
		t.Fatalf("unexpected /api/cad/validate body: %s", string(raw))
	}
}

func TestMigration000025_SchemaInvariants(t *testing.T) {
	upBytes, err := os.ReadFile("../../migrations/000025_cad_play_console.up.sql")
	if err != nil {
		t.Fatalf("read 000025 up.sql: %v", err)
	}
	downBytes, err := os.ReadFile("../../migrations/000025_cad_play_console.down.sql")
	if err != nil {
		t.Fatalf("read 000025 down.sql: %v", err)
	}
	up := strings.ToUpper(string(upBytes))
	down := strings.ToUpper(string(downBytes))

	for _, tbl := range []string{
		"CAD_PLAY_DAILY",
		"CAD_PLAY_STORE_SOURCES",
		"CAD_PLAY_COUNTRY_DAILY",
		"CAD_PLAY_ORDERS",
		"CAD_PLAY_RTDN_EVENTS",
		"CAD_PLAY_REVIEWS",
		"CAD_PLAY_VITALS_SNAPSHOT",
	} {
		if !strings.Contains(up, "PUBLIC."+tbl) {
			t.Fatalf("up.sql missing table %s", tbl)
		}
		if !strings.Contains(down, "DROP TABLE IF EXISTS PUBLIC."+tbl) {
			t.Fatalf("down.sql missing DROP TABLE IF EXISTS PUBLIC.%s", tbl)
		}
	}

	// Zero FLOAT / REAL / DOUBLE PRECISION columns allowed
	for _, forbidden := range []string{" FLOAT", " REAL", " DOUBLE PRECISION", "\tFLOAT"} {
		if strings.Contains(up, forbidden) {
			t.Fatalf("up.sql contains forbidden floating-point type %q", forbidden)
		}
	}
	// Never persist raw purchase_token column (only purchase_token_hash CHAR(64))
	if strings.Contains(up, "PURCHASE_TOKEN ") || strings.Contains(up, "PURCHASE_TOKEN\t") {
		t.Fatal("up.sql must NEVER define a raw purchase_token column")
	}
	if !strings.Contains(up, "PRICE_MICROS") || !strings.Contains(up, "BIGINT") {
		t.Fatal("up.sql must store price_micros as BIGINT")
	}
}
