package handler

import (
	"context"
	"crypto/sha512"
	"encoding/hex"
	"net/http"
	"strings"
	"testing"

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
	if len(mailer.sent) != 1 || mailer.sent[0].delivery.WinDownloadURL == "" {
		t.Fatalf("expected dual Mac+Win email, got %+v", mailer.sent)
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
