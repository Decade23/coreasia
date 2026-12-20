package handler

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/coreasia/gateway/internal/model"
	"github.com/gofiber/fiber/v3"
)

func newGumroadTestApp(h *CADHandler) *fiber.App {
	app := fiber.New(fiber.Config{ErrorHandler: globalErrorHandler})
	app.Post("/api/cad/purchase/gumroad", h.PurchaseWebhookGumroad)
	return app
}

func postGumroadForm(t *testing.T, app *fiber.App, token string, form url.Values) (*http.Response, map[string]any) {
	t.Helper()
	target := "/api/cad/purchase/gumroad"
	if token != "" {
		target += "?token=" + url.QueryEscape(token)
	}
	req := httptest.NewRequest(http.MethodPost, target, strings.NewReader(form.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := app.Test(req, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("app.Test: %v", err)
	}
	var parsed map[string]any
	_ = json.NewDecoder(resp.Body).Decode(&parsed)
	return resp, parsed
}

func TestPurchaseWebhookGumroad_CADPurchaseAttributionAndDualEmail(t *testing.T) {
	store := newFakeCADStore()
	mailer := &stubMailer{}
	h := &CADHandler{
		repo:          store,
		email:         mailer,
		signer:        newTestSigner(t, 0x22),
		mounterSigner: newTestSigner(t, 0x33),
		gumroadToken:  "gr-secret",
		gumroadSeller: "seller-123",
	}
	app := newGumroadTestApp(h)

	form := url.Values{
		"seller_id":                   {"seller-123"},
		"sale_id":                     {"sale-cad-001"},
		"email":                       {"buyer@global.io"},
		"full_name":                   {"Alex Rivera"},
		"permalink":                   {"coreasia-download-manager"},
		"url_params[ref]":             {"paywall-win;drop table"},
		"url_params[utm_source]":      {"reddit"},
		"url_params[utm_campaign]":    {"launch_2026"},
	}

	resp, parsed := postGumroadForm(t, app, "gr-secret", form)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	if dataField(parsed, "fulfilled") != true || dataField(parsed, "emailed") != true {
		t.Fatalf("unexpected data: %+v", parsed)
	}
	lic, _ := store.FindByOrderRef(context.Background(), "gumroad:sale-cad-001")
	if lic == nil {
		t.Fatal("expected CAD license row")
	}
	if lic.Product != productCAD || lic.Platform != "universal" || lic.DeviceLimit != 2 {
		t.Fatalf("unexpected CAD license fields: product=%q platform=%q limit=%d", lic.Product, lic.Platform, lic.DeviceLimit)
	}
	if lic.HolderName == nil || *lic.HolderName != "Alex Rivera" {
		t.Fatalf("holder_name = %v, want Alex Rivera", lic.HolderName)
	}
	if lic.Notes == nil || !strings.Contains(*lic.Notes, "ref=paywall-windroptable") || !strings.Contains(*lic.Notes, "utm_source=reddit") {
		t.Fatalf("unexpected sanitized attribution notes: %v", lic.Notes)
	}
	if len(mailer.sent) != 1 || mailer.sent[0].delivery.WinDownloadURL == "" || mailer.sent[0].delivery.MacDownloadURL == "" || mailer.sent[0].delivery.AndroidDownloadURL != "" {
		t.Fatalf("Desktop CAD email must contain Mac and Win links only (no Android): %+v", mailer.sent)
	}

	// Duplicate ping must be idempotent.
	resp2, parsed2 := postGumroadForm(t, app, "gr-secret", form)
	if resp2.StatusCode != http.StatusOK || dataField(parsed2, "duplicate") != true {
		t.Fatalf("expected duplicate=true, got status=%d body=%+v", resp2.StatusCode, parsed2)
	}
	if len(mailer.sent) != 1 {
		t.Fatalf("duplicate must not resend email; sent=%d", len(mailer.sent))
	}
}

func TestPurchaseWebhookGumroad_AttributionJSONAndReferrerFallback(t *testing.T) {
	store := newFakeCADStore()
	h := &CADHandler{
		repo:         store,
		signer:       newTestSigner(t, 0x22),
		gumroadToken: "gr-secret",
	}
	app := newGumroadTestApp(h)

	// JSON-encoded url_params
	form1 := url.Values{
		"sale_id":    {"sale-json-1"},
		"email":      {"a@b.com"},
		"permalink":  {"coreasia-download-manager"},
		"url_params": {`{"ref":"landing-en","utm_medium":"organic"}`},
	}
	resp1, _ := postGumroadForm(t, app, "gr-secret", form1)
	if resp1.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp1.StatusCode)
	}
	lic1, _ := store.FindByOrderRef(context.Background(), "gumroad:sale-json-1")
	if lic1 == nil || lic1.Notes == nil || *lic1.Notes != "ref=landing-en utm_medium=organic" {
		t.Fatalf("unexpected JSON url_params notes: %v", lic1.Notes)
	}

	// Host-only referrer fallback (strips path & query PII)
	form2 := url.Values{
		"sale_id":   {"sale-ref-2"},
		"email":     {"c@d.com"},
		"permalink": {"coreasia-download-manager"},
		"referrer":  {"https://CoreAsia.id/products/downloader?secret=token123"},
	}
	resp2, _ := postGumroadForm(t, app, "gr-secret", form2)
	if resp2.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp2.StatusCode)
	}
	lic2, _ := store.FindByOrderRef(context.Background(), "gumroad:sale-ref-2")
	if lic2 == nil || lic2.Notes == nil || *lic2.Notes != "referrer=coreasia.id" {
		t.Fatalf("unexpected host-only referrer notes: %v", lic2.Notes)
	}
}

func TestPurchaseWebhookGumroad_MounterIsolationAndTestPingAndSellerCheck(t *testing.T) {
	store := newFakeCADStore()
	mailer := &stubMailer{}
	h := &CADHandler{
		repo:          store,
		email:         mailer,
		signer:        newTestSigner(t, 0x22),
		mounterSigner: newTestSigner(t, 0x33),
		gumroadToken:  "gr-secret",
		gumroadSeller: "seller-123",
	}
	app := newGumroadTestApp(h)

	// 1. Mounter purchase -> macos/1 and Mac-only email (no Windows link).
	resp, _ := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id": {"seller-123"},
		"sale_id":   {"sale-mnt-1"},
		"email":     {"macuser@example.com"},
		"permalink": {"mounter"},
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("mounter status = %d, want 200", resp.StatusCode)
	}
	mnt, _ := store.FindByOrderRef(context.Background(), "gumroad:sale-mnt-1")
	if mnt == nil || mnt.Product != productMounter || mnt.Platform != "macos" || mnt.DeviceLimit != 1 {
		t.Fatalf("unexpected mounter row: %+v", mnt)
	}
	if len(mailer.sent) != 1 || mailer.sent[0].delivery.WinDownloadURL != "" || mailer.sent[0].delivery.AndroidDownloadURL != "" || mailer.sent[0].delivery.MacDownloadURL != mounterDownloadURL {
		t.Fatalf("mounter email must be Mac-only: %+v", mailer.sent)
	}

	// 2. Test ping must be ignored (zero DB writes).
	respT, parsedT := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id": {"seller-123"},
		"sale_id":   {"sale-test-9"},
		"email":     {"test@gumroad.com"},
		"test":      {"true"},
	})
	if respT.StatusCode != http.StatusOK || dataField(parsedT, "ignored") != "test" {
		t.Fatalf("test ping not ignored: status=%d body=%+v", respT.StatusCode, parsedT)
	}
	if got, _ := store.FindByOrderRef(context.Background(), "gumroad:sale-test-9"); got != nil {
		t.Fatal("test ping must not create license row")
	}

	// 3. Unknown product ignored (zero DB writes).
	respU, parsedU := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id": {"seller-123"},
		"sale_id":   {"sale-other-1"},
		"email":     {"x@y.com"},
		"permalink": {"unrelated-ebook"},
	})
	if respU.StatusCode != http.StatusOK || dataField(parsedU, "ignored") != "unknown product" {
		t.Fatalf("unknown product not ignored: status=%d body=%+v", respU.StatusCode, parsedU)
	}

	// 4. seller_id mismatch MUST reject even on refund payload (401 before DB access).
	respS, _ := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id":     {"evil-seller"},
		"resource_name": {"refund"},
		"sale_id":       {"sale-mnt-1"},
		"refunded":      {"true"},
	})
	if respS.StatusCode != http.StatusUnauthorized {
		t.Fatalf("wrong seller_id on refund status = %d, want 401", respS.StatusCode)
	}
	if mnt.Status != "active" {
		t.Fatal("wrong seller_id must NOT revoke license")
	}
}

func TestPurchaseWebhookGumroad_RefundDisputeAndGuards(t *testing.T) {
	store := newFakeCADStore()
	audit := &noopAudit{}
	h := &CADHandler{
		repo:          store,
		auditLog:      audit,
		signer:        newTestSigner(t, 0x22),
		mounterSigner: newTestSigner(t, 0x33),
		gumroadToken:  "gr-secret",
		gumroadSeller: "seller-123",
	}
	app := newGumroadTestApp(h)

	// Seed active CAD license with both Mac and Windows active installations.
	cadLic := &model.CADLicense{
		LicenseKey:  "CAD-KEY-REFUND",
		Email:       strPtr("buyer@example.com"),
		Tier:        "lifetime",
		Status:      "active",
		Platform:    "universal",
		Product:     productCAD,
		DeviceLimit: 2,
		OrderRef:    strPtr("gumroad:sale-ref-100"),
		Notes:       strPtr("ref=landing-en"),
	}
	store.addLicense(cadLic)
	macInst := &model.CADInstallation{LicenseID: &cadLic.ID, DeviceHash: "mac-hash", Platform: "macos"}
	winInst := &model.CADInstallation{LicenseID: &cadLic.ID, DeviceHash: "win-hash", Platform: "windows"}
	store.addInstall(macInst)
	store.addInstall(winInst)

	// 1. Partial refund (amount_refundable_in_cents > 0) must NOT auto-revoke.
	respP, parsedP := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id":                  {"seller-123"},
		"resource_name":              {"refund"},
		"sale_id":                    {"sale-ref-100"},
		"refunded":                   {"true"},
		"amount_refundable_in_cents": {"1900"},
		"permalink":                  {"coreasia-download-manager"},
	})
	if respP.StatusCode != http.StatusOK || dataField(parsedP, "ignored") != "partial_refund" {
		t.Fatalf("partial refund not ignored: status=%d body=%+v", respP.StatusCode, parsedP)
	}
	if cadLic.Status != "active" {
		t.Fatal("partial refund must keep license active")
	}

	// 2. Cross-product permalink mismatch (mounter slug pointing at CAD sale_id) must NOT revoke CAD.
	respM, parsedM := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id":     {"seller-123"},
		"resource_name": {"refund"},
		"sale_id":       {"sale-ref-100"},
		"permalink":     {"mounter"},
	})
	if respM.StatusCode != http.StatusOK || dataField(parsedM, "ignored") != "product mismatch" {
		t.Fatalf("product mismatch not ignored: status=%d body=%+v", respM.StatusCode, parsedM)
	}
	if cadLic.Status != "active" {
		t.Fatal("cross-product mismatch must not revoke CAD license")
	}

	// 3. Full refund via resource_name=refund with EMPTY email revokes license + BOTH devices + preserves attribution note.
	respR, parsedR := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id":                  {"seller-123"},
		"resource_name":              {"refund"},
		"sale_id":                    {"sale-ref-100"},
		"amount_refundable_in_cents": {"0"},
		"permalink":                  {"coreasia-download-manager"},
	})
	if respR.StatusCode != http.StatusOK {
		t.Fatalf("refund status = %d, want 200", respR.StatusCode)
	}
	if dataField(parsedR, "revoked") != true || dataField(parsedR, "devices_revoked") != float64(2) {
		t.Fatalf("unexpected refund response: %+v", parsedR)
	}
	if cadLic.Status != "revoked" || !macInst.Revoked || !winInst.Revoked {
		t.Fatal("refund must revoke license and both macOS & Windows installations")
	}
	if cadLic.Notes == nil || !strings.Contains(*cadLic.Notes, "ref=landing-en") || !strings.Contains(*cadLic.Notes, "auto_revoked=refund") {
		t.Fatalf("notes must preserve attribution and append reason, got %v", cadLic.Notes)
	}
	if audit.calls != 1 || audit.entries[0].action != "auto_revoke" {
		t.Fatalf("expected 1 auto_revoke audit entry, got %+v", audit.entries)
	}

	// 4. Idempotent retry of same refund -> 200 already_revoked=true, zero duplicate audit logs.
	respR2, parsedR2 := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id":     {"seller-123"},
		"resource_name": {"refund"},
		"sale_id":       {"sale-ref-100"},
		"permalink":     {"coreasia-download-manager"},
	})
	if respR2.StatusCode != http.StatusOK || dataField(parsedR2, "already_revoked") != true {
		t.Fatalf("idempotent retry failed: status=%d body=%+v", respR2.StatusCode, parsedR2)
	}
	if audit.calls != 1 {
		t.Fatalf("idempotent retry must not log duplicate audit; calls=%d", audit.calls)
	}

	// 5. dispute_won (both resource_name and boolean flags) must NEVER mint and NEVER revoke.
	licActive := &model.CADLicense{
		LicenseKey:  "CAD-KEY-DWON",
		Status:      "active",
		Platform:    "universal",
		Product:     productCAD,
		DeviceLimit: 2,
		OrderRef:    strPtr("gumroad:sale-dwon"),
	}
	store.addLicense(licActive)
	for _, form := range []url.Values{
		{"seller_id": {"seller-123"}, "resource_name": {"dispute_won"}, "sale_id": {"sale-dwon"}, "email": {"buyer@x.io"}},
		{"seller_id": {"seller-123"}, "disputed": {"true"}, "dispute_won": {"true"}, "sale_id": {"sale-dwon"}, "email": {"buyer@x.io"}},
	} {
		respW, parsedW := postGumroadForm(t, app, "gr-secret", form)
		if respW.StatusCode != http.StatusOK || dataField(parsedW, "ignored") != "dispute_won" {
			t.Fatalf("dispute_won not ignored: status=%d body=%+v", respW.StatusCode, parsedW)
		}
		if licActive.Status != "active" {
			t.Fatal("dispute_won must not revoke active license")
		}
	}

	// 6. Non-sale resource_name (e.g. cancellation) must NEVER mint a new key.
	respC, parsedC := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id":     {"seller-123"},
		"resource_name": {"cancellation"},
		"sale_id":       {"sale-cancel-99"},
		"email":         {"cancel@x.io"},
		"permalink":     {"coreasia-download-manager"},
	})
	if respC.StatusCode != http.StatusOK || dataField(parsedC, "ignored") != "unsupported_resource" {
		t.Fatalf("unsupported resource_name not ignored: status=%d body=%+v", respC.StatusCode, parsedC)
	}
	if got, _ := store.FindByOrderRef(context.Background(), "gumroad:sale-cancel-99"); got != nil {
		t.Fatal("non-sale resource_name must NEVER mint a key")
	}

	// 7. Chargeback revokes a second license and records reason=chargeback.
	licCB := &model.CADLicense{
		LicenseKey:  "CAD-KEY-CB",
		Status:      "active",
		Platform:    "universal",
		Product:     productCAD,
		DeviceLimit: 2,
		OrderRef:    strPtr("gumroad:sale-cb-1"),
	}
	store.addLicense(licCB)
	respCB, _ := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id":    {"seller-123"},
		"sale_id":      {"sale-cb-1"},
		"chargebacked": {"true"},
	})
	if respCB.StatusCode != http.StatusOK || licCB.Status != "revoked" {
		t.Fatalf("chargeback did not revoke: status=%d lic=%+v", respCB.StatusCode, licCB)
	}
	if licCB.Notes == nil || !strings.Contains(*licCB.Notes, "auto_revoked=chargeback") {
		t.Fatalf("expected auto_revoked=chargeback note, got %v", licCB.Notes)
	}

	// 8. Missing sale_id / unknown order_ref returns 200 without error.
	respNoID, _ := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id":     {"seller-123"},
		"resource_name": {"refund"},
	})
	if respNoID.StatusCode != http.StatusOK {
		t.Fatalf("missing sale_id status = %d, want 200", respNoID.StatusCode)
	}
	respGhost, parsedGhost := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id":     {"seller-123"},
		"resource_name": {"refund"},
		"sale_id":       {"ghost-sale-404"},
	})
	if respGhost.StatusCode != http.StatusOK || dataField(parsedGhost, "reason") != "not found" {
		t.Fatalf("ghost refund response unexpected: status=%d body=%+v", respGhost.StatusCode, parsedGhost)
	}
}

func TestPurchaseWebhookGumroad_StandaloneAndroidPurchaseAndRefund(t *testing.T) {
	store := newFakeCADStore()
	audit := &noopAudit{}
	mailer := &stubMailer{}
	h := &CADHandler{
		repo:                  store,
		auditLog:              audit,
		email:                 mailer,
		signer:                newTestSigner(t, 0x29),
		mounterSigner:         newTestSigner(t, 0x33),
		gumroadToken:          "gr-secret",
		gumroadSeller:         "seller-123",
		cadAndroidGumroadSlug: "cadm-android-custom",
	}
	app := newGumroadTestApp(h)

	// 1. Purchase via default slug `cad-android` -> mints cad_android (android/1) + Android-only email.
	resp1, parsed1 := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id":       {"seller-123"},
		"sale_id":         {"sale-and-001"},
		"email":           {"droid@global.io"},
		"full_name":       {"Maya Lin"},
		"permalink":       {"cad-android"},
		"url_params[ref]": {"landing-android-en"},
	})
	if resp1.StatusCode != http.StatusOK || dataField(parsed1, "fulfilled") != true || dataField(parsed1, "emailed") != true {
		t.Fatalf("gumroad cad-android purchase failed: status=%d body=%+v", resp1.StatusCode, parsed1)
	}
	lic1, _ := store.FindByOrderRef(context.Background(), "gumroad:sale-and-001")
	if lic1 == nil || lic1.Product != productCADAndroid || lic1.Platform != "android" || lic1.DeviceLimit != 1 {
		t.Fatalf("unexpected cad_android row: %+v", lic1)
	}
	if lic1.Notes == nil || !strings.Contains(*lic1.Notes, "ref=landing-android-en") {
		t.Fatalf("missing android attribution note: %v", lic1.Notes)
	}
	if len(mailer.sent) != 1 || mailer.sent[0].delivery.AndroidDownloadURL == "" || mailer.sent[0].delivery.MacDownloadURL != "" || mailer.sent[0].delivery.WinDownloadURL != "" {
		t.Fatalf("Gumroad cad_android email must be Android-only: %+v", mailer.sent)
	}

	// 2. Purchase via configured custom slug `cadm-android-custom` also resolves to cad_android.
	resp2, _ := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id":         {"seller-123"},
		"sale_id":           {"sale-and-002"},
		"email":             {"droid2@global.io"},
		"product_permalink": {"https://coreasia.gumroad.com/l/cadm-android-custom/"},
	})
	if resp2.StatusCode != http.StatusOK {
		t.Fatalf("custom slug purchase status = %d, want 200", resp2.StatusCode)
	}
	lic2, _ := store.FindByOrderRef(context.Background(), "gumroad:sale-and-002")
	if lic2 == nil || lic2.Product != productCADAndroid || lic2.Platform != "android" || lic2.DeviceLimit != 1 {
		t.Fatalf("unexpected custom-slug cad_android row: %+v", lic2)
	}

	// 3. Cross-product guard: desktop slug `coreasia-download-manager` MUST NOT revoke a `cad_android` sale.
	andInst := &model.CADInstallation{LicenseID: &lic1.ID, DeviceHash: "and-phone-1", Platform: "android"}
	store.addInstall(andInst)
	respMismatch, parsedMismatch := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id":     {"seller-123"},
		"resource_name": {"refund"},
		"sale_id":       {"sale-and-001"},
		"permalink":     {"coreasia-download-manager"},
	})
	if respMismatch.StatusCode != http.StatusOK || dataField(parsedMismatch, "ignored") != "product mismatch" {
		t.Fatalf("cross-product guard failed: status=%d body=%+v", respMismatch.StatusCode, parsedMismatch)
	}
	if lic1.Status != "active" || andInst.Revoked {
		t.Fatal("cross-product mismatch must not revoke cad_android")
	}

	// 4. Matching slug full refund auto-revokes cad_android license + active Android device.
	respRev, parsedRev := postGumroadForm(t, app, "gr-secret", url.Values{
		"seller_id":                  {"seller-123"},
		"resource_name":              {"refund"},
		"sale_id":                    {"sale-and-001"},
		"amount_refundable_in_cents": {"0"},
		"permalink":                  {"cad-android"},
	})
	if respRev.StatusCode != http.StatusOK || dataField(parsedRev, "revoked") != true || dataField(parsedRev, "devices_revoked") != float64(1) {
		t.Fatalf("cad_android refund revoke failed: status=%d body=%+v", respRev.StatusCode, parsedRev)
	}
	if lic1.Status != "revoked" || !andInst.Revoked {
		t.Fatal("cad_android refund must revoke license and active Android installation")
	}
}
