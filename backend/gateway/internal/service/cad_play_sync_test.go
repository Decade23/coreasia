package service

import (
	"bytes"
	"compress/gzip"
	"context"
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"encoding/pem"
	"errors"
	"log/slog"
	"math"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"testing"
	"time"
	"unicode/utf16"

	"github.com/coreasia/gateway/internal/model"
	"github.com/google/uuid"
)

// ───────────────────────── In-memory CADPlaySyncStore fake ─────────────────────────

type fakeCADPlayStore struct {
	mu           sync.Mutex
	daily        map[string]model.CADPlayDailyPoint
	countries    map[string]model.CADPlayCountryDayRecord
	storeSources map[string][]model.CADPlayStoreSourceRecord
	vitals       model.CADPlayVitals
	lastAttempt  *time.Time
	lastSuccess  *time.Time
	lastError    string
	reviews      map[string]model.CADPlayReviewRow
	rtdnEvents   map[string]model.CADPlayRTDNEvent
	orders       map[string]model.CADPlayOrderRow // keyed by purchase_token_hash
	voidedHashes map[string]time.Time
}

func newFakeCADPlayStore() *fakeCADPlayStore {
	return &fakeCADPlayStore{
		daily:        make(map[string]model.CADPlayDailyPoint),
		countries:    make(map[string]model.CADPlayCountryDayRecord),
		storeSources: make(map[string][]model.CADPlayStoreSourceRecord),
		vitals:       model.CADPlayVitals{TopIssues: []model.CADPlayIssue{}},
		reviews:      make(map[string]model.CADPlayReviewRow),
		rtdnEvents:   make(map[string]model.CADPlayRTDNEvent),
		orders:       make(map[string]model.CADPlayOrderRow),
		voidedHashes: make(map[string]time.Time),
	}
}

func (f *fakeCADPlayStore) ImportInstalls(_ context.Context, daily []model.CADPlayDailyPoint, countries []model.CADPlayCountryDayRecord, _ string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, d := range daily {
		f.daily[d.Day] = d
	}
	for _, c := range countries {
		f.countries[c.Day+":"+c.Country] = c
	}
	return nil
}

func (f *fakeCADPlayStore) ImportStoreSourcesMonth(_ context.Context, month string, sources []model.CADPlayStoreSourceRecord) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	cp := make([]model.CADPlayStoreSourceRecord, len(sources))
	copy(cp, sources)
	f.storeSources[month] = cp
	return nil
}

func (f *fakeCADPlayStore) SaveVitals(_ context.Context, v model.CADPlayVitals) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if v.TopIssues == nil {
		v.TopIssues = []model.CADPlayIssue{}
	}
	f.vitals = v
	return nil
}

func (f *fakeCADPlayStore) RecordPlaySync(_ context.Context, success bool, message string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	now := time.Now().UTC()
	f.lastAttempt = &now
	if success {
		f.lastSuccess = &now
	}
	f.lastError = message
	return nil
}

func (f *fakeCADPlayStore) UpsertReviews(_ context.Context, reviews []model.CADPlayReviewRow) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, r := range reviews {
		if prev, exists := f.reviews[r.ReviewID]; exists && r.ReplyText == nil {
			r.ReplyText = prev.ReplyText
			r.RepliedAt = prev.RepliedAt
		}
		f.reviews[r.ReviewID] = r
	}
	return nil
}

func (f *fakeCADPlayStore) GetReview(_ context.Context, reviewID string) (*model.CADPlayReviewRow, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	r, ok := f.reviews[reviewID]
	if !ok {
		return nil, nil
	}
	cp := r
	return &cp, nil
}

func (f *fakeCADPlayStore) UpdateReviewReply(_ context.Context, reviewID, replyText string, repliedAt time.Time) (*model.CADPlayReviewRow, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	r, ok := f.reviews[reviewID]
	if !ok {
		return nil, nil
	}
	rt := replyText
	t := repliedAt
	r.ReplyText = &rt
	r.RepliedAt = &t
	f.reviews[reviewID] = r
	cp := r
	return &cp, nil
}

func (f *fakeCADPlayStore) HasRTDNEvent(_ context.Context, messageID string) (bool, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	_, ok := f.rtdnEvents[messageID]
	return ok, nil
}

func (f *fakeCADPlayStore) ApplyRTDNEvent(_ context.Context, evt model.CADPlayRTDNEvent, order *model.CADPlayOrderUpsert) (bool, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if _, exists := f.rtdnEvents[evt.MessageID]; exists {
		return true, nil
	}
	f.rtdnEvents[evt.MessageID] = evt

	if order != nil {
		existing, has := f.orders[order.PurchaseTokenHash]
		if !has {
			existing = model.CADPlayOrderRow{
				ID:                   uuid.NewString(),
				OrderID:              order.OrderID,
				ProductID:            order.ProductID,
				PurchaseState:        order.PurchaseState,
				RegionCode:           order.RegionCode,
				Currency:             order.Currency,
				PriceMicros:          order.PriceMicros,
				AcknowledgementState: order.AcknowledgementState,
				NotificationType:     order.NotificationType,
				EventAt:              order.EventAt,
			}
			if order.VoidedAt != nil {
				f.voidedHashes[order.PurchaseTokenHash] = *order.VoidedAt
			}
		} else {
			if order.OrderID != nil {
				existing.OrderID = order.OrderID
			}
			if order.ProductID != "" {
				existing.ProductID = order.ProductID
			}
			if _, wasVoided := f.voidedHashes[order.PurchaseTokenHash]; !wasVoided || order.VoidedAt != nil {
				existing.PurchaseState = order.PurchaseState
			}
			if order.AcknowledgementState != "" && order.AcknowledgementState != "unknown" {
				existing.AcknowledgementState = order.AcknowledgementState
			}
			if order.RegionCode != nil {
				existing.RegionCode = order.RegionCode
			}
			if order.Currency != nil {
				existing.Currency = order.Currency
			}
			if order.PriceMicros > 0 {
				existing.PriceMicros = order.PriceMicros
			}
			existing.NotificationType = order.NotificationType
			if order.EventAt.After(existing.EventAt) {
				existing.EventAt = order.EventAt
			}
			if order.VoidedAt != nil {
				f.voidedHashes[order.PurchaseTokenHash] = *order.VoidedAt
			}
		}
		f.orders[order.PurchaseTokenHash] = existing
	}
	return false, nil
}

func (f *fakeCADPlayStore) Overview(_ context.Context, packageName, productID string, syncInfo model.CADPlaySyncInfo) (*model.CADPlayOverview, error) {
	f.mu.Lock()
	defer f.mu.Unlock()

	syncInfo.LastAttempt = f.lastAttempt
	syncInfo.LastSuccess = f.lastSuccess
	syncInfo.Error = f.lastError

	ov := &model.CADPlayOverview{
		PackageName:   packageName,
		ProductID:     productID,
		Sync:          syncInfo,
		Vitals:        f.vitals,
		DailyInstalls: []model.CADPlayDailyPoint{},
		StoreBySource: []model.CADPlayStoreSource{},
		ByCountry:     []model.CADPlayCountryRow{},
		RecentOrders:  []model.CADPlayOrderRow{},
		Reviews:       []model.CADPlayReviewRow{},
	}

	for _, d := range f.daily {
		ov.DailyInstalls = append(ov.DailyInstalls, d)
		ov.KPIs.Installs30d += int64(d.DailyInstalls)
		ov.KPIs.Uninstalls30d += int64(d.DailyUninstalls)
	}
	sort.Slice(ov.DailyInstalls, func(i, j int) bool { return ov.DailyInstalls[i].Day < ov.DailyInstalls[j].Day })
	if n := len(ov.DailyInstalls); n > 0 {
		ov.KPIs.ActiveDevices = int64(ov.DailyInstalls[n-1].ActiveDevices)
	}

	latestMonth := ""
	for m := range f.storeSources {
		if m > latestMonth {
			latestMonth = m
		}
	}
	if latestMonth != "" {
		for _, s := range f.storeSources[latestMonth] {
			cvr := 0.0
			if s.Visitors > 0 {
				cvr = math.Round((float64(s.Acquisitions)*100.0/float64(s.Visitors))*100) / 100
			}
			ov.StoreBySource = append(ov.StoreBySource, model.CADPlayStoreSource{
				Source:       s.TrafficSource,
				Visitors:     s.Visitors,
				Acquisitions: s.Acquisitions,
				CVRPct:       cvr,
			})
			ov.KPIs.StoreVisitors30d += int64(s.Visitors)
			ov.KPIs.StoreAcquisitions30d += int64(s.Acquisitions)
		}
		if ov.KPIs.StoreVisitors30d > 0 {
			ov.KPIs.StoreCVRPct = math.Round((float64(ov.KPIs.StoreAcquisitions30d)*100.0/float64(ov.KPIs.StoreVisitors30d))*100) / 100
		}
	}

	countryMap := map[string]*model.CADPlayCountryRow{}
	for _, c := range f.countries {
		row := countryMap[c.Country]
		if row == nil {
			row = &model.CADPlayCountryRow{Country: c.Country}
			countryMap[c.Country] = row
		}
		row.Installs += int64(c.DailyInstalls)
	}

	for hash, ord := range f.orders {
		ov.RecentOrders = append(ov.RecentOrders, ord)
		if _, voided := f.voidedHashes[hash]; voided || ord.PurchaseState == "voided" {
			ov.KPIs.Refunds30d++
		} else if ord.PurchaseState == "purchased" {
			ov.KPIs.PurchasesTotal++
			ov.KPIs.Purchases30d++
			if ord.RegionCode != nil && *ord.RegionCode != "" {
				row := countryMap[*ord.RegionCode]
				if row == nil {
					row = &model.CADPlayCountryRow{Country: *ord.RegionCode}
					countryMap[*ord.RegionCode] = row
				}
				row.Purchases++
			}
		}
	}

	for _, cr := range countryMap {
		ov.ByCountry = append(ov.ByCountry, *cr)
	}
	sort.Slice(ov.ByCountry, func(i, j int) bool {
		if ov.ByCountry[i].Purchases != ov.ByCountry[j].Purchases {
			return ov.ByCountry[i].Purchases > ov.ByCountry[j].Purchases
		}
		return ov.ByCountry[i].Installs > ov.ByCountry[j].Installs
	})

	totalStars := 0
	for _, r := range f.reviews {
		ov.Reviews = append(ov.Reviews, r)
		totalStars += r.StarRating
	}
	ov.KPIs.ReviewsCount = int64(len(ov.Reviews))
	if len(ov.Reviews) > 0 {
		ov.KPIs.AvgRating = math.Round((float64(totalStars)/float64(len(ov.Reviews)))*100) / 100
	}
	ov.NormalizeSlices()
	return ov, nil
}

// ───────────────────────── Helpers ─────────────────────────

func encodeUTF16LEWithBOM(s string) []byte {
	codes := utf16.Encode([]rune(s))
	out := make([]byte, 2+len(codes)*2)
	out[0] = 0xff
	out[1] = 0xfe
	for i, c := range codes {
		binary.LittleEndian.PutUint16(out[2+i*2:], c)
	}
	return out
}

// writeEphemeralServiceAccountJSON dynamically generates an ephemeral RSA key in
// t.TempDir() so zero static PEM private key headers exist in source control.
func writeEphemeralServiceAccountJSON(t *testing.T, tokenURI string) (path string, keyMarker string) {
	t.Helper()
	priv, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatalf("generate ephemeral rsa: %v", err)
	}
	der, err := x509.MarshalPKCS8PrivateKey(priv)
	if err != nil {
		t.Fatalf("marshal pkcs8: %v", err)
	}
	pemBytes := pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der})
	sa := map[string]string{
		"type":         "service_account",
		"project_id":   "cadm-test-proj",
		"private_key":  string(pemBytes),
		"client_email": "cadm-play-service-account",
		"token_uri":    tokenURI,
	}
	raw, err := json.Marshal(sa)
	if err != nil {
		t.Fatalf("marshal sa: %v", err)
	}
	p := filepath.Join(t.TempDir(), "sa.json")
	if err := os.WriteFile(p, raw, 0o600); err != nil {
		t.Fatalf("write sa: %v", err)
	}
	// Middle snippet of PEM payload to assert zero secret leakage in logs/errors.
	lines := strings.Split(strings.TrimSpace(string(pemBytes)), "\n")
	marker := lines[len(lines)/2]
	return p, marker
}

// ───────────────────────── Unit Tests ─────────────────────────

func TestCADPlaySync_EnvDefaultsAndFallbacks(t *testing.T) {
	t.Setenv("CAD_PLAY_PACKAGE_NAME", "")
	t.Setenv("CAD_PLAY_PRODUCT_ID", "")
	t.Setenv("CAD_PLAY_SERVICE_ACCOUNT", "")
	t.Setenv("CAD_PLAY_REPORT_BUCKET", "")
	t.Setenv("CAD_PLAY_RTDN_TOKEN", "")
	t.Setenv("LEADKU_PLAY_SERVICE_ACCOUNT", "/tmp/fallback-sa.json")
	t.Setenv("LEADKU_PLAY_REPORT_BUCKET", "pubsite_prod_rev_987654321")

	s := NewCADPlaySync(newFakeCADPlayStore())
	if s.PackageName() != "id.coreasia.downloader" {
		t.Fatalf("package = %q, want id.coreasia.downloader", s.PackageName())
	}
	if s.ProductID() != "cad_android_pro_lifetime" {
		t.Fatalf("product = %q, want cad_android_pro_lifetime", s.ProductID())
	}
	if !s.PublisherConfigured() || !s.GCSConfigured() {
		t.Fatalf("expected LEADKU_* fallbacks to configure publisher & GCS: %+v", s.SyncFlags())
	}
	if s.RTDNSecretConfigured() {
		t.Fatal("expected RTDN secret unconfigured when CAD_PLAY_RTDN_TOKEN is empty")
	}
}

func TestCADPlaySync_FullEndToEndWithHTTPTestServer(t *testing.T) {
	var requestedPaths []string
	var mu sync.Mutex
	recordPath := func(p string) {
		mu.Lock()
		requestedPaths = append(requestedPaths, p)
		mu.Unlock()
	}

	installsCSV := "Date,Package Name,Country,Daily Device Installs,Daily Device Uninstalls,Installs on active devices\n" +
		"2026-12-23,id.coreasia.downloader,ID,18,2,120\n" +
		"2026-12-23,id.coreasia.downloader,US,7,1,45\n" +
		"2026-12-24,id.coreasia.downloader,ID,25,3,142\n" +
		"2026-12-24,id.coreasia.downloader,US,10,0,55\n"

	storeCSV := "Date,Package name,Traffic source,Search term,UTM source,UTM campaign,Store listing acquisitions,Store listing visitors,Store listing conversion rate\n" +
		"2026-12-23,id.coreasia.downloader,Google Play search,download manager,,,30,100,0.30\n" +
		"2026-12-24,id.coreasia.downloader,Google Play search,video downloader,,,20,100,0.20\n" +
		"2026-12-24,id.coreasia.downloader,Google Play explore,,,,15,60,0.25\n" +
		"2026-12-24,id.coreasia.downloader,Third-party referrals,,coreasia.id,landing,10,40,0.25\n"

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		recordPath(r.Method + " " + r.URL.EscapedPath())
		w.Header().Set("Content-Type", "application/json")

		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/token":
			_, _ = w.Write([]byte(`{"access_token":"test-oauth-token","token_type":"Bearer","expires_in":3600}`))

		// GCS UTF-16LE CSVs
		case r.Method == http.MethodGet && strings.Contains(r.URL.EscapedPath(), "stats%2Finstalls%2Finstalls_id.coreasia.downloader_202612_country.csv"):
			w.Header().Set("Content-Type", "text/csv; charset=utf-16le")
			_, _ = w.Write(encodeUTF16LEWithBOM(installsCSV))

		case r.Method == http.MethodGet && strings.Contains(r.URL.EscapedPath(), "stats%2Fstore_performance%2Fstore_performance_id.coreasia.downloader_202612_traffic_source.csv"):
			w.Header().Set("Content-Type", "text/csv; charset=utf-16le")
			_, _ = w.Write(encodeUTF16LEWithBOM(storeCSV))

		case r.Method == http.MethodGet && strings.HasPrefix(r.URL.Path, "/storage/v1/b/"):
			w.WriteHeader(http.StatusNotFound)

		// Play Developer Reporting v1beta1
		case r.Method == http.MethodGet && r.URL.Path == "/v1beta1/apps/id.coreasia.downloader/crashRateMetricSet":
			_, _ = w.Write([]byte(`{"name":"apps/id.coreasia.downloader/crashRateMetricSet","freshnessInfo":{"freshnesses":[{"aggregationPeriod":"DAILY","latestEndTime":{"year":2026,"month":12,"day":24}}]}}`))

		case r.Method == http.MethodPost && r.URL.Path == "/v1beta1/apps/id.coreasia.downloader/crashRateMetricSet:query":
			_, _ = w.Write([]byte(`{"rows":[{"startTime":{"year":2026,"month":12,"day":23},"metrics":[{"metric":"userPerceivedCrashRate7dUserWeighted","decimalValue":{"value":"0.0024"}},{"metric":"distinctUsers","decimalValue":{"value":"410"}}]}]}`))

		case r.Method == http.MethodPost && r.URL.Path == "/v1beta1/apps/id.coreasia.downloader/anrRateMetricSet:query":
			_, _ = w.Write([]byte(`{"rows":[{"startTime":{"year":2026,"month":12,"day":23},"metrics":[{"metric":"userPerceivedAnrRate7dUserWeighted","decimalValue":{"value":"0.0011"}},{"metric":"distinctUsers","decimalValue":{"value":"410"}}]}]}`))

		case r.Method == http.MethodPost && r.URL.Path == "/v1beta1/apps/id.coreasia.downloader/slowStartRateMetricSet:query":
			var body playMetricQueryReq
			_ = json.NewDecoder(r.Body).Decode(&body)
			if len(body.Dimensions) == 0 || body.Dimensions[0] != "startType" {
				t.Errorf("slowStartRateMetricSet missing required startType dimension: %+v", body)
			}
			// Mirror real Google Play Reporting API v1beta1: quoted enum literal `'COLD'` returns HTTP 400.
			if strings.Contains(body.Filter, "'") {
				w.WriteHeader(http.StatusBadRequest)
				_, _ = w.Write([]byte(`{"error":{"code":400,"message":"Invalid value for dimension startType: 'COLD'"}}`))
				return
			}
			_, _ = w.Write([]byte(`{"rows":[{"startTime":{"year":2026,"month":12,"day":23},"dimensions":[{"dimension":"startType","stringValue":"WARM"}],"metrics":[{"metric":"slowStartRate7dUserWeighted","decimalValue":{"value":"0.0999"}},{"metric":"distinctUsers","decimalValue":{"value":"999"}}]},{"startTime":{"year":2026,"month":12,"day":23},"dimensions":[{"dimension":"startType","stringValue":"COLD"}],"metrics":[{"metric":"slowStartRate7dUserWeighted","decimalValue":{"value":"0.0185"}},{"metric":"distinctUsers","decimalValue":{"value":"390"}}]}]}`))

		case r.Method == http.MethodPost && r.URL.Path == "/v1beta1/apps/id.coreasia.downloader/stuckBackgroundWakelockRateMetricSet:query":
			_, _ = w.Write([]byte(`{"rows":[{"startTime":{"year":2026,"month":12,"day":23},"metricValues":[{"metric":"stuckBgWakelockRate7dUserWeighted","decimalValue":{"value":"0.0005"}},{"metric":"distinctUsers","decimalValue":{"value":"410"}}]}]}`))

		case r.Method == http.MethodGet && r.URL.Path == "/v1beta1/apps/id.coreasia.downloader/errorIssues:search":
			if r.URL.Query().Get("pageSize") != "10" {
				t.Errorf("expected pageSize=10, got %q", r.URL.RawQuery)
			}
			_, _ = w.Write([]byte(`{"errorIssues":[{"name":"apps/id.coreasia.downloader/errorIssues/iss_991","type":"CRASH","cause":"java.lang.IllegalStateException","location":"id.coreasia.downloader.Engine.resume","lastAppVersion":{"versionCode":"10002"},"errorReportCount":"3","distinctUsers":"2"}]}`))

		// Android Publisher v3: Reviews & Reply
		case r.Method == http.MethodGet && r.URL.Path == "/androidpublisher/v3/applications/id.coreasia.downloader/reviews":
			_, _ = w.Write([]byte(`{"reviews":[{"reviewId":"rev-uuid-001","authorName":"Budi Santoso","comments":[{"userComment":{"text":"\tUnduhan cepat dan bersih tanpa iklan!","starRating":5,"device":"dm3q","appVersionCode":10003,"appVersionName":"1.0.2","lastModified":{"seconds":"1766560000","nanos":0}}}]}]}`))

		case r.Method == http.MethodPost && strings.HasSuffix(r.URL.Path, "/reviews/rev-uuid-001:reply"):
			var payload struct {
				ReplyText string `json:"replyText"`
			}
			_ = json.NewDecoder(r.Body).Decode(&payload)
			resp, _ := json.Marshal(map[string]any{
				"result": map[string]any{
					"replyText":  payload.ReplyText,
					"lastEdited": map[string]any{"seconds": "1766570000", "nanos": 0},
				},
			})
			_, _ = w.Write(resp)

		// Android Publisher v3: purchases/productsv2/tokens/{token}
		case r.Method == http.MethodGet && strings.Contains(r.URL.Path, "/purchases/productsv2/tokens/"):
			_, _ = w.Write([]byte(`{
				"orderId": "GPA.3381-9988-7766-55443",
				"regionCode": "ID",
				"purchaseCompletionTime": "2026-12-24T10:15:30Z",
				"acknowledgementState": "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
				"purchaseStateContext": {"purchaseState": "PURCHASED"},
				"productLineItem": [{"productId": "cad_android_pro_lifetime"}],
				"price": {"currencyCode": "IDR", "priceMicros": "99000000000"}
			}`))

		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	saPath, _ := writeEphemeralServiceAccountJSON(t, srv.URL+"/token")
	store := newFakeCADPlayStore()

	t.Setenv("CAD_PLAY_PACKAGE_NAME", "id.coreasia.downloader")
	t.Setenv("CAD_PLAY_PRODUCT_ID", "cad_android_pro_lifetime")
	t.Setenv("CAD_PLAY_SERVICE_ACCOUNT", saPath)
	t.Setenv("CAD_PLAY_REPORT_BUCKET", "pubsite_prod_rev_12345678")
	t.Setenv("CAD_PLAY_RTDN_TOKEN", "rtdn-secret-2026")

	syncer := NewCADPlaySync(store)
	syncer.gcsBaseURL = srv.URL
	syncer.reportingBaseURL = srv.URL
	syncer.publisherBaseURL = srv.URL
	syncer.allowedTokenURI = srv.URL + "/token"
	syncer.nowFn = func() time.Time { return time.Date(2026, 12, 25, 6, 0, 0, 0, time.UTC) }

	if err := syncer.Sync(context.Background()); err != nil {
		t.Fatalf("Sync failed: %v", err)
	}

	// Verify strictly store_performance_ was queried, NEVER total_store_performance_.
	mu.Lock()
	pathsCopy := append([]string(nil), requestedPaths...)
	mu.Unlock()
	sawStorePerf := false
	for _, p := range pathsCopy {
		if strings.Contains(p, "total_store_performance_") {
			t.Fatalf("forbidden total_store_performance_ requested: %s", p)
		}
		if strings.Contains(p, "store_performance_id.coreasia.downloader_") {
			sawStorePerf = true
		}
	}
	if !sawStorePerf {
		t.Fatalf("expected store_performance_ request in %v", pathsCopy)
	}

	// Test RTDN purchase + idempotency + voiding
	secretPurchaseToken := "play-raw-secret-token-never-persist-xyz987"
	otpJSON := `{"version":"1.0","packageName":"id.coreasia.downloader","eventTimeMillis":"1766571330000","oneTimeProductNotification":{"version":"1.0","notificationType":1,"purchaseToken":"` + secretPurchaseToken + `","sku":"cad_android_pro_lifetime"}}`
	rtdnBody, _ := json.Marshal(map[string]any{
		"message": map[string]any{
			"messageId":   "pubsub-msg-1001",
			"data":        base64.StdEncoding.EncodeToString([]byte(otpJSON)),
			"publishTime": "2026-12-24T10:15:31Z",
		},
	})
	res1, err := syncer.HandleRTDN(context.Background(), rtdnBody)
	if err != nil || !res1.Received || res1.Duplicate {
		t.Fatalf("HandleRTDN first call: res=%+v err=%v", res1, err)
	}
	// Duplicate delivery with identical messageId must be idempotent.
	resDup, err := syncer.HandleRTDN(context.Background(), rtdnBody)
	if err != nil || !resDup.Duplicate {
		t.Fatalf("HandleRTDN duplicate call: res=%+v err=%v", resDup, err)
	}

	// Verify raw purchaseToken is NEVER stored; only SHA-256 hex.
	wantHash := SHA256Hex(secretPurchaseToken)
	if _, ok := store.orders[secretPurchaseToken]; ok {
		t.Fatal("SECURITY VIOLATION: raw purchaseToken stored in orders map")
	}
	storedOrder, ok := store.orders[wantHash]
	if !ok {
		t.Fatalf("expected order keyed by sha256 %s", wantHash)
	}
	if storedOrder.PriceMicros != 99_000_000_000 || storedOrder.Currency == nil || *storedOrder.Currency != "IDR" {
		t.Fatalf("expected IDR 99_000_000_000 micros, got %+v", storedOrder)
	}
	if storedOrder.AcknowledgementState != "acknowledged" || storedOrder.PurchaseState != "purchased" {
		t.Fatalf("unexpected order states: %+v", storedOrder)
	}

	// Test Review Reply (1..350 runes validation + Play API round-trip)
	if _, err := syncer.ReplyReview(context.Background(), "rev-uuid-001", "   "); !errors.Is(err, ErrInvalidReplyLength) {
		t.Fatalf("empty reply should fail with ErrInvalidReplyLength, got %v", err)
	}
	if _, err := syncer.ReplyReview(context.Background(), "rev-uuid-001", strings.Repeat("a", 351)); !errors.Is(err, ErrInvalidReplyLength) {
		t.Fatalf("351-rune reply should fail with ErrInvalidReplyLength, got %v", err)
	}
	updatedRev, err := syncer.ReplyReview(context.Background(), "rev-uuid-001", "Terima kasih Budi! Senang unduhan berjalan lancar.")
	if err != nil || updatedRev.ReplyText == nil || !strings.Contains(*updatedRev.ReplyText, "Terima kasih Budi") {
		t.Fatalf("ReplyReview failed: rev=%+v err=%v", updatedRev, err)
	}

	// Verify Overview aggregates everything accurately with zero nil slices
	ov, err := syncer.Overview(context.Background())
	if err != nil {
		t.Fatalf("Overview failed: %v", err)
	}
	if ov.KPIs.ActiveDevices != 197 { // 2026-12-24: 142 (ID) + 55 (US)
		t.Fatalf("ActiveDevices = %d, want 197", ov.KPIs.ActiveDevices)
	}
	if ov.KPIs.Installs30d != 60 || ov.KPIs.Uninstalls30d != 6 {
		t.Fatalf("Installs30d/Uninstalls30d = %d/%d, want 60/6", ov.KPIs.Installs30d, ov.KPIs.Uninstalls30d)
	}
	if ov.KPIs.StoreVisitors30d != 300 || ov.KPIs.StoreAcquisitions30d != 75 || ov.KPIs.StoreCVRPct != 25.0 {
		t.Fatalf("Store KPIs = %+v, want 300 visitors / 75 acq / 25%%", ov.KPIs)
	}
	if ov.Vitals.CrashRatePct != 0.24 || ov.Vitals.ANRRatePct != 0.11 || ov.Vitals.SlowStartRatePct != 1.85 || ov.Vitals.StuckWakelockRatePct != 0.05 {
		t.Fatalf("Vitals percentages mismatch: %+v", ov.Vitals)
	}
	if len(ov.Vitals.TopIssues) != 1 || ov.Vitals.TopIssues[0].IssueID != "iss_991" || ov.Vitals.TopIssues[0].VersionCode != 10002 {
		t.Fatalf("TopIssues mismatch: %+v", ov.Vitals.TopIssues)
	}
	if ov.KPIs.PurchasesTotal != 1 || ov.KPIs.AvgRating != 5.0 || ov.KPIs.ReviewsCount != 1 {
		t.Fatalf("Order/Review KPIs mismatch: %+v", ov.KPIs)
	}
}

func TestCADPlaySync_GracefulDegradationWithoutGCSBucket(t *testing.T) {
	gcsCalled := false
	vitalsCalled := false
	reviewsCalled := false

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/token":
			_, _ = w.Write([]byte(`{"access_token":"tok","token_type":"Bearer","expires_in":3600}`))
		case strings.HasPrefix(r.URL.Path, "/storage/"):
			gcsCalled = true
			w.WriteHeader(http.StatusInternalServerError)
		case strings.HasPrefix(r.URL.Path, "/v1beta1/apps/"):
			vitalsCalled = true
			_, _ = w.Write([]byte(`{"rows":[],"errorIssues":[]}`))
		case strings.HasPrefix(r.URL.Path, "/androidpublisher/"):
			reviewsCalled = true
			_, _ = w.Write([]byte(`{"reviews":[]}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	saPath, _ := writeEphemeralServiceAccountJSON(t, srv.URL+"/token")
	store := newFakeCADPlayStore()

	t.Setenv("CAD_PLAY_SERVICE_ACCOUNT", saPath)
	t.Setenv("CAD_PLAY_REPORT_BUCKET", "")
	t.Setenv("LEADKU_PLAY_REPORT_BUCKET", "")

	syncer := NewCADPlaySync(store)
	syncer.gcsBaseURL = srv.URL
	syncer.reportingBaseURL = srv.URL
	syncer.publisherBaseURL = srv.URL
	syncer.allowedTokenURI = srv.URL + "/token"

	if syncer.GCSConfigured() {
		t.Fatal("GCSConfigured must be false when bucket is unset")
	}
	if !syncer.PublisherConfigured() {
		t.Fatal("PublisherConfigured must be true when SA is set")
	}
	if err := syncer.Sync(context.Background()); err != nil {
		t.Fatalf("Sync must succeed gracefully when GCS bucket is unset: %v", err)
	}
	if gcsCalled {
		t.Fatal("GCS must not be queried when bucket is unset")
	}
	if !vitalsCalled || !reviewsCalled {
		t.Fatalf("expected Vitals (%v) and Reviews (%v) to still sync", vitalsCalled, reviewsCalled)
	}
	if store.lastSuccess == nil || store.lastError != "" {
		t.Fatalf("expected clean sync status, got success=%v err=%q", store.lastSuccess, store.lastError)
	}
}

func TestCADPlaySync_RejectsTotalStorePerformanceAndGzipCSVWorks(t *testing.T) {
	if _, err := ParseCADPlayStorePerformanceCSV(
		"id.coreasia.downloader",
		"202612",
		"total_store_performance_id.coreasia.downloader_202612_traffic_source.csv",
		[]byte("Date,Package name,Traffic source,Store listing visitors,Store listing acquisitions\n"),
	); err == nil {
		t.Fatal("expected total_store_performance_ CSV to be strictly rejected")
	}

	csvContent := "Date,Package name,Traffic source,Store listing acquisitions,Store listing visitors\n" +
		"2026-12-01,id.coreasia.downloader,Google Play search,12,48\n"
	var gzBuf bytes.Buffer
	gzw := gzip.NewWriter(&gzBuf)
	_, _ = gzw.Write(encodeUTF16LEWithBOM(csvContent))
	_ = gzw.Close()

	rows, err := ParseCADPlayStorePerformanceCSV(
		"id.coreasia.downloader",
		"202612",
		"store_performance_id.coreasia.downloader_202612_traffic_source.csv",
		gzBuf.Bytes(),
	)
	if err != nil || len(rows) != 1 || rows[0].Visitors != 48 || rows[0].Acquisitions != 12 {
		t.Fatalf("gzipped UTF-16LE store_performance parse failed: rows=%+v err=%v", rows, err)
	}
}

func TestCADPlaySync_ZeroSecretLeakageInErrorsAndLogs(t *testing.T) {
	var logBuf bytes.Buffer
	prevLogger := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&logBuf, nil)))
	t.Cleanup(func() { slog.SetDefault(prevLogger) })

	// 1. Closed httptest server triggers *url.Error on VerifyProductPurchase
	closedSrv := httptest.NewServer(http.NotFoundHandler())
	closedURL := closedSrv.URL
	closedSrv.Close()

	store := newFakeCADPlayStore()
	syncer := NewCADPlaySync(store)
	syncer.publisherBaseURL = closedURL
	syncer.httpClient = &http.Client{Timeout: 200 * time.Millisecond}

	rawPurchaseToken := "TOP_SECRET_PURCHASE_TOKEN_DO_NOT_LOG_998877"
	_, err := syncer.VerifyProductPurchase(context.Background(), "cad_android_pro_lifetime", rawPurchaseToken)
	if err == nil {
		t.Fatal("expected transport error against closed server")
	}
	if strings.Contains(err.Error(), rawPurchaseToken) {
		t.Fatalf("raw purchaseToken leaked in error: %v", err)
	}

	// Trigger HandleRTDN enrichment failure and assert slog output never logs rawPurchaseToken
	otpJSON := `{"version":"1.0","packageName":"id.coreasia.downloader","oneTimeProductNotification":{"notificationType":1,"purchaseToken":"` + rawPurchaseToken + `","sku":"cad_android_pro_lifetime"}}`
	body, _ := json.Marshal(map[string]any{
		"message": map[string]any{
			"messageId": "msg-leak-check",
			"data":      base64.StdEncoding.EncodeToString([]byte(otpJSON)),
		},
	})
	if _, hErr := syncer.HandleRTDN(context.Background(), body); hErr != nil {
		t.Fatalf("HandleRTDN should degrade gracefully when VerifyProductPurchase fails: %v", hErr)
	}
	if strings.Contains(logBuf.String(), rawPurchaseToken) {
		t.Fatalf("raw purchaseToken leaked in logs: %s", logBuf.String())
	}

	// 2. Corrupted SA private key file must never echo key material into errors or logs
	saPath, keyMarker := writeEphemeralServiceAccountJSON(t, "https://oauth2.googleapis.com/token")
	rawSA, _ := os.ReadFile(saPath)
	corrupted := bytes.Replace(rawSA, []byte("PRIVATE KEY"), []byte("CORRUPTED KEY"), 1)
	_ = os.WriteFile(saPath, corrupted, 0o600)

	syncer2 := NewCADPlaySync(store)
	syncer2.credentialFile = saPath
	err = syncer2.Sync(context.Background())
	if err == nil {
		t.Fatal("expected invalid SA error")
	}
	if strings.Contains(err.Error(), keyMarker) || strings.Contains(logBuf.String(), keyMarker) || strings.Contains(store.lastError, keyMarker) {
		t.Fatal("SA private key snippet leaked into error, log, or DB last_error")
	}
}

func TestCADPlaySync_RTDNVoidTestAndOrderTotalEnrichment(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case strings.Contains(r.URL.Path, "/purchases/productsv2/tokens/"):
			// ProductPurchaseV2 without direct price field -> triggers orders.get fallback
			_, _ = w.Write([]byte(`{
				"orderId": "GPA.3381-1122-3344-55667",
				"regionCode": "US",
				"purchaseCompletionTime": "2026-12-24T12:00:00Z",
				"acknowledgementState": "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
				"purchaseStateContext": {"purchaseState": "PURCHASED"},
				"productLineItem": [{"productId": "cad_android_pro_lifetime"}]
			}`))
		case r.URL.Path == "/androidpublisher/v3/applications/id.coreasia.downloader/orders/GPA.3381-1122-3344-55667":
			_, _ = w.Write([]byte(`{"total":{"currencyCode":"USD","units":"11","nanos":990000000}}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	store := newFakeCADPlayStore()
	syncer := NewCADPlaySync(store)
	syncer.publisherBaseURL = srv.URL
	syncer.httpClient = srv.Client()

	makeRTDN := func(msgID, innerJSON string) []byte {
		b, _ := json.Marshal(map[string]any{
			"message": map[string]any{
				"messageId": msgID,
				"data":      base64.StdEncoding.EncodeToString([]byte(innerJSON)),
			},
		})
		return b
	}

	// 1. testNotification must record event without creating any order
	resTest, err := syncer.HandleRTDN(context.Background(), makeRTDN("msg-test-1",
		`{"version":"1.0","packageName":"id.coreasia.downloader","testNotification":{"version":"1.0"}}`))
	if err != nil || resTest.Kind != "test" || len(store.orders) != 0 {
		t.Fatalf("testNotification should not create order: res=%+v orders=%d err=%v", resTest, len(store.orders), err)
	}

	// 2. Purchase enriched via orders.get fallback (USD 11.99 = 11_990_000 micros)
	tok := "us-purchase-tok-001"
	_, err = syncer.HandleRTDN(context.Background(), makeRTDN("msg-buy-us",
		`{"version":"1.0","packageName":"id.coreasia.downloader","eventTimeMillis":"1766577600000","oneTimeProductNotification":{"notificationType":1,"purchaseToken":"`+tok+`","sku":"cad_android_pro_lifetime"}}`))
	if err != nil {
		t.Fatalf("purchase RTDN failed: %v", err)
	}
	ord := store.orders[SHA256Hex(tok)]
	if ord.PriceMicros != 11_990_000 || ord.Currency == nil || *ord.Currency != "USD" {
		t.Fatalf("expected USD 11_990_000 micros from orders.get enrichment, got %+v", ord)
	}

	// 3. voidedPurchaseNotification marks order voided while preserving price/currency/region
	_, err = syncer.HandleRTDN(context.Background(), makeRTDN("msg-void-us",
		`{"version":"1.0","packageName":"id.coreasia.downloader","eventTimeMillis":"1766581200000","voidedPurchaseNotification":{"purchaseToken":"`+tok+`","orderId":"GPA.3381-1122-3344-55667","productType":0,"refundType":1}}`))
	if err != nil {
		t.Fatalf("void RTDN failed: %v", err)
	}
	ordAfterVoid := store.orders[SHA256Hex(tok)]
	if ordAfterVoid.PurchaseState != "voided" || ordAfterVoid.PriceMicros != 11_990_000 {
		t.Fatalf("expected voided order preserving price_micros, got %+v", ordAfterVoid)
	}

	// 4. Out-of-order delayed purchase notification must NOT un-void an already voided order
	_, err = syncer.HandleRTDN(context.Background(), makeRTDN("msg-delayed-buy-us",
		`{"version":"1.0","packageName":"id.coreasia.downloader","eventTimeMillis":"1766577601000","oneTimeProductNotification":{"notificationType":1,"purchaseToken":"`+tok+`","sku":"cad_android_pro_lifetime"}}`))
	if err != nil {
		t.Fatalf("delayed purchase RTDN failed: %v", err)
	}
	if store.orders[SHA256Hex(tok)].PurchaseState != "voided" {
		t.Fatalf("out-of-order purchase notification un-voided an already voided order")
	}

	ov, err := syncer.Overview(context.Background())
	if err != nil || ov.KPIs.PurchasesTotal != 0 || ov.KPIs.Refunds30d != 1 {
		t.Fatalf("KPIs after void mismatch: kpis=%+v err=%v", ov.KPIs, err)
	}
}
