package handler

import (
	"context"
	"crypto/sha512"
	"encoding/hex"
	"net/http"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/coreasia/gateway/internal/config"
	"github.com/coreasia/gateway/internal/model"
	"github.com/coreasia/gateway/internal/service"
	"github.com/gofiber/fiber/v3"
)

type stubMidtrans struct {
	configured bool
	real       *service.MidtransService
	lastInput  service.CreateCADPaymentInput
	result     *service.CreatePaymentResult
	err        error
}

func (s *stubMidtrans) IsConfigured() bool { return s.configured }

func (s *stubMidtrans) CreateCADSnapTransaction(_ context.Context, input service.CreateCADPaymentInput) (*service.CreatePaymentResult, error) {
	s.lastInput = input
	if s.err != nil {
		return nil, s.err
	}
	return s.result, nil
}

func (s *stubMidtrans) VerifySignature(payload service.MidtransNotification) bool {
	return s.real.VerifySignature(payload)
}

func (s *stubMidtrans) MapPaymentStatus(status *service.MidtransTransactionStatus) (string, bool) {
	return s.real.MapPaymentStatus(status)
}

func newMidtransTestApp(h *CADHandler) *fiber.App {
	app := fiber.New(fiber.Config{ErrorHandler: globalErrorHandler})
	app.Post("/api/cad/checkout/midtrans", h.CreateMidtransCheckout)
	app.Post("/api/cad/purchase/midtrans", h.PurchaseWebhookMidtrans)
	return app
}

func signMidtrans(orderID, statusCode, grossAmount, serverKey string) string {
	sum := sha512.Sum512([]byte(orderID + statusCode + grossAmount + serverKey))
	return hex.EncodeToString(sum[:])
}

func TestCreateMidtransCheckout_DormantAndActive(t *testing.T) {
	t.Run("dormant when Midtrans not configured -> 503", func(t *testing.T) {
		h := &CADHandler{repo: newFakeCADStore(), signer: newTestSigner(t, 0x44)}
		app := newMidtransTestApp(h)

		resp, _ := doJSON(t, app, "/api/cad/checkout/midtrans", map[string]string{
			"email": "budi@example.id",
		})
		if resp.StatusCode != http.StatusServiceUnavailable {
			t.Fatalf("status = %d, want 503", resp.StatusCode)
		}
	})

	t.Run("configured returns snap token & checkout_url", func(t *testing.T) {
		stub := &stubMidtrans{
			configured: true,
			real:       service.NewMidtransService(config.MidtransConfig{ServerKey: "srv-key-1"}),
			result: &service.CreatePaymentResult{
				Reference:   "cad-order-123",
				Token:       "snap-tok-abc",
				CheckoutURL: "https://app.midtrans.com/snap/v4/redirection/snap-tok-abc",
			},
		}
		h := &CADHandler{repo: newFakeCADStore(), signer: newTestSigner(t, 0x44)}
		h.SetMidtrans(stub, "https://api.coreasia.id/api/cad/purchase/midtrans")
		app := newMidtransTestApp(h)

		resp, parsed := doJSON(t, app, "/api/cad/checkout/midtrans", map[string]string{
			"email": "budi@example.id",
			"name":  "Budi Santoso",
			"ref":   "fallback-id",
		})
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("status = %d, want 200", resp.StatusCode)
		}
		if dataField(parsed, "token") != "snap-tok-abc" {
			t.Fatalf("unexpected token: %v", dataField(parsed, "token"))
		}
		if stub.lastInput.CustomerEmail != "budi@example.id" || stub.lastInput.Ref != "fallback-id" {
			t.Fatalf("unexpected CreateCADPaymentInput: %+v", stub.lastInput)
		}
	})
}

func TestPurchaseWebhookMidtrans_SignatureSettlementAndRefundRevoke(t *testing.T) {
	const serverKey = "SB-Mid-server-test-key"
	store := newFakeCADStore()
	audit := &noopAudit{}
	mailer := &stubMailer{}
	stub := &stubMidtrans{
		configured: true,
		real:       service.NewMidtransService(config.MidtransConfig{ServerKey: serverKey}),
	}
	h := &CADHandler{
		repo:     store,
		auditLog: audit,
		email:    mailer,
		signer:   newTestSigner(t, 0x55),
	}
	h.SetMidtrans(stub, "")
	app := newMidtransTestApp(h)

	// 1. Invalid signature -> 401
	respBad, _ := doJSON(t, app, "/api/cad/purchase/midtrans", service.MidtransNotification{
		OrderID:           "cad-001",
		StatusCode:        "200",
		GrossAmount:       "299000.00",
		SignatureKey:      "deadbeef",
		TransactionStatus: "settlement",
		CustomField1:      "buyer@id.example",
	})
	if respBad.StatusCode != http.StatusUnauthorized {
		t.Fatalf("bad signature status = %d, want 401", respBad.StatusCode)
	}

	// 2. Valid settlement -> mints universal key, stores midtrans:<order_id>, sends dual Mac+Win email.
	sig := signMidtrans("cad-001", "200", "299000.00", serverKey)
	notif := service.MidtransNotification{
		OrderID:           "cad-001",
		StatusCode:        "200",
		GrossAmount:       "299000.00",
		SignatureKey:      sig,
		TransactionStatus: "settlement",
		CustomField1:      "buyer@id.example",
		CustomField2:      "Rina Putri",
		CustomField3:      "landing-id",
	}
	respOK, parsedOK := doJSON(t, app, "/api/cad/purchase/midtrans", notif)
	if respOK.StatusCode != http.StatusOK || dataField(parsedOK, "fulfilled") != true || dataField(parsedOK, "emailed") != true {
		t.Fatalf("settlement failed: status=%d body=%+v", respOK.StatusCode, parsedOK)
	}
	lic, _ := store.FindByOrderRef(context.Background(), "midtrans:cad-001")
	if lic == nil || lic.Platform != "universal" || lic.DeviceLimit != 2 {
		t.Fatalf("unexpected minted license: %+v", lic)
	}
	if lic.Notes == nil || !strings.Contains(*lic.Notes, "ref=landing-id") || !strings.Contains(*lic.Notes, "channel=midtrans-fallback") {
		t.Fatalf("unexpected notes: %v", lic.Notes)
	}
	if len(mailer.sent) != 1 || mailer.sent[0].delivery.WinDownloadURL == "" || mailer.sent[0].delivery.AndroidDownloadURL != "" {
		t.Fatalf("expected Mac+Win only email, got %+v", mailer.sent)
	}

	// 3. Duplicate settlement -> idempotent, zero extra email.
	respDup, parsedDup := doJSON(t, app, "/api/cad/purchase/midtrans", notif)
	if respDup.StatusCode != http.StatusOK || dataField(parsedDup, "duplicate") != true {
		t.Fatalf("duplicate failed: status=%d body=%+v", respDup.StatusCode, parsedDup)
	}
	if len(mailer.sent) != 1 {
		t.Fatalf("duplicate must not re-send email; sent=%d", len(mailer.sent))
	}

	// 4. Refund notification -> auto-revokes license + active devices + writes audit log.
	inst := &model.CADInstallation{LicenseID: &lic.ID, DeviceHash: "win-device-1", Platform: "windows"}
	store.addInstall(inst)
	notifRefund := service.MidtransNotification{
		OrderID:           "cad-001",
		StatusCode:        "200",
		GrossAmount:       "299000.00",
		SignatureKey:      sig,
		TransactionStatus: "refund",
	}
	respRev, parsedRev := doJSON(t, app, "/api/cad/purchase/midtrans", notifRefund)
	if respRev.StatusCode != http.StatusOK || dataField(parsedRev, "revoked") != true || dataField(parsedRev, "devices_revoked") != float64(1) {
		t.Fatalf("refund revoke failed: status=%d body=%+v", respRev.StatusCode, parsedRev)
	}
	if lic.Status != "revoked" || !inst.Revoked {
		t.Fatal("midtrans refund must revoke license and installation")
	}
	if audit.calls != 1 || audit.entries[0].action != "auto_revoke" {
		t.Fatalf("expected 1 auto_revoke audit entry, got %+v", audit.entries)
	}
}

func TestPurchaseWebhookMidtrans_IgnoresNonCADAndInvalidEmail(t *testing.T) {
	const serverKey = "SB-Mid-server-shared-key"
	store := newFakeCADStore()
	mailer := &stubMailer{}
	stub := &stubMidtrans{
		configured: true,
		real:       service.NewMidtransService(config.MidtransConfig{ServerKey: serverKey}),
	}
	h := &CADHandler{
		repo:   store,
		email:  mailer,
		signer: newTestSigner(t, 0x66),
	}
	h.SetMidtrans(stub, "")
	app := newMidtransTestApp(h)

	// 1. Signed SaaS onboarding order ("reg-<uuid>") with UUID in CustomField1 must be ignored.
	regOrderID := "reg-550e8400-e29b-41d4-a716-446655440000"
	respReg, parsedReg := doJSON(t, app, "/api/cad/purchase/midtrans", service.MidtransNotification{
		OrderID:           regOrderID,
		StatusCode:        "200",
		GrossAmount:       "499000.00",
		SignatureKey:      signMidtrans(regOrderID, "200", "499000.00", serverKey),
		TransactionStatus: "settlement",
		CustomField1:      "550e8400-e29b-41d4-a716-446655440000",
	})
	if respReg.StatusCode != http.StatusOK || dataField(parsedReg, "ignored") != "non_cad_order" {
		t.Fatalf("SaaS reg-* order not ignored: status=%d body=%+v", respReg.StatusCode, parsedReg)
	}
	if len(store.licenses) != 0 || len(mailer.sent) != 0 {
		t.Fatalf("SaaS order must NEVER mint a CAD license or send email: licenses=%d emails=%d", len(store.licenses), len(mailer.sent))
	}

	// 2. Signed cad-* order with malformed non-email CustomField1 must be ignored.
	badOrderID := "cad-bad-email-01"
	respBad, parsedBad := doJSON(t, app, "/api/cad/purchase/midtrans", service.MidtransNotification{
		OrderID:           badOrderID,
		StatusCode:        "200",
		GrossAmount:       "299000.00",
		SignatureKey:      signMidtrans(badOrderID, "200", "299000.00", serverKey),
		TransactionStatus: "settlement",
		CustomField1:      "not-an-email-uuid",
	})
	if respBad.StatusCode != http.StatusOK || dataField(parsedBad, "ignored") != "invalid email" {
		t.Fatalf("invalid email not ignored: status=%d body=%+v", respBad.StatusCode, parsedBad)
	}
	if len(store.licenses) != 0 {
		t.Fatalf("invalid email must not mint license; got %d", len(store.licenses))
	}
}

func TestResolveCADMidtransNotificationURL(t *testing.T) {
	cases := []struct {
		name     string
		explicit string
		shared   string
		isProd   bool
		want     string
	}{
		{
			name:     "explicit CAD URL wins",
			explicit: "https://custom.coreasia.id/api/cad/purchase/midtrans",
			shared:   "https://api.coreasia.id/api/onboarding/webhook",
			isProd:   true,
			want:     "https://custom.coreasia.id/api/cad/purchase/midtrans",
		},
		{
			name:   "derives CAD webhook path from SaaS onboarding URL",
			shared: "https://api.coreasia.id/api/onboarding/webhook",
			isProd: true,
			want:   "https://api.coreasia.id/api/cad/purchase/midtrans",
		},
		{
			name:   "preserves staging host from SaaS URL without leaking /onboarding/webhook",
			shared: "https://staging-api.coreasia.id:8443/api/onboarding/webhook",
			isProd: false,
			want:   "https://staging-api.coreasia.id:8443/api/cad/purchase/midtrans",
		},
		{
			name:   "defaults to production CAD webhook URL when isProd=true and unset",
			isProd: true,
			want:   "https://api.coreasia.id/api/cad/purchase/midtrans",
		},
		{
			name:   "empty in sandbox/dev when both unset",
			isProd: false,
			want:   "",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := resolveCADMidtransNotificationURL(tc.explicit, tc.shared, tc.isProd); got != tc.want {
				t.Fatalf("resolveCADMidtransNotificationURL = %q, want %q", got, tc.want)
			}
		})
	}
}

func TestTruncateRunes_UTF8Safe(t *testing.T) {
	in := strings.Repeat("あ", 130)
	out := truncateRunes(in, 120)
	if !utf8.ValidString(out) {
		t.Fatal("truncateRunes produced invalid UTF-8")
	}
	if utf8.RuneCountInString(out) != 120 {
		t.Fatalf("rune count = %d, want 120", utf8.RuneCountInString(out))
	}
}
