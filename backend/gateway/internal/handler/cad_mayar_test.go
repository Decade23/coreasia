package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coreasia/gateway/internal/model"
	"github.com/gofiber/fiber/v3"
)

// stubVerifier is a test double for mayarVerifier.
type stubVerifier struct {
	paid   bool
	err    error
	called bool
	lastID string
}

func (s *stubVerifier) VerifyTransactionPaid(_ context.Context, txnID string) (bool, error) {
	s.called = true
	s.lastID = txnID
	return s.paid, s.err
}

func TestCallbackVerifiedGating(t *testing.T) {
	cases := []struct {
		name        string
		mayarVerify bool
		verifier    *stubVerifier // nil → no client injected
		want        bool
		wantCalled  bool // whether the verifier should have been invoked
	}{
		{
			name:        "verify disabled: passes without calling verifier",
			mayarVerify: false,
			verifier:    &stubVerifier{paid: false}, // would say NO, but must be ignored
			want:        true,
			wantCalled:  false,
		},
		{
			name:        "verify enabled, transaction paid: passes",
			mayarVerify: true,
			verifier:    &stubVerifier{paid: true},
			want:        true,
			wantCalled:  true,
		},
		{
			name:        "verify enabled, transaction NOT paid: rejected",
			mayarVerify: true,
			verifier:    &stubVerifier{paid: false},
			want:        false,
			wantCalled:  true,
		},
		{
			name:        "verify enabled, API error: rejected (fail closed)",
			mayarVerify: true,
			verifier:    &stubVerifier{err: errors.New("boom")},
			want:        false,
			wantCalled:  true,
		},
		{
			name:        "verify enabled, no client: rejected (fail closed)",
			mayarVerify: true,
			verifier:    nil,
			want:        false,
			wantCalled:  false,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := &CADHandler{mayarVerify: tc.mayarVerify}
			if tc.verifier != nil {
				h.mayar = tc.verifier
			}
			got := h.callbackVerified(context.Background(), "txn_abc123", "buyer@example.com")
			if got != tc.want {
				t.Fatalf("callbackVerified = %v, want %v", got, tc.want)
			}
			if tc.verifier != nil && tc.verifier.called != tc.wantCalled {
				t.Fatalf("verifier called = %v, want %v", tc.verifier.called, tc.wantCalled)
			}
		})
	}
}

func TestParseMayarWebhook(t *testing.T) {
	body := []byte(`{
		"event": "payment.received",
		"data": {
			"id": "txn_abc123",
			"status": "SUCCESS",
			"customerEmail": "buyer@example.com",
			"customerName": "Budi",
			"amount": 99000,
			"productName": "CoreAsia Download Manager"
		}
	}`)

	p, err := parseMayarWebhook(body)
	if err != nil {
		t.Fatalf("parseMayarWebhook returned error: %v", err)
	}
	if p.Event != "payment.received" {
		t.Fatalf("unexpected event: %q", p.Event)
	}
	if p.Data.ID != "txn_abc123" {
		t.Fatalf("unexpected order id: %q", p.Data.ID)
	}
	if p.Data.CustomerEmail != "buyer@example.com" {
		t.Fatalf("unexpected email: %q", p.Data.CustomerEmail)
	}
	if p.Data.Amount != 99000 {
		t.Fatalf("unexpected amount: %d", p.Data.Amount)
	}
}

func TestParseMayarWebhookInvalidJSON(t *testing.T) {
	if _, err := parseMayarWebhook([]byte(`{not json`)); err == nil {
		t.Fatal("expected error for invalid JSON, got nil")
	}
}

func TestMayarIsPaid(t *testing.T) {
	cases := []struct {
		name   string
		event  string
		status string // raw JSON value for data.status
		want   bool
	}{
		{"success uppercase string", "payment.received", `"SUCCESS"`, true},
		{"paid string", "payment.received", `"paid"`, true},
		{"settlement string", "payment.received", `"settlement"`, true},
		{"boolean true", "payment.received", `true`, true},
		{"empty status defaults paid", "payment.received", ``, true},
		{"pending string not paid", "payment.received", `"pending"`, false},
		{"failed string not paid", "payment.received", `"FAILED"`, false},
		{"boolean false not paid", "payment.received", `false`, false},
		{"wrong event", "payment.reminder", `"SUCCESS"`, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			p := &MayarWebhookPayload{Event: tc.event}
			if tc.status != "" {
				p.Data.Status = []byte(tc.status)
			}
			if got := mayarIsPaid(p); got != tc.want {
				t.Fatalf("mayarIsPaid(event=%q,status=%q) = %v, want %v", tc.event, tc.status, got, tc.want)
			}
		})
	}
}

func newMayarTestApp(h *CADHandler) *fiber.App {
	app := fiber.New(fiber.Config{ErrorHandler: globalErrorHandler})
	app.Post("/api/cad/purchase/mayar", h.PurchaseWebhookMayar)
	return app
}

func postMayar(t *testing.T, app *fiber.App, token string, body string) (*http.Response, map[string]any) {
	t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/api/cad/purchase/mayar", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("X-Webhook-Token", token)
	}
	resp, err := app.Test(req, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	var parsed map[string]any
	_ = json.NewDecoder(resp.Body).Decode(&parsed)
	return resp, parsed
}

func TestPurchaseWebhookMayar_PoolFulfillmentAndRawVerify(t *testing.T) {
	store := newFakeCADStore()
	// Simulate a legacy macos/1 unsold pre-minted key in pool — AssignNextUnsoldLicense must upgrade it to universal/2.
	store.addLicense(&model.CADLicense{
		LicenseKey:  "CAD-POOL-001",
		Tier:        "lifetime",
		Status:      "active",
		Platform:    "macos",
		Product:     productCAD,
		DeviceLimit: 1,
	})
	verifier := &stubVerifier{paid: true}
	mailer := &stubMailer{}
	h := &CADHandler{
		repo:        store,
		email:       mailer,
		mayarSecret: "secret-mayar-tok",
		mayar:       verifier,
		mayarVerify: true,
	}
	app := newMayarTestApp(h)

	payload := `{
		"event": "payment.received",
		"data": {
			"id": "txn-raw-999",
			"status": "settled",
			"customerEmail": "andi@contoh.id",
			"customerName": "Andi Wijaya",
			"amount": 249000
		}
	}`

	resp, parsed := postMayar(t, app, "secret-mayar-tok", payload)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	if dataField(parsed, "fulfilled") != true || dataField(parsed, "emailed") != true {
		t.Fatalf("unexpected response data: %+v", parsed)
	}
	// CRITICAL: verifier MUST receive raw txnID without "mayar:" prefix.
	if !verifier.called || verifier.lastID != "txn-raw-999" {
		t.Fatalf("verifier called=%v lastID=%q, want true / %q", verifier.called, verifier.lastID, "txn-raw-999")
	}
	// DB row must be stored with "mayar:" prefix, universal/2, holder_name, channel note.
	lic, _ := store.FindByOrderRef(context.Background(), "mayar:txn-raw-999")
	if lic == nil {
		t.Fatal("expected license stored with order_ref=mayar:txn-raw-999")
	}
	if lic.Platform != "universal" || lic.DeviceLimit != 2 {
		t.Fatalf("platform=%q limit=%d, want universal/2", lic.Platform, lic.DeviceLimit)
	}
	if lic.HolderName == nil || *lic.HolderName != "Andi Wijaya" {
		t.Fatalf("holder_name=%v, want Andi Wijaya", lic.HolderName)
	}
	if lic.Notes == nil || !strings.Contains(*lic.Notes, "channel=mayar-id") {
		t.Fatalf("notes=%v, want channel=mayar-id", lic.Notes)
	}
	// Desktop email must carry BOTH Mac & Windows download links and NO Android APK.
	if len(mailer.sent) != 1 {
		t.Fatalf("emails sent = %d, want 1", len(mailer.sent))
	}
	if mailer.sent[0].delivery.MacDownloadURL == "" || mailer.sent[0].delivery.WinDownloadURL == "" || mailer.sent[0].delivery.AndroidDownloadURL != "" {
		t.Fatalf("expected Mac+Win only download links, got %+v", mailer.sent[0].delivery)
	}

	// Duplicate webhook must NOT send a second email or claim a second key.
	resp2, parsed2 := postMayar(t, app, "secret-mayar-tok", payload)
	if resp2.StatusCode != http.StatusOK {
		t.Fatalf("duplicate status = %d, want 200", resp2.StatusCode)
	}
	if dataField(parsed2, "duplicate") != true || dataField(parsed2, "emailed") != false {
		t.Fatalf("unexpected duplicate response: %+v", parsed2)
	}
	if len(mailer.sent) != 1 {
		t.Fatalf("duplicate webhook must not re-send email; sent = %d", len(mailer.sent))
	}
}

func TestPurchaseWebhookMayar_TransientVerifyErrorReturns503(t *testing.T) {
	store := newFakeCADStore()
	verifier := &stubVerifier{err: errors.New("mayar timeout")}
	h := &CADHandler{
		repo:        store,
		mayarSecret: "tok",
		mayar:       verifier,
		mayarVerify: true,
	}
	app := newMayarTestApp(h)

	resp, _ := postMayar(t, app, "tok", `{"event":"payment.received","data":{"id":"txn-503","status":"settled","customerEmail":"a@b.id"}}`)
	if resp.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503 on transient verify error", resp.StatusCode)
	}
}

func TestPurchaseWebhookMayar_PoolExhaustedFallbackMintAndNilMailer(t *testing.T) {
	store := newFakeCADStore() // empty pool
	signer := newTestSigner(t, 0x11)
	h := &CADHandler{
		repo:        store,
		signer:      signer,
		mayarSecret: "tok",
		mayarVerify: false,
		// email intentionally nil — must not panic!
	}
	app := newMayarTestApp(h)

	body := `{"event":"payment.received","data":{"id":"txn-fallback-1","status":"settled","customerEmail":"fallback@b.id","customerName":"Sari"}}`
	resp, parsed := postMayar(t, app, "tok", body)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	if dataField(parsed, "fulfilled") != true {
		t.Fatalf("expected fulfilled=true via fallback mint, got %+v", parsed)
	}
	lic, _ := store.FindByOrderRef(context.Background(), "mayar:txn-fallback-1")
	if lic == nil || lic.Platform != "universal" || lic.DeviceLimit != 2 {
		t.Fatalf("unexpected fallback license: %+v", lic)
	}
	if lic.Notes == nil || !strings.Contains(*lic.Notes, "fallback=mint") {
		t.Fatalf("expected fallback=mint note, got %v", lic.Notes)
	}
	// Duplicate retry after fallback mint must be idempotent.
	resp2, parsed2 := postMayar(t, app, "tok", body)
	if resp2.StatusCode != http.StatusOK || dataField(parsed2, "duplicate") != true {
		t.Fatalf("expected duplicate=true on retry, got status=%d body=%+v", resp2.StatusCode, parsed2)
	}
}

func TestPurchaseWebhookMayar_StandaloneAndroidSKU(t *testing.T) {
	store := newFakeCADStore()
	// Seed 1 unsold Desktop pool key to prove Android purchases NEVER consume the Desktop pool.
	desktopPool := &model.CADLicense{
		LicenseKey:  "CAD-DESK-POOL-KEEP",
		Tier:        "lifetime",
		Status:      "active",
		Platform:    "universal",
		Product:     productCAD,
		DeviceLimit: 2,
	}
	store.addLicense(desktopPool)

	mailer := &stubMailer{}
	h := &CADHandler{
		repo:                  store,
		email:                 mailer,
		signer:                newTestSigner(t, 0x88),
		mayarSecret:           "tok",
		mayarVerify:           false,
		cadAndroidMayarProdID: "prod-android-99k",
	}
	app := newMayarTestApp(h)

	// 1. Detected via productId match.
	bodyByID := `{
		"event": "payment.received",
		"data": {
			"id": "txn-and-001",
			"status": "SUCCESS",
			"customerEmail": "android1@contoh.id",
			"customerName": "Dewi",
			"amount": 99000,
			"productId": "prod-android-99k",
			"productName": "CoreAsia Download Manager"
		}
	}`
	resp1, parsed1 := postMayar(t, app, "tok", bodyByID)
	if resp1.StatusCode != http.StatusOK || dataField(parsed1, "fulfilled") != true || dataField(parsed1, "emailed") != true {
		t.Fatalf("android by productId failed: status=%d body=%+v", resp1.StatusCode, parsed1)
	}
	lic1, _ := store.FindByOrderRef(context.Background(), "mayar:txn-and-001")
	if lic1 == nil || lic1.Product != productCADAndroid || lic1.Platform != "android" || lic1.DeviceLimit != 1 {
		t.Fatalf("unexpected android license: %+v", lic1)
	}
	if lic1.Notes == nil || !strings.Contains(*lic1.Notes, "channel=mayar-android") {
		t.Fatalf("notes=%v, want channel=mayar-android", lic1.Notes)
	}
	if len(mailer.sent) != 1 || mailer.sent[0].delivery.AndroidDownloadURL == "" || mailer.sent[0].delivery.MacDownloadURL != "" || mailer.sent[0].delivery.WinDownloadURL != "" {
		t.Fatalf("Mayar Android email must be Android-only: %+v", mailer.sent)
	}
	// Desktop pool key MUST remain completely untouched (unassigned).
	if desktopPool.OrderRef != nil || desktopPool.Email != nil {
		t.Fatalf("CRITICAL: Android Mayar webhook must NOT consume Desktop unsold pool: %+v", desktopPool)
	}

	// 2. Duplicate retry is idempotent (no second key, no second email).
	respDup, parsedDup := postMayar(t, app, "tok", bodyByID)
	if respDup.StatusCode != http.StatusOK || dataField(parsedDup, "duplicate") != true || len(mailer.sent) != 1 {
		t.Fatalf("duplicate android Mayar webhook failed: status=%d body=%+v sent=%d", respDup.StatusCode, parsedDup, len(mailer.sent))
	}

	// 3. Detected via productName containing "android" (even without productId).
	bodyByName := `{
		"event": "payment.received",
		"data": {
			"id": "txn-and-002",
			"status": "paid",
			"customerEmail": "android2@contoh.id",
			"amount": 99000,
			"productName": "CoreAsia Download Manager Android"
		}
	}`
	resp2, _ := postMayar(t, app, "tok", bodyByName)
	if resp2.StatusCode != http.StatusOK {
		t.Fatalf("android by productName status = %d, want 200", resp2.StatusCode)
	}
	lic2, _ := store.FindByOrderRef(context.Background(), "mayar:txn-and-002")
	if lic2 == nil || lic2.Product != productCADAndroid || lic2.Platform != "android" || lic2.DeviceLimit != 1 {
		t.Fatalf("unexpected android license via productName: %+v", lic2)
	}
	if desktopPool.OrderRef != nil {
		t.Fatal("Desktop pool must still be untouched")
	}
}
