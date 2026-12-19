package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coreasia/gateway/internal/auth"
	mw "github.com/coreasia/gateway/internal/middleware"
	"github.com/coreasia/gateway/internal/model"
	"github.com/coreasia/gateway/internal/rbac"
	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
)

type fakeContactLeadStore struct {
	id         uuid.UUID
	err        error
	created    *model.ContactLead
	calls      int
	stats      *model.ContactLeadStats
	statsErr   error
	statsCalls int
}

func (f *fakeContactLeadStore) Create(_ context.Context, lead *model.ContactLead) error {
	f.calls++
	if f.err != nil {
		return f.err
	}

	copyOfLead := *lead
	f.created = &copyOfLead
	lead.ID = f.id
	lead.Status = model.ContactLeadStatusNew
	lead.ConsentedAt = time.Now()
	lead.CreatedAt = time.Now()
	lead.UpdatedAt = lead.CreatedAt
	return nil
}

func (f *fakeContactLeadStore) Stats(_ context.Context) (*model.ContactLeadStats, error) {
	f.statsCalls++
	if f.statsErr != nil {
		return nil, f.statsErr
	}
	return f.stats, nil
}

func newContactLeadTestApp(store contactLeadStore) *fiber.App {
	h := &ContactLeadHandler{repo: store}
	app := fiber.New(fiber.Config{ErrorHandler: globalErrorHandler})
	app.Post("/api/public/leads", h.Create)
	app.Get("/api/admin/leads/stats", h.Stats)
	return app
}

func newRateLimitedContactLeadTestApp(store contactLeadStore, limit int) *fiber.App {
	h := &ContactLeadHandler{repo: store}
	limiter := mw.NewIPRateLimiter(limit, time.Hour, false)
	app := fiber.New(fiber.Config{ErrorHandler: globalErrorHandler})
	app.Post("/api/public/leads", limiter.Middleware(), h.Create)
	return app
}

func postContactLead(t *testing.T, app *fiber.App, body any, headers map[string]string) (*http.Response, map[string]any) {
	t.Helper()

	payload, err := json.Marshal(body)
	if err != nil {
		t.Fatalf("marshal payload: %v", err)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/public/leads", bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	for key, value := range headers {
		req.Header.Set(key, value)
	}

	resp, err := app.Test(req, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("app.Test error: %v", err)
	}

	var parsed map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	return resp, parsed
}

func validContactLeadPayload() map[string]any {
	return map[string]any{
		"name":         "Budi Santoso",
		"email":        "budi@example.com",
		"phone":        "+62 812 3456 7890",
		"subject":      "website",
		"message":      "Saya membutuhkan website company profile.",
		"consent":      true,
		"utm_source":   "google",
		"utm_medium":   "cpc",
		"utm_campaign": "website-jakarta",
		"utm_content":  "responsive-search-ad-a",
		"utm_term":     "jasa website perusahaan",
		"gclid":        "test-gclid",
		"fbclid":       "test-fbclid",
		"landing_page": "https://coreasia.id/contact?utm_source=google",
		"referrer":     "https://www.google.com/",
	}
}

func TestContactLeadCreatePersistsNormalizedPayload(t *testing.T) {
	leadID := uuid.New()
	store := &fakeContactLeadStore{id: leadID}
	app := newContactLeadTestApp(store)
	payload := validContactLeadPayload()
	payload["name"] = "  Budi Santoso  "
	payload["email"] = "  BUDI@EXAMPLE.COM  "
	payload["utm_campaign"] = "  website-jakarta  "

	resp, parsed := postContactLead(t, app, payload, nil)

	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("status = %d, want 201; body=%v", resp.StatusCode, parsed)
	}
	if parsed["success"] != true {
		t.Fatalf("success = %v, want true", parsed["success"])
	}
	if parsed["lead_id"] != leadID.String() {
		t.Fatalf("lead_id = %v, want %s", parsed["lead_id"], leadID)
	}
	if parsed["status"] != model.ContactLeadStatusNew {
		t.Fatalf("status = %v, want new", parsed["status"])
	}
	if store.created == nil {
		t.Fatal("repository Create was not called")
	}
	if store.created.Name != "Budi Santoso" {
		t.Fatalf("stored name = %q", store.created.Name)
	}
	if store.created.Email != "budi@example.com" {
		t.Fatalf("stored email = %q", store.created.Email)
	}
	if store.created.UTMCampaign == nil || *store.created.UTMCampaign != "website-jakarta" {
		t.Fatalf("stored campaign = %v", store.created.UTMCampaign)
	}
}

func TestContactLeadCreateUsesRefererHeaderFallback(t *testing.T) {
	store := &fakeContactLeadStore{id: uuid.New()}
	app := newContactLeadTestApp(store)
	payload := validContactLeadPayload()
	delete(payload, "referrer")

	resp, parsed := postContactLead(t, app, payload, map[string]string{
		"Referer": "https://coreasia.id/layanan/jasa-pembuatan-website",
	})

	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("status = %d, want 201; body=%v", resp.StatusCode, parsed)
	}
	if store.created.Referrer == nil || *store.created.Referrer != "https://coreasia.id/layanan/jasa-pembuatan-website" {
		t.Fatalf("stored referrer = %v", store.created.Referrer)
	}
}

func TestContactLeadCreateRejectsInvalidInput(t *testing.T) {
	tests := []struct {
		name   string
		mutate func(map[string]any)
	}{
		{
			name: "consent is required",
			mutate: func(payload map[string]any) {
				payload["consent"] = false
			},
		},
		{
			name: "email must be valid",
			mutate: func(payload map[string]any) {
				payload["email"] = "not-an-email"
			},
		},
		{
			name: "whitespace-only name is rejected after normalization",
			mutate: func(payload map[string]any) {
				payload["name"] = "   "
			},
		},
		{
			name: "oversized attribution is rejected",
			mutate: func(payload map[string]any) {
				payload["utm_campaign"] = strings.Repeat("x", 256)
			},
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			store := &fakeContactLeadStore{id: uuid.New()}
			app := newContactLeadTestApp(store)
			payload := validContactLeadPayload()
			tc.mutate(payload)

			resp, parsed := postContactLead(t, app, payload, nil)

			if resp.StatusCode != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400; body=%v", resp.StatusCode, parsed)
			}
			if store.created != nil {
				t.Fatal("repository must not be called for invalid payload")
			}
		})
	}
}

func TestContactLeadCreateDoesNotReportSuccessWhenPersistenceFails(t *testing.T) {
	store := &fakeContactLeadStore{err: errors.New("database unavailable")}
	app := newContactLeadTestApp(store)

	resp, parsed := postContactLead(t, app, validContactLeadPayload(), nil)

	if resp.StatusCode != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%v", resp.StatusCode, parsed)
	}
	if parsed["success"] == true {
		t.Fatalf("success must not be true on persistence error: %v", parsed)
	}
	errorsBody, ok := parsed["errors"].(map[string]any)
	if !ok || errorsBody["code"] != "INTERNAL_ERROR" {
		t.Fatalf("unexpected error response: %v", parsed)
	}
}

func TestContactLeadCreateIsRateLimitedPerIP(t *testing.T) {
	store := &fakeContactLeadStore{id: uuid.New()}
	app := newRateLimitedContactLeadTestApp(store, 2)

	for attempt := 1; attempt <= 2; attempt++ {
		resp, parsed := postContactLead(t, app, validContactLeadPayload(), nil)
		if resp.StatusCode != http.StatusCreated {
			t.Fatalf("attempt %d status = %d, want 201; body=%v", attempt, resp.StatusCode, parsed)
		}
	}

	resp, parsed := postContactLead(t, app, validContactLeadPayload(), nil)
	if resp.StatusCode != http.StatusTooManyRequests {
		t.Fatalf("third attempt status = %d, want 429; body=%v", resp.StatusCode, parsed)
	}
	if store.calls != 2 {
		t.Fatalf("repository calls = %d, want 2", store.calls)
	}
	errorsBody, ok := parsed["errors"].(map[string]any)
	if !ok || errorsBody["code"] != "TOO_MANY_REQUESTS" {
		t.Fatalf("unexpected rate-limit response: %v", parsed)
	}
}

func TestContactLeadCreateRejectsMalformedJSON(t *testing.T) {
	store := &fakeContactLeadStore{id: uuid.New()}
	app := newContactLeadTestApp(store)
	req := httptest.NewRequest(http.MethodPost, "/api/public/leads", strings.NewReader(`{"name":`))
	req.Header.Set("Content-Type", "application/json")

	resp, err := app.Test(req, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("app.Test error: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", resp.StatusCode)
	}
	if store.created != nil {
		t.Fatal("repository must not be called for malformed JSON")
	}
}
func TestContactLeadWhatsAppOnlyAndPreferredContact(t *testing.T) {
	for _, tc := range []struct {
		name, email, phone, preferred string
		want                          int
	}{
		{"whatsapp only", "", "081200000000", "whatsapp", 201},
		{"email only", "pengunjung@example.test", "", "email", 201},
		{"missing both", "", "", "whatsapp", 400},
		{"email preference missing email", "", "081200000000", "email", 400},
		{"invalid phone", "", "++6281200000000", "whatsapp", 400},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &fakeContactLeadStore{id: uuid.New()}
			payload := validContactLeadPayload()
			payload["email"] = tc.email
			payload["phone"] = tc.phone
			payload["preferred_contact"] = tc.preferred
			resp, body := postContactLead(t, newContactLeadTestApp(store), payload, nil)
			if resp.StatusCode != tc.want {
				t.Fatalf("status=%d want=%d body=%v", resp.StatusCode, tc.want, body)
			}
		})
	}
}

func TestContactLeadStatsReturnsAggregatesWithoutPII(t *testing.T) {
	generatedAt := time.Date(2026, 12, 19, 9, 30, 0, 0, time.UTC)
	store := &fakeContactLeadStore{
		stats: &model.ContactLeadStats{
			Total:      42,
			Last30Days: 18,
			Last7Days:  6,
			TodayWIB:   2,
			ByUTMSource: []model.ContactLeadCountBucket{
				{Key: "google", Count: 25},
				{Key: "direct", Count: 17},
			},
			ByUTMCampaign: []model.ContactLeadCountBucket{
				{Key: "website-jakarta", Count: 20},
				{Key: "none", Count: 22},
			},
			BySubject: []model.ContactLeadCountBucket{
				{Key: "website", Count: 30},
				{Key: "webapp", Count: 12},
			},
			ByStatus: []model.ContactLeadCountBucket{
				{Key: "new", Count: 28},
				{Key: "qualified", Count: 14},
			},
			GeneratedAt: generatedAt,
		},
	}
	app := newContactLeadTestApp(store)

	req := httptest.NewRequest(http.MethodGet, "/api/admin/leads/stats", nil)
	resp, err := app.Test(req, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("app.Test error: %v", err)
	}
	defer resp.Body.Close()

	rawBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read response body: %v", err)
	}
	rawBody := string(rawBytes)

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200; body=%s", resp.StatusCode, rawBody)
	}
	if store.statsCalls != 1 {
		t.Fatalf("store.Stats calls = %d, want 1", store.statsCalls)
	}

	// Strict PII guard: response JSON must never expose any PII key.
	forbiddenKeys := []string{
		`"name"`,
		`"email"`,
		`"phone"`,
		`"message"`,
		`"gclid"`,
		`"fbclid"`,
		`"landing_page"`,
		`"referrer"`,
	}
	for _, key := range forbiddenKeys {
		if strings.Contains(rawBody, key) {
			t.Fatalf("response JSON leaked forbidden PII key %s: %s", key, rawBody)
		}
	}

	var envelope struct {
		Data model.ContactLeadStats `json:"data"`
	}
	if err := json.Unmarshal(rawBytes, &envelope); err != nil {
		t.Fatalf("unmarshal response: %v; body=%s", err, rawBody)
	}

	got := envelope.Data
	if got.Total != 42 || got.Last30Days != 18 || got.Last7Days != 6 || got.TodayWIB != 2 {
		t.Fatalf("unexpected summary counts: %+v", got)
	}
	if !got.GeneratedAt.Equal(generatedAt) {
		t.Fatalf("generated_at = %v, want %v", got.GeneratedAt, generatedAt)
	}
	if len(got.ByUTMSource) != 2 || got.ByUTMSource[0] != (model.ContactLeadCountBucket{Key: "google", Count: 25}) || got.ByUTMSource[1] != (model.ContactLeadCountBucket{Key: "direct", Count: 17}) {
		t.Fatalf("unexpected by_utm_source: %+v", got.ByUTMSource)
	}
	if len(got.ByUTMCampaign) != 2 || got.ByUTMCampaign[0] != (model.ContactLeadCountBucket{Key: "website-jakarta", Count: 20}) || got.ByUTMCampaign[1] != (model.ContactLeadCountBucket{Key: "none", Count: 22}) {
		t.Fatalf("unexpected by_utm_campaign: %+v", got.ByUTMCampaign)
	}
	if len(got.BySubject) != 2 || got.BySubject[0] != (model.ContactLeadCountBucket{Key: "website", Count: 30}) || got.BySubject[1] != (model.ContactLeadCountBucket{Key: "webapp", Count: 12}) {
		t.Fatalf("unexpected by_subject: %+v", got.BySubject)
	}
	if len(got.ByStatus) != 2 || got.ByStatus[0] != (model.ContactLeadCountBucket{Key: "new", Count: 28}) || got.ByStatus[1] != (model.ContactLeadCountBucket{Key: "qualified", Count: 14}) {
		t.Fatalf("unexpected by_status: %+v", got.ByStatus)
	}
}

func TestContactLeadStatsSerializesEmptyBucketsAsJSONArrays(t *testing.T) {
	store := &fakeContactLeadStore{
		stats: &model.ContactLeadStats{
			GeneratedAt: time.Now().UTC(),
		},
	}
	app := newContactLeadTestApp(store)

	req := httptest.NewRequest(http.MethodGet, "/api/admin/leads/stats", nil)
	resp, err := app.Test(req, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("app.Test error: %v", err)
	}
	defer resp.Body.Close()

	rawBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read response body: %v", err)
	}
	rawBody := string(rawBytes)

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200; body=%s", resp.StatusCode, rawBody)
	}
	for _, field := range []string{`"by_utm_source":[]`, `"by_utm_campaign":[]`, `"by_subject":[]`, `"by_status":[]`} {
		if !strings.Contains(rawBody, field) {
			t.Fatalf("expected empty JSON array %s in response: %s", field, rawBody)
		}
	}
}

func TestContactLeadStatsRepoErrorDoesNotLeakDBDetails(t *testing.T) {
	rawDBErr := "ERROR: permission denied for relation contact_leads (SQLSTATE 42501)"
	store := &fakeContactLeadStore{statsErr: errors.New(rawDBErr)}
	app := newContactLeadTestApp(store)

	req := httptest.NewRequest(http.MethodGet, "/api/admin/leads/stats", nil)
	resp, err := app.Test(req, fiber.TestConfig{Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("app.Test error: %v", err)
	}
	defer resp.Body.Close()

	rawBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read response body: %v", err)
	}
	rawBody := string(rawBytes)

	if resp.StatusCode != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", resp.StatusCode, rawBody)
	}
	if strings.Contains(rawBody, "SQLSTATE") || strings.Contains(rawBody, "contact_leads") || strings.Contains(rawBody, "permission denied") {
		t.Fatalf("raw DB error leaked into HTTP response: %s", rawBody)
	}

	var parsed map[string]any
	if err := json.Unmarshal(rawBytes, &parsed); err != nil {
		t.Fatalf("unmarshal error response: %v", err)
	}
	if parsed["data"] != nil {
		t.Fatalf("expected data to be nil on 500, got %v", parsed["data"])
	}
	errorsBody, ok := parsed["errors"].(map[string]any)
	if !ok || errorsBody["code"] != "INTERNAL_ERROR" {
		t.Fatalf("unexpected error response: %v", parsed)
	}
}

func TestContactLeadStatsRBACPermissions(t *testing.T) {
	if !rbac.HasPermission("super_admin", rbac.LeadsStats) {
		t.Fatal("super_admin must have rbac.LeadsStats")
	}
	if !rbac.HasPermission("admin", rbac.LeadsStats) {
		t.Fatal("admin must have rbac.LeadsStats")
	}
	if rbac.HasPermission("viewer", rbac.LeadsStats) {
		t.Fatal("unknown role 'viewer' must not have rbac.LeadsStats")
	}
	if rbac.HasPermission("", rbac.LeadsStats) {
		t.Fatal("empty role must not have rbac.LeadsStats")
	}

	tests := []struct {
		name       string
		claims     *auth.Claims
		wantStatus int
	}{
		{name: "unauthenticated", claims: nil, wantStatus: http.StatusUnauthorized},
		{name: "unknown role forbidden", claims: &auth.Claims{Role: "viewer"}, wantStatus: http.StatusForbidden},
		{name: "admin allowed", claims: &auth.Claims{Role: "admin"}, wantStatus: http.StatusOK},
		{name: "super_admin allowed", claims: &auth.Claims{Role: "super_admin"}, wantStatus: http.StatusOK},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			store := &fakeContactLeadStore{
				stats: &model.ContactLeadStats{GeneratedAt: time.Now().UTC()},
			}
			h := &ContactLeadHandler{repo: store}
			app := fiber.New(fiber.Config{ErrorHandler: globalErrorHandler})
			app.Get("/api/admin/leads/stats", func(c fiber.Ctx) error {
				if tc.claims != nil {
					c.Locals(mw.ClaimsKey, tc.claims)
				}
				return c.Next()
			}, mw.RequirePermission(rbac.LeadsStats), h.Stats)

			req := httptest.NewRequest(http.MethodGet, "/api/admin/leads/stats", nil)
			resp, err := app.Test(req, fiber.TestConfig{Timeout: 5 * time.Second})
			if err != nil {
				t.Fatalf("app.Test error: %v", err)
			}
			defer resp.Body.Close()

			if resp.StatusCode != tc.wantStatus {
				t.Fatalf("status = %d, want %d", resp.StatusCode, tc.wantStatus)
			}
		})
	}
}
