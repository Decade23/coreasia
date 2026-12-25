package service

import (
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/binary"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf16"
	"unicode/utf8"

	"github.com/coreasia/gateway/internal/model"
	"golang.org/x/oauth2/google"
)

const (
	defaultCADPlayPackageName = "id.coreasia.downloader"
	defaultCADPlayProductID   = "cad_android_pro_lifetime"

	defaultGCSBaseURL       = "https://storage.googleapis.com"
	defaultReportingBaseURL = "https://playdeveloperreporting.googleapis.com"
	defaultPublisherBaseURL = "https://androidpublisher.googleapis.com"
	defaultOAuthTokenURI    = "https://oauth2.googleapis.com/token"
)

var (
	cadPlayBucketPattern = regexp.MustCompile(`^pubsite_prod(?:_rev)?_[0-9]{5,40}$`)

	ErrPlayNotConfigured     = errors.New("Kredensial Google Play Service Account belum dikonfigurasi")
	ErrPlaySyncRunning       = errors.New("Sinkronisasi Google Play sedang berjalan")
	ErrPlayReviewNotFound    = errors.New("Ulasan Google Play")
	ErrInvalidReplyLength    = errors.New("Balasan ulasan wajib diisi antara 1 hingga 350 karakter")
	ErrInvalidReviewID       = errors.New("ID ulasan tidak valid")
	ErrInvalidRTDNPayload    = errors.New("Payload RTDN Pub/Sub tidak valid")
)

type CADPlaySyncStore interface {
	ImportInstalls(ctx context.Context, daily []model.CADPlayDailyPoint, countries []model.CADPlayCountryDayRecord, sourceObject string) error
	ImportStoreSourcesMonth(ctx context.Context, month string, sources []model.CADPlayStoreSourceRecord) error
	SaveVitals(ctx context.Context, v model.CADPlayVitals) error
	RecordPlaySync(ctx context.Context, success bool, message string) error
	UpsertReviews(ctx context.Context, reviews []model.CADPlayReviewRow) error
	GetReview(ctx context.Context, reviewID string) (*model.CADPlayReviewRow, error)
	UpdateReviewReply(ctx context.Context, reviewID, replyText string, repliedAt time.Time) (*model.CADPlayReviewRow, error)
	HasRTDNEvent(ctx context.Context, messageID string) (bool, error)
	ApplyRTDNEvent(ctx context.Context, evt model.CADPlayRTDNEvent, order *model.CADPlayOrderUpsert) (duplicate bool, err error)
	Overview(ctx context.Context, packageName, productID string, syncInfo model.CADPlaySyncInfo) (*model.CADPlayOverview, error)
}

type VerifiedPlayPurchase struct {
	OrderID              *string
	ProductID            string
	PurchaseState        string
	AcknowledgementState string
	RegionCode           *string
	Currency             *string
	PriceMicros          int64
	PurchaseTime         *time.Time
}

type CADPlayRTDNResult struct {
	Received         bool   `json:"received"`
	Duplicate        bool   `json:"duplicate,omitempty"`
	Kind             string `json:"kind,omitempty"`
	NotificationType int    `json:"notification_type,omitempty"`
	Ignored          string `json:"ignored,omitempty"`
}

type CADPlaySync struct {
	store          CADPlaySyncStore
	packageName    string
	productID      string
	bucket         string
	credentialFile string
	rtdnToken      string

	gcsBaseURL       string
	reportingBaseURL string
	publisherBaseURL string
	allowedTokenURI  string
	httpClient       *http.Client
	nowFn            func() time.Time

	lock sync.Mutex
}

func NewCADPlaySync(store CADPlaySyncStore) *CADPlaySync {
	pkg := strings.TrimSpace(os.Getenv("CAD_PLAY_PACKAGE_NAME"))
	if pkg == "" {
		pkg = defaultCADPlayPackageName
	}
	prod := strings.TrimSpace(os.Getenv("CAD_PLAY_PRODUCT_ID"))
	if prod == "" {
		prod = defaultCADPlayProductID
	}
	cred := strings.TrimSpace(os.Getenv("CAD_PLAY_SERVICE_ACCOUNT"))
	if cred == "" {
		cred = strings.TrimSpace(os.Getenv("LEADKU_PLAY_SERVICE_ACCOUNT"))
	}
	bucket := strings.TrimSpace(os.Getenv("CAD_PLAY_REPORT_BUCKET"))
	if bucket == "" {
		bucket = strings.TrimSpace(os.Getenv("LEADKU_PLAY_REPORT_BUCKET"))
	}
	rtdn := strings.TrimSpace(os.Getenv("CAD_PLAY_RTDN_TOKEN"))

	return &CADPlaySync{
		store:            store,
		packageName:      pkg,
		productID:        prod,
		bucket:           bucket,
		credentialFile:   cred,
		rtdnToken:        rtdn,
		gcsBaseURL:       defaultGCSBaseURL,
		reportingBaseURL: defaultReportingBaseURL,
		publisherBaseURL: defaultPublisherBaseURL,
		allowedTokenURI:  defaultOAuthTokenURI,
		nowFn:            func() time.Time { return time.Now().UTC() },
	}
}

func (s *CADPlaySync) PackageName() string { return s.packageName }
func (s *CADPlaySync) ProductID() string   { return s.productID }

func (s *CADPlaySync) PublisherConfigured() bool {
	return s.credentialFile != "" || s.httpClient != nil
}

func (s *CADPlaySync) GCSConfigured() bool {
	return cadPlayBucketPattern.MatchString(s.bucket) && s.PublisherConfigured()
}

func (s *CADPlaySync) RTDNSecretConfigured() bool {
	return s.rtdnToken != ""
}

func (s *CADPlaySync) SyncFlags() model.CADPlaySyncInfo {
	return model.CADPlaySyncInfo{
		GCSConfigured:        s.GCSConfigured(),
		PublisherConfigured:  s.PublisherConfigured(),
		RTDNSecretConfigured: s.RTDNSecretConfigured(),
	}
}

func (s *CADPlaySync) VerifyRTDNToken(candidate string) (configured bool, valid bool) {
	want := strings.TrimSpace(s.rtdnToken)
	if want == "" {
		return false, false
	}
	got := strings.TrimSpace(candidate)
	if got == "" {
		return true, false
	}
	gotSum := sha256.Sum256([]byte(got))
	wantSum := sha256.Sum256([]byte(want))
	return true, subtle.ConstantTimeCompare(gotSum[:], wantSum[:]) == 1
}

func (s *CADPlaySync) Overview(ctx context.Context) (*model.CADPlayOverview, error) {
	ov, err := s.store.Overview(ctx, s.packageName, s.productID, s.SyncFlags())
	if err != nil {
		return nil, err
	}
	ov.Sync.GCSConfigured = s.GCSConfigured()
	ov.Sync.PublisherConfigured = s.PublisherConfigured()
	ov.Sync.RTDNSecretConfigured = s.RTDNSecretConfigured()
	ov.NormalizeSlices()
	return ov, nil
}

func (s *CADPlaySync) Start(parent context.Context) func() {
	ctx, cancel := context.WithCancel(parent)
	if !s.PublisherConfigured() {
		return cancel
	}
	go func() {
		_ = s.Sync(ctx)
		ticker := time.NewTicker(6 * time.Hour)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				_ = s.Sync(ctx)
			}
		}
	}()
	return cancel
}

func (s *CADPlaySync) Sync(parent context.Context) error {
	if !s.PublisherConfigured() {
		return ErrPlayNotConfigured
	}
	if !s.lock.TryLock() {
		return ErrPlaySyncRunning
	}
	defer s.lock.Unlock()

	ctx, cancel := context.WithTimeout(parent, 90*time.Second)
	defer cancel()

	err := s.runSync(ctx)
	msg := ""
	if err != nil {
		msg = err.Error()
	}

	recordCtx, done := context.WithTimeout(context.WithoutCancel(parent), 5*time.Second)
	defer done()
	if recErr := s.store.RecordPlaySync(recordCtx, err == nil, msg); recErr != nil && err == nil {
		return errors.New("Status sinkronisasi Google Play belum tersimpan")
	}
	return err
}

func (s *CADPlaySync) oauthClient(ctx context.Context) (*http.Client, error) {
	if s.httpClient != nil {
		return s.httpClient, nil
	}
	if s.credentialFile == "" {
		return nil, ErrPlayNotConfigured
	}
	// Never log raw credential contents or key material.
	raw, err := os.ReadFile(s.credentialFile)
	if err != nil || len(raw) == 0 || len(raw) > 65536 {
		return nil, errors.New("Kredensial Google Play Service Account belum tersedia")
	}
	var info struct {
		Type     string `json:"type"`
		TokenURI string `json:"token_uri"`
	}
	if json.Unmarshal(raw, &info) != nil || info.Type != "service_account" || info.TokenURI != s.allowedTokenURI {
		return nil, errors.New("Kredensial Google Play Service Account tidak valid")
	}
	scopes := []string{
		"https://www.googleapis.com/auth/androidpublisher",
		"https://www.googleapis.com/auth/playdeveloperreporting",
	}
	if cadPlayBucketPattern.MatchString(s.bucket) {
		scopes = append(scopes, "https://www.googleapis.com/auth/devstorage.read_only")
	}
	cfg, err := google.JWTConfigFromJSON(raw, scopes...)
	if err != nil {
		return nil, errors.New("Kredensial Google Play Service Account tidak valid")
	}
	client := cfg.Client(ctx)
	client.Timeout = 20 * time.Second
	client.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
	return client, nil
}

func (s *CADPlaySync) runSync(ctx context.Context) error {
	client, err := s.oauthClient(ctx)
	if err != nil {
		return err
	}
	now := s.nowFn().UTC()

	// (a) Graceful degradation: pull GCS monthly CSVs ONLY when GCS bucket + SA are both configured.
	if s.GCSConfigured() {
		if err := s.pullGCSReports(ctx, client, now); err != nil {
			return err
		}
	}

	// (b) Pull Android Vitals (Play Developer Reporting v1beta1) + Play Store Reviews (Android Publisher v3).
	if err := s.pullVitals(ctx, client, now); err != nil {
		return err
	}
	if err := s.pullReviews(ctx, client); err != nil {
		return err
	}
	return nil
}

// ───────────────────────── (a) GCS Monthly CSV Reports ─────────────────────────

func (s *CADPlaySync) pullGCSReports(ctx context.Context, client *http.Client, now time.Time) error {
	monthStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	base := strings.TrimRight(s.gcsBaseURL, "/")

	for m := 0; m < 3; m++ {
		ym := monthStart.AddDate(0, -m, 0).Format("200601")

		// 1. Country installs CSV -> cad_play_daily + cad_play_country_daily
		installsFile := fmt.Sprintf("installs_%s_%s_country.csv", s.packageName, ym)
		installsObj := "stats/installs/" + installsFile
		rawInstalls, found, err := s.fetchGCSObject(ctx, client, base, installsObj)
		if err != nil {
			return err
		}
		if found {
			daily, countries, parseErr := ParseCADPlayInstallsCSV(s.packageName, installsFile, rawInstalls)
			if parseErr != nil {
				return parseErr
			}
			if len(daily) > 0 {
				if err := s.store.ImportInstalls(ctx, daily, countries, installsFile); err != nil {
					return errors.New("Laporan instalasi Google Play belum tersimpan")
				}
			}
		}

		// 2. Store performance traffic source CSV -> cad_play_store_sources
		// Strictly store_performance_<pkg>_YYYYMM_traffic_source.csv (NEVER total_store_performance_).
		storeFile := fmt.Sprintf("store_performance_%s_%s_traffic_source.csv", s.packageName, ym)
		storeObj := "stats/store_performance/" + storeFile
		rawStore, found, err := s.fetchGCSObject(ctx, client, base, storeObj)
		if err != nil {
			return err
		}
		if found {
			sources, parseErr := ParseCADPlayStorePerformanceCSV(s.packageName, ym, storeFile, rawStore)
			if parseErr != nil {
				return parseErr
			}
			if err := s.store.ImportStoreSourcesMonth(ctx, ym, sources); err != nil {
				return errors.New("Laporan konversi Google Play Store belum tersimpan")
			}
		}
	}
	return nil
}

func (s *CADPlaySync) fetchGCSObject(ctx context.Context, client *http.Client, base, object string) ([]byte, bool, error) {
	endpoint := base + "/storage/v1/b/" + url.PathEscape(s.bucket) + "/o/" + url.PathEscape(object) + "?alt=media"
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, false, errors.New("Permintaan laporan Google Play tidak valid")
	}
	res, err := client.Do(req)
	if err != nil {
		return nil, false, errors.New("Sambungan Google Cloud Storage laporan Play gagal")
	}
	defer res.Body.Close()

	if res.StatusCode == http.StatusNotFound {
		return nil, false, nil
	}
	if res.StatusCode != http.StatusOK {
		return nil, false, fmt.Errorf("Akses laporan Google Play GCS ditolak (%d)", res.StatusCode)
	}
	const maxCSVBytes = 5 * 1024 * 1024
	data, readErr := io.ReadAll(io.LimitReader(res.Body, maxCSVBytes+1))
	if readErr != nil || len(data) > maxCSVBytes {
		return nil, false, errors.New("Laporan Google Play GCS tidak dapat dibaca")
	}
	return data, true, nil
}

func decodePlayCSVBytes(raw []byte) (string, error) {
	if len(raw) >= 2 && raw[0] == 0x1f && raw[1] == 0x8b {
		gz, err := gzip.NewReader(bytes.NewReader(raw))
		if err != nil {
			return "", errors.New("Arsip laporan Google Play rusak")
		}
		defer gz.Close()
		const maxUnzipped = 10 * 1024 * 1024
		unzipped, err := io.ReadAll(io.LimitReader(gz, maxUnzipped+1))
		if err != nil || len(unzipped) > maxUnzipped {
			return "", errors.New("Arsip laporan Google Play terlalu besar")
		}
		raw = unzipped
	}

	if len(raw) >= 2 && raw[0] == 0xff && raw[1] == 0xfe {
		if len(raw)%2 != 0 {
			return "", errors.New("Laporan UTF-16LE tidak lengkap")
		}
		u := make([]uint16, (len(raw)-2)/2)
		for i := range u {
			u[i] = binary.LittleEndian.Uint16(raw[2+i*2:])
		}
		return strings.TrimPrefix(string(utf16.Decode(u)), "\ufeff"), nil
	}

	if len(raw) >= 2 && raw[0] == 0xfe && raw[1] == 0xff {
		if len(raw)%2 != 0 {
			return "", errors.New("Laporan UTF-16BE tidak lengkap")
		}
		u := make([]uint16, (len(raw)-2)/2)
		for i := range u {
			u[i] = binary.BigEndian.Uint16(raw[2+i*2:])
		}
		return strings.TrimPrefix(string(utf16.Decode(u)), "\ufeff"), nil
	}

	return strings.TrimPrefix(string(raw), "\ufeff"), nil
}

func parseNonNegativeCSVInt(s string) (int, error) {
	trimmed := strings.TrimSpace(s)
	if trimmed == "" {
		return 0, nil
	}
	n, err := strconv.Atoi(trimmed)
	if err != nil || n < 0 || n > 1_000_000_000 {
		return 0, errors.New("Nilai angka laporan Google Play tidak valid")
	}
	return n, nil
}

func ParseCADPlayInstallsCSV(pkg, fileName string, raw []byte) ([]model.CADPlayDailyPoint, []model.CADPlayCountryDayRecord, error) {
	expectedRe := regexp.MustCompile(`^installs_` + regexp.QuoteMeta(pkg) + `_[0-9]{6}_country\.csv$`)
	if !expectedRe.MatchString(fileName) {
		return nil, nil, errors.New("Nama berkas laporan instalasi Google Play tidak sesuai")
	}

	decoded, err := decodePlayCSVBytes(raw)
	if err != nil {
		return nil, nil, err
	}
	reader := csv.NewReader(strings.NewReader(decoded))
	reader.FieldsPerRecord = -1

	header, err := reader.Read()
	if err != nil {
		return nil, nil, errors.New("Laporan instalasi Google Play kosong")
	}
	cols := make(map[string]int, len(header))
	for i, h := range header {
		cols[strings.ToLower(strings.TrimSpace(h))] = i
	}
	for _, req := range []string{"date", "package name", "country", "daily device installs", "daily device uninstalls"} {
		if _, ok := cols[req]; !ok {
			return nil, nil, fmt.Errorf("Kolom laporan instalasi tidak tersedia: %s", req)
		}
	}

	get := func(row []string, key string) string {
		idx, ok := cols[key]
		if !ok || idx >= len(row) {
			return ""
		}
		return strings.TrimSpace(row[idx])
	}

	activeCol := ""
	for _, candidate := range []string{"installs on active devices", "active device installs", "current device installs"} {
		if _, ok := cols[candidate]; ok {
			activeCol = candidate
			break
		}
	}

	dailyMap := make(map[string]model.CADPlayDailyPoint)
	countryMap := make(map[string]model.CADPlayCountryDayRecord)
	rows := 0

	for {
		row, readErr := reader.Read()
		if readErr == io.EOF {
			break
		}
		if readErr != nil || len(row) != len(header) {
			return nil, nil, errors.New("Baris laporan instalasi Google Play tidak lengkap")
		}
		rows++
		if rows > 100_000 {
			return nil, nil, errors.New("Laporan instalasi Google Play terlalu besar")
		}
		if !strings.EqualFold(get(row, "package name"), pkg) {
			return nil, nil, errors.New("Package laporan instalasi tidak cocok")
		}
		day := get(row, "date")
		if _, err := time.Parse("2006-01-02", day); err != nil {
			return nil, nil, errors.New("Tanggal laporan instalasi tidak valid")
		}
		installs, err := parseNonNegativeCSVInt(get(row, "daily device installs"))
		if err != nil {
			return nil, nil, err
		}
		uninstalls, err := parseNonNegativeCSVInt(get(row, "daily device uninstalls"))
		if err != nil {
			return nil, nil, err
		}
		active := 0
		if activeCol != "" {
			active, err = parseNonNegativeCSVInt(get(row, activeCol))
			if err != nil {
				return nil, nil, err
			}
		}

		dp := dailyMap[day]
		dp.Day = day
		dp.DailyInstalls += installs
		dp.DailyUninstalls += uninstalls
		dp.ActiveDevices += active
		dailyMap[day] = dp

		cc := strings.ToUpper(get(row, "country"))
		if cc == "" {
			cc = "XX"
		}
		if len(cc) > 8 {
			cc = cc[:8]
		}
		ckey := day + ":" + cc
		cr := countryMap[ckey]
		cr.Day = day
		cr.Country = cc
		cr.DailyInstalls += installs
		cr.ActiveDevices += active
		countryMap[ckey] = cr
	}

	daily := make([]model.CADPlayDailyPoint, 0, len(dailyMap))
	for _, d := range dailyMap {
		daily = append(daily, d)
	}
	sort.Slice(daily, func(i, j int) bool { return daily[i].Day < daily[j].Day })

	countries := make([]model.CADPlayCountryDayRecord, 0, len(countryMap))
	for _, c := range countryMap {
		countries = append(countries, c)
	}
	sort.Slice(countries, func(i, j int) bool {
		if countries[i].Day != countries[j].Day {
			return countries[i].Day < countries[j].Day
		}
		return countries[i].Country < countries[j].Country
	})

	return daily, countries, nil
}

func ParseCADPlayStorePerformanceCSV(pkg, month, fileName string, raw []byte) ([]model.CADPlayStoreSourceRecord, error) {
	if strings.HasPrefix(strings.ToLower(fileName), "total_store_performance_") {
		return nil, errors.New("Dilarang memakai total_store_performance_; gunakan store_performance_")
	}
	expectedName := fmt.Sprintf("store_performance_%s_%s_traffic_source.csv", pkg, month)
	if fileName != expectedName {
		return nil, errors.New("Nama berkas store_performance Google Play tidak sesuai")
	}

	decoded, err := decodePlayCSVBytes(raw)
	if err != nil {
		return nil, err
	}
	reader := csv.NewReader(strings.NewReader(decoded))
	reader.FieldsPerRecord = -1

	header, err := reader.Read()
	if err != nil {
		return nil, errors.New("Laporan store_performance Google Play kosong")
	}
	cols := make(map[string]int, len(header))
	for i, h := range header {
		cols[strings.ToLower(strings.TrimSpace(h))] = i
	}

	sourceCol := "traffic source"
	if _, ok := cols[sourceCol]; !ok {
		if _, okAlt := cols["acquisition channel"]; okAlt {
			sourceCol = "acquisition channel"
		} else {
			return nil, errors.New("Kolom laporan store_performance tidak tersedia: traffic source")
		}
	}
	for _, req := range []string{"package name", "store listing visitors", "store listing acquisitions"} {
		if _, ok := cols[req]; !ok {
			return nil, fmt.Errorf("Kolom laporan store_performance tidak tersedia: %s", req)
		}
	}

	get := func(row []string, key string) string {
		idx, ok := cols[key]
		if !ok || idx >= len(row) {
			return ""
		}
		return strings.TrimSpace(row[idx])
	}

	agg := make(map[string]model.CADPlayStoreSourceRecord)
	rows := 0
	for {
		row, readErr := reader.Read()
		if readErr == io.EOF {
			break
		}
		if readErr != nil || len(row) != len(header) {
			return nil, errors.New("Baris laporan store_performance Google Play tidak lengkap")
		}
		rows++
		if rows > 100_000 {
			return nil, errors.New("Laporan store_performance Google Play terlalu besar")
		}
		if !strings.EqualFold(get(row, "package name"), pkg) {
			return nil, errors.New("Package laporan store_performance tidak cocok")
		}
		src := get(row, sourceCol)
		if src == "" {
			src = "Other"
		}
		visitors, err := parseNonNegativeCSVInt(get(row, "store listing visitors"))
		if err != nil {
			return nil, err
		}
		acquisitions, err := parseNonNegativeCSVInt(get(row, "store listing acquisitions"))
		if err != nil {
			return nil, err
		}
		rec := agg[src]
		rec.Month = month
		rec.TrafficSource = src
		rec.Visitors += visitors
		rec.Acquisitions += acquisitions
		agg[src] = rec
	}

	out := make([]model.CADPlayStoreSourceRecord, 0, len(agg))
	for _, r := range agg {
		out = append(out, r)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Acquisitions != out[j].Acquisitions {
			return out[i].Acquisitions > out[j].Acquisitions
		}
		if out[i].Visitors != out[j].Visitors {
			return out[i].Visitors > out[j].Visitors
		}
		return out[i].TrafficSource < out[j].TrafficSource
	})
	return out, nil
}

// ───────────────────────── (b.1) Play Developer Reporting API v1beta1 ─────────────────────────

type playDateObj struct {
	Year  int `json:"year"`
	Month int `json:"month"`
	Day   int `json:"day"`
}

func toPlayDate(t time.Time) playDateObj {
	return playDateObj{Year: t.Year(), Month: int(t.Month()), Day: t.Day()}
}

func (d playDateObj) toTimeUTC() (time.Time, bool) {
	if d.Year <= 0 || d.Month < 1 || d.Month > 12 || d.Day < 1 || d.Day > 31 {
		return time.Time{}, false
	}
	return time.Date(d.Year, time.Month(d.Month), d.Day, 0, 0, 0, 0, time.UTC), true
}

type playMetricQueryReq struct {
	TimelineSpec struct {
		AggregationPeriod string      `json:"aggregationPeriod"`
		StartTime         playDateObj `json:"startTime"`
		EndTime           playDateObj `json:"endTime"`
	} `json:"timelineSpec"`
	Dimensions []string `json:"dimensions,omitempty"`
	Metrics    []string `json:"metrics"`
	Filter     string   `json:"filter,omitempty"`
	PageSize   int      `json:"pageSize,omitempty"`
}

type playMetricQueryResp struct {
	Rows []playMetricRow `json:"rows"`
}

type playDimVal struct {
	Dimension   string `json:"dimension"`
	StringValue string `json:"stringValue"`
}

type playMetVal struct {
	Metric       string `json:"metric"`
	DecimalValue *struct {
		Value string `json:"value"`
	} `json:"decimalValue"`
}

type playMetricRow struct {
	StartTime       playDateObj  `json:"startTime"`
	Dimensions      []playDimVal `json:"dimensions"`
	DimensionValues []playDimVal `json:"dimensionValues"`
	Metrics         []playMetVal `json:"metrics"`
	MetricValues    []playMetVal `json:"metricValues"`
}

func (r *playMetricRow) allDimensions() []playDimVal {
	if len(r.Dimensions) > 0 {
		return r.Dimensions
	}
	return r.DimensionValues
}

func (r *playMetricRow) allMetrics() []playMetVal {
	if len(r.Metrics) > 0 {
		return r.Metrics
	}
	return r.MetricValues
}

func (s *CADPlaySync) fetchMetricSetEndDate(ctx context.Context, client *http.Client, base, metricSet string, now time.Time) (time.Time, *time.Time) {
	// Default safe Play Vitals date (Pacific Time T-2 days).
	fallbackEnd := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC).AddDate(0, 0, -2)

	endpoint := fmt.Sprintf("%s/v1beta1/apps/%s/%s", base, url.PathEscape(s.packageName), metricSet)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return fallbackEnd, nil
	}
	res, err := client.Do(req)
	if err != nil {
		return fallbackEnd, nil
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fallbackEnd, nil
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, 256*1024))
	if err != nil {
		return fallbackEnd, nil
	}
	var meta struct {
		FreshnessInfo struct {
			Freshnesses []struct {
				AggregationPeriod string      `json:"aggregationPeriod"`
				LatestEndTime     playDateObj `json:"latestEndTime"`
			} `json:"freshnesses"`
			Freshness []struct {
				AggregationPeriod string      `json:"aggregationPeriod"`
				LatestEndTime     playDateObj `json:"latestEndTime"`
			} `json:"freshness"`
		} `json:"freshnessInfo"`
	}
	if json.Unmarshal(body, &meta) != nil {
		return fallbackEnd, nil
	}
	items := meta.FreshnessInfo.Freshnesses
	if len(items) == 0 {
		items = meta.FreshnessInfo.Freshness
	}
	for _, f := range items {
		if f.AggregationPeriod == "DAILY" {
			if t, ok := f.LatestEndTime.toTimeUTC(); ok {
				return t, &t
			}
		}
	}
	return fallbackEnd, nil
}

func (s *CADPlaySync) queryMetricSet(
	ctx context.Context,
	client *http.Client,
	base, metricSet string,
	startDate, endDate time.Time,
	dimensions []string,
	filter string,
	metrics []string,
	preferMetrics []string,
	requireDimKey, requireDimVal string,
) (ratePct float64, distinctUsers int, err error) {
	var q playMetricQueryReq
	q.TimelineSpec.AggregationPeriod = "DAILY"
	q.TimelineSpec.StartTime = toPlayDate(startDate)
	q.TimelineSpec.EndTime = toPlayDate(endDate)
	q.Dimensions = dimensions
	q.Filter = filter
	q.Metrics = metrics
	q.PageSize = 30

	payload, _ := json.Marshal(q)
	endpoint := fmt.Sprintf("%s/v1beta1/apps/%s/%s:query", base, url.PathEscape(s.packageName), metricSet)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		return 0, 0, errors.New("Permintaan Android Vitals tidak valid")
	}
	req.Header.Set("Content-Type", "application/json")

	res, err := client.Do(req)
	if err != nil {
		return 0, 0, errors.New("Sambungan Google Play Developer Reporting gagal")
	}
	defer res.Body.Close()

	if res.StatusCode == http.StatusNotFound {
		// Newly created apps without accumulated vitals telemetry cleanly report 0%.
		return 0, 0, nil
	}
	if res.StatusCode != http.StatusOK {
		return 0, 0, fmt.Errorf("Query Android Vitals %s gagal (%d)", metricSet, res.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(res.Body, 1024*1024))
	if err != nil {
		return 0, 0, errors.New("Respons Android Vitals tidak dapat dibaca")
	}
	var parsed playMetricQueryResp
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return 0, 0, errors.New("Format respons Android Vitals tidak valid")
	}
	if len(parsed.Rows) == 0 {
		return 0, 0, nil
	}

	// Pick the row with the latest startTime matching any required dimension value.
	var chosen *playMetricRow
	var chosenDate time.Time
	for i := range parsed.Rows {
		row := &parsed.Rows[i]
		dims := row.allDimensions()
		if requireDimKey != "" {
			matched := false
			for _, dv := range dims {
				if dv.Dimension == requireDimKey && strings.EqualFold(dv.StringValue, requireDimVal) {
					matched = true
					break
				}
			}
			if !matched {
				continue
			}
		}
		rowDate, ok := row.StartTime.toTimeUTC()
		if chosen == nil || (ok && !rowDate.Before(chosenDate)) || !ok {
			chosen = row
			if ok {
				chosenDate = rowDate
			}
		}
	}
	if chosen == nil {
		return 0, 0, nil
	}

	mets := chosen.allMetrics()
	vals := make(map[string]float64, len(mets))
	for _, mv := range mets {
		if mv.DecimalValue == nil {
			continue
		}
		if f, parseErr := strconv.ParseFloat(strings.TrimSpace(mv.DecimalValue.Value), 64); parseErr == nil && !math.IsNaN(f) && !math.IsInf(f, 0) && f >= 0 {
			vals[mv.Metric] = f
		}
	}

	for _, key := range preferMetrics {
		if v, ok := vals[key]; ok {
			// Google Play Reporting API returns rates as decimal fractions (e.g. 0.0109 = 1.09%).
			pct := math.Round(v*100.0*10000.0) / 10000.0
			ratePct = pct
			break
		}
	}
	if du, ok := vals["distinctUsers"]; ok {
		distinctUsers = int(math.Round(du))
	}
	return ratePct, distinctUsers, nil
}

func parseFlexibleInt64(raw json.RawMessage) int64 {
	s := strings.TrimSpace(string(raw))
	if s == "" || s == "null" {
		return 0
	}
	if strings.HasPrefix(s, `"`) {
		var str string
		if json.Unmarshal(raw, &str) == nil {
			if n, err := strconv.ParseInt(strings.TrimSpace(str), 10, 64); err == nil && n >= 0 {
				return n
			}
			if f, err := strconv.ParseFloat(strings.TrimSpace(str), 64); err == nil && f >= 0 {
				return int64(math.Round(f))
			}
		}
		return 0
	}
	if strings.HasPrefix(s, "{") {
		var dec struct {
			Value string `json:"value"`
		}
		if json.Unmarshal(raw, &dec) == nil {
			if f, err := strconv.ParseFloat(strings.TrimSpace(dec.Value), 64); err == nil && f >= 0 {
				return int64(math.Round(f))
			}
		}
		return 0
	}
	var n int64
	if json.Unmarshal(raw, &n) == nil && n >= 0 {
		return n
	}
	var f float64
	if json.Unmarshal(raw, &f) == nil && f >= 0 {
		return int64(math.Round(f))
	}
	return 0
}

func (s *CADPlaySync) searchErrorIssues(ctx context.Context, client *http.Client, base string) ([]model.CADPlayIssue, error) {
	endpoint := fmt.Sprintf("%s/v1beta1/apps/%s/errorIssues:search?pageSize=10", base, url.PathEscape(s.packageName))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, errors.New("Permintaan daftar isu Android Vitals tidak valid")
	}
	res, err := client.Do(req)
	if err != nil {
		return nil, errors.New("Sambungan pencarian isu Android Vitals gagal")
	}
	defer res.Body.Close()

	if res.StatusCode == http.StatusNotFound {
		return []model.CADPlayIssue{}, nil
	}
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("Pencarian isu Android Vitals gagal (%d)", res.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(res.Body, 1024*1024))
	if err != nil {
		return nil, errors.New("Respons isu Android Vitals tidak dapat dibaca")
	}
	var resp struct {
		ErrorIssues []struct {
			Name           string `json:"name"`
			Type           string `json:"type"`
			Cause          string `json:"cause"`
			Location       string `json:"location"`
			LastAppVersion *struct {
				VersionCode json.RawMessage `json:"versionCode"`
			} `json:"lastAppVersion"`
			FirstAppVersion *struct {
				VersionCode json.RawMessage `json:"versionCode"`
			} `json:"firstAppVersion"`
			VersionCode      json.RawMessage `json:"versionCode"`
			ErrorReportCount json.RawMessage `json:"errorReportCount"`
			DistinctUsers    json.RawMessage `json:"distinctUsers"`
		} `json:"errorIssues"`
	}
	if err := json.Unmarshal(raw, &resp); err != nil {
		return nil, errors.New("Format respons isu Android Vitals tidak valid")
	}

	issues := make([]model.CADPlayIssue, 0, len(resp.ErrorIssues))
	for _, item := range resp.ErrorIssues {
		issueID := strings.TrimSpace(item.Name)
		if idx := strings.LastIndex(issueID, "/"); idx >= 0 && idx+1 < len(issueID) {
			issueID = issueID[idx+1:]
		}
		if issueID == "" {
			continue
		}
		issueType := strings.TrimSpace(item.Type)
		switch issueType {
		case "APPLICATION_NOT_RESPONDING":
			issueType = "ANR"
		case "":
			issueType = "CRASH"
		}
		title := strings.TrimSpace(item.Cause)
		subtitle := strings.TrimSpace(item.Location)
		if title == "" {
			title = subtitle
			subtitle = ""
		}
		if title == "" {
			title = issueID
		}
		var vCode int64
		if item.LastAppVersion != nil {
			vCode = parseFlexibleInt64(item.LastAppVersion.VersionCode)
		}
		if vCode == 0 && item.FirstAppVersion != nil {
			vCode = parseFlexibleInt64(item.FirstAppVersion.VersionCode)
		}
		if vCode == 0 {
			vCode = parseFlexibleInt64(item.VersionCode)
		}

		issues = append(issues, model.CADPlayIssue{
			IssueID:       issueID,
			Type:          issueType,
			Title:         title,
			Subtitle:      subtitle,
			VersionCode:   vCode,
			ErrorCount:    parseFlexibleInt64(item.ErrorReportCount),
			AffectedUsers: parseFlexibleInt64(item.DistinctUsers),
		})
	}
	return issues, nil
}

func (s *CADPlaySync) pullVitals(ctx context.Context, client *http.Client, now time.Time) error {
	base := strings.TrimRight(s.reportingBaseURL, "/")
	endDate, freshUntil := s.fetchMetricSetEndDate(ctx, client, base, "crashRateMetricSet", now)
	if freshUntil == nil {
		t := endDate
		freshUntil = &t
	}
	windowFor := func(metricSet string) (time.Time, time.Time) {
		if ed, fu := s.fetchMetricSetEndDate(ctx, client, base, metricSet, now); fu != nil {
			return ed.AddDate(0, 0, -7), ed
		}
		return endDate.AddDate(0, 0, -7), endDate
	}

	s1, e1 := endDate.AddDate(0, 0, -7), endDate
	crashPct, du1, err := s.queryMetricSet(
		ctx, client, base, "crashRateMetricSet", s1, e1, nil, "",
		[]string{"userPerceivedCrashRate7dUserWeighted", "userPerceivedCrashRate", "crashRate7dUserWeighted", "crashRate", "distinctUsers"},
		[]string{"userPerceivedCrashRate7dUserWeighted", "crashRate7dUserWeighted", "userPerceivedCrashRate", "crashRate"},
		"", "",
	)
	if err != nil {
		return err
	}

	s2, e2 := windowFor("anrRateMetricSet")
	anrPct, du2, err := s.queryMetricSet(
		ctx, client, base, "anrRateMetricSet", s2, e2, nil, "",
		[]string{"userPerceivedAnrRate7dUserWeighted", "userPerceivedAnrRate", "anrRate7dUserWeighted", "anrRate", "distinctUsers"},
		[]string{"userPerceivedAnrRate7dUserWeighted", "anrRate7dUserWeighted", "userPerceivedAnrRate", "anrRate"},
		"", "",
	)
	if err != nil {
		return err
	}

	// Google Play Reporting API v1beta1 rejects quoted enum literals in `filter`
	// (400 Invalid value for dimension startType: 'COLD'). Query with dimensions=["startType"]
	// and empty filter (only 3 start types per day), then select startType == "COLD" in Go.
	s3, e3 := windowFor("slowStartRateMetricSet")
	slowStartPct, du3, err := s.queryMetricSet(
		ctx, client, base, "slowStartRateMetricSet", s3, e3,
		[]string{"startType"}, "",
		[]string{"slowStartRate7dUserWeighted", "slowStartRate", "distinctUsers"},
		[]string{"slowStartRate7dUserWeighted", "slowStartRate"},
		"startType", "COLD",
	)
	if err != nil {
		return err
	}

	s4, e4 := windowFor("stuckBackgroundWakelockRateMetricSet")
	wakelockPct, du4, err := s.queryMetricSet(
		ctx, client, base, "stuckBackgroundWakelockRateMetricSet", s4, e4, nil, "",
		[]string{"stuckBgWakelockRate7dUserWeighted", "stuckBgWakelockRate", "distinctUsers"},
		[]string{"stuckBgWakelockRate7dUserWeighted", "stuckBgWakelockRate"},
		"", "",
	)
	if err != nil {
		return err
	}

	distinctUsers := du1
	for _, d := range []int{du2, du3, du4} {
		if d > distinctUsers {
			distinctUsers = d
		}
	}

	issues, err := s.searchErrorIssues(ctx, client, base)
	if err != nil {
		return err
	}

	vitals := model.CADPlayVitals{
		CrashRatePct:         crashPct,
		ANRRatePct:           anrPct,
		SlowStartRatePct:     slowStartPct,
		StuckWakelockRatePct: wakelockPct,
		DistinctUsers7d:      distinctUsers,
		FreshUntil:           freshUntil,
		TopIssues:            issues,
	}
	if err := s.store.SaveVitals(ctx, vitals); err != nil {
		return errors.New("Snapshot Android Vitals belum tersimpan")
	}
	return nil
}

// ───────────────────────── (b.2) Android Publisher API v3: Reviews & Reply ─────────────────────────

type playTimestamp struct {
	Seconds json.RawMessage `json:"seconds"`
	Nanos   int64           `json:"nanos"`
}

func (ts *playTimestamp) toTime(fallback time.Time) time.Time {
	if ts == nil {
		return fallback
	}
	sec := parseFlexibleInt64(ts.Seconds)
	if sec <= 0 {
		return fallback
	}
	return time.Unix(sec, ts.Nanos).UTC()
}

func clipRunes(str string, max int) string {
	if max <= 0 || utf8.RuneCountInString(str) <= max {
		return str
	}
	r := []rune(str)
	return string(r[:max])
}

func (s *CADPlaySync) pullReviews(ctx context.Context, client *http.Client) error {
	base := strings.TrimRight(s.publisherBaseURL, "/")
	endpoint := fmt.Sprintf("%s/androidpublisher/v3/applications/%s/reviews?maxResults=100", base, url.PathEscape(s.packageName))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return errors.New("Permintaan daftar ulasan Google Play tidak valid")
	}
	res, err := client.Do(req)
	if err != nil {
		return errors.New("Sambungan Google Play Android Publisher (ulasan) gagal")
	}
	defer res.Body.Close()

	if res.StatusCode == http.StatusNotFound {
		return nil
	}
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("Akses ulasan Google Play ditolak (%d)", res.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(res.Body, 2*1024*1024))
	if err != nil {
		return errors.New("Daftar ulasan Google Play tidak dapat dibaca")
	}

	var resp struct {
		Reviews []struct {
			ReviewID   string `json:"reviewId"`
			AuthorName string `json:"authorName"`
			Comments   []struct {
				UserComment *struct {
					Text           string         `json:"text"`
					StarRating     int            `json:"starRating"`
					Device         string         `json:"device"`
					AppVersionCode int            `json:"appVersionCode"`
					AppVersionName string         `json:"appVersionName"`
					LastModified   *playTimestamp `json:"lastModified"`
					DeviceMetadata *struct {
						ProductName  string `json:"productName"`
						Manufacturer string `json:"manufacturer"`
					} `json:"deviceMetadata"`
				} `json:"userComment"`
				DeveloperComment *struct {
					Text         string         `json:"text"`
					LastModified *playTimestamp `json:"lastModified"`
				} `json:"developerComment"`
			} `json:"comments"`
		} `json:"reviews"`
	}
	if err := json.Unmarshal(raw, &resp); err != nil {
		return errors.New("Format daftar ulasan Google Play tidak valid")
	}

	now := s.nowFn().UTC()
	out := make([]model.CADPlayReviewRow, 0, len(resp.Reviews))
	for _, r := range resp.Reviews {
		revID := clipRunes(strings.TrimSpace(r.ReviewID), 128)
		if revID == "" {
			continue
		}
		var (
			hasUser   bool
			stars     int
			comment   string
			vNamePtr  *string
			vCodePtr  *int
			devPtr    *string
			revAt     time.Time
			replyPtr  *string
			replyTime *time.Time
		)
		for _, c := range r.Comments {
			if uc := c.UserComment; uc != nil && uc.StarRating >= 1 && uc.StarRating <= 5 {
				hasUser = true
				stars = uc.StarRating
				comment = strings.TrimSpace(uc.Text)
				revAt = uc.LastModified.toTime(now)
				if vn := clipRunes(strings.TrimSpace(uc.AppVersionName), 32); vn != "" {
					vNamePtr = &vn
				}
				if uc.AppVersionCode > 0 {
					vc := uc.AppVersionCode
					vCodePtr = &vc
				}
				dev := strings.TrimSpace(uc.Device)
				if dev == "" && uc.DeviceMetadata != nil {
					dev = strings.TrimSpace(uc.DeviceMetadata.ProductName)
				}
				if dev != "" {
					clippedDev := clipRunes(dev, 64)
					devPtr = &clippedDev
				}
			}
			if dc := c.DeveloperComment; dc != nil {
				if rt := strings.TrimSpace(dc.Text); rt != "" {
					rtCopy := rt
					replyPtr = &rtCopy
					t := dc.LastModified.toTime(now)
					replyTime = &t
				}
			}
		}
		if !hasUser {
			continue
		}
		out = append(out, model.CADPlayReviewRow{
			ReviewID:       revID,
			AuthorName:     clipRunes(strings.TrimSpace(r.AuthorName), 128),
			StarRating:     stars,
			Comment:        comment,
			AppVersionName: vNamePtr,
			AppVersionCode: vCodePtr,
			Device:         devPtr,
			ReviewedAt:     revAt,
			ReplyText:      replyPtr,
			RepliedAt:      replyTime,
		})
	}

	if err := s.store.UpsertReviews(ctx, out); err != nil {
		return errors.New("Daftar ulasan Google Play belum tersimpan")
	}
	return nil
}

func (s *CADPlaySync) ReplyReview(ctx context.Context, reviewID, replyText string) (*model.CADPlayReviewRow, error) {
	revID := strings.TrimSpace(reviewID)
	if revID == "" || len(revID) > 128 {
		return nil, ErrInvalidReviewID
	}
	cleanReply := strings.TrimSpace(replyText)
	runes := utf8.RuneCountInString(cleanReply)
	if runes < 1 || runes > 350 {
		return nil, ErrInvalidReplyLength
	}
	if !s.PublisherConfigured() {
		return nil, ErrPlayNotConfigured
	}

	existing, err := s.store.GetReview(ctx, revID)
	if err != nil {
		return nil, err
	}
	if existing == nil {
		return nil, ErrPlayReviewNotFound
	}

	client, err := s.oauthClient(ctx)
	if err != nil {
		return nil, err
	}

	bodyBytes, _ := json.Marshal(map[string]string{"replyText": cleanReply})
	base := strings.TrimRight(s.publisherBaseURL, "/")
	endpoint := fmt.Sprintf("%s/androidpublisher/v3/applications/%s/reviews/%s:reply",
		base, url.PathEscape(s.packageName), url.PathEscape(revID))

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, errors.New("Permintaan balasan ulasan tidak valid")
	}
	req.Header.Set("Content-Type", "application/json")

	res, err := client.Do(req)
	if err != nil {
		return nil, errors.New("Sambungan Google Play Android Publisher (reply) gagal")
	}
	defer res.Body.Close()

	if res.StatusCode == http.StatusNotFound {
		return nil, ErrPlayReviewNotFound
	}
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("Pengiriman balasan ulasan ke Google Play ditolak (%d)", res.StatusCode)
	}

	raw, _ := io.ReadAll(io.LimitReader(res.Body, 64*1024))
	var replyResp struct {
		Result struct {
			ReplyText  string         `json:"replyText"`
			LastEdited *playTimestamp `json:"lastEdited"`
		} `json:"result"`
	}
	repliedAt := s.nowFn().UTC()
	finalText := cleanReply
	if json.Unmarshal(raw, &replyResp) == nil {
		repliedAt = replyResp.Result.LastEdited.toTime(repliedAt)
		if rt := strings.TrimSpace(replyResp.Result.ReplyText); rt != "" {
			finalText = rt
		}
	}

	updated, err := s.store.UpdateReviewReply(ctx, revID, finalText, repliedAt)
	if err != nil {
		return nil, err
	}
	if updated == nil {
		return nil, ErrPlayReviewNotFound
	}
	return updated, nil
}

// ───────────────────────── (c) Play Billing Verification & RTDN Pub/Sub ─────────────────────────

func SHA256Hex(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func normalizePlayPurchaseState(raw string) string {
	switch strings.ToUpper(strings.TrimSpace(raw)) {
	case "PURCHASED", "0", "PURCHASE_STATE_PURCHASED":
		return "purchased"
	case "PENDING", "2", "PURCHASE_STATE_PENDING":
		return "pending"
	case "CANCELLED", "CANCELED", "1", "PURCHASE_STATE_CANCELED":
		return "canceled"
	case "VOIDED":
		return "voided"
	default:
		return "unknown"
	}
}

func normalizePlayAckState(raw string) string {
	switch strings.ToUpper(strings.TrimSpace(raw)) {
	case "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED", "ACKNOWLEDGED", "1":
		return "acknowledged"
	case "ACKNOWLEDGEMENT_STATE_PENDING", "PENDING", "0":
		return "pending"
	default:
		return "unknown"
	}
}

type playMoney struct {
	CurrencyCode string          `json:"currencyCode"`
	Currency     string          `json:"currency"`
	PriceMicros  json.RawMessage `json:"priceMicros"`
	Units        json.RawMessage `json:"units"`
	Nanos        int64           `json:"nanos"`
}

func (m *playMoney) extract() (currency string, micros int64) {
	if m == nil {
		return "", 0
	}
	cc := strings.ToUpper(strings.TrimSpace(m.CurrencyCode))
	if cc == "" {
		cc = strings.ToUpper(strings.TrimSpace(m.Currency))
	}
	if pm := parseFlexibleInt64(m.PriceMicros); pm > 0 {
		return cc, pm
	}
	units := parseFlexibleInt64(m.Units)
	nanos := m.Nanos
	if nanos < 0 {
		nanos = 0
	}
	total := units*1_000_000 + nanos/1_000
	if total < 0 {
		total = 0
	}
	return cc, total
}

// VerifyProductPurchase calls Android Publisher v3 purchases.productsv2.getproductpurchasev2.
// Raw purchase tokens are NEVER included in returned errors or log lines.
func (s *CADPlaySync) VerifyProductPurchase(ctx context.Context, sku, token string) (*VerifiedPlayPurchase, error) {
	cleanToken := strings.TrimSpace(token)
	if cleanToken == "" {
		return nil, errors.New("purchase token kosong")
	}
	client, err := s.oauthClient(ctx)
	if err != nil {
		return nil, err
	}

	base := strings.TrimRight(s.publisherBaseURL, "/")
	endpoint := fmt.Sprintf("%s/androidpublisher/v3/applications/%s/purchases/productsv2/tokens/%s",
		base, url.PathEscape(s.packageName), url.PathEscape(cleanToken))

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, errors.New("permintaan verifikasi productsv2 tidak valid")
	}
	res, err := client.Do(req)
	if err != nil {
		// CRITICAL: never wrap *url.Error directly because it contains the raw token URL.
		return nil, errors.New("sambungan verifikasi Google Play productsv2 gagal")
	}
	defer res.Body.Close()

	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("verifikasi Google Play productsv2 ditolak (%d)", res.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(res.Body, 256*1024))
	if err != nil {
		return nil, errors.New("respons Google Play productsv2 tidak dapat dibaca")
	}

	var v2 struct {
		OrderID                string `json:"orderId"`
		RegionCode             string `json:"regionCode"`
		PurchaseCompletionTime string `json:"purchaseCompletionTime"`
		AcknowledgementState   string `json:"acknowledgementState"`
		PurchaseState          string `json:"purchaseState"`
		PurchaseStateContext   *struct {
			PurchaseState string `json:"purchaseState"`
		} `json:"purchaseStateContext"`
		ProductLineItem []struct {
			ProductID string     `json:"productId"`
			Price     *playMoney `json:"price"`
		} `json:"productLineItem"`
		Currency          string          `json:"currency"`
		PriceCurrencyCode string          `json:"priceCurrencyCode"`
		PriceMicros       json.RawMessage `json:"priceMicros"`
		PriceAmountMicros json.RawMessage `json:"priceAmountMicros"`
		Price             *playMoney      `json:"price"`
		Total             *playMoney      `json:"total"`
	}
	if err := json.Unmarshal(raw, &v2); err != nil {
		return nil, errors.New("format respons Google Play productsv2 tidak valid")
	}

	prodID := strings.TrimSpace(sku)
	var linePrice *playMoney
	if len(v2.ProductLineItem) > 0 {
		if pid := strings.TrimSpace(v2.ProductLineItem[0].ProductID); pid != "" {
			prodID = pid
		}
		linePrice = v2.ProductLineItem[0].Price
	}
	if prodID == "" {
		prodID = s.productID
	}

	rawState := v2.PurchaseState
	if v2.PurchaseStateContext != nil && strings.TrimSpace(v2.PurchaseStateContext.PurchaseState) != "" {
		rawState = v2.PurchaseStateContext.PurchaseState
	}
	pState := normalizePlayPurchaseState(rawState)
	if pState == "unknown" {
		pState = "purchased"
	}
	ackState := normalizePlayAckState(v2.AcknowledgementState)

	out := &VerifiedPlayPurchase{
		ProductID:            clipRunes(prodID, 128),
		PurchaseState:        pState,
		AcknowledgementState: ackState,
	}
	if oid := clipRunes(strings.TrimSpace(v2.OrderID), 128); oid != "" {
		out.OrderID = &oid
	}
	if rc := clipRunes(strings.ToUpper(strings.TrimSpace(v2.RegionCode)), 8); rc != "" {
		out.RegionCode = &rc
	}
	if ts := strings.TrimSpace(v2.PurchaseCompletionTime); ts != "" {
		if parsedTime, tErr := time.Parse(time.RFC3339Nano, ts); tErr == nil {
			utc := parsedTime.UTC()
			out.PurchaseTime = &utc
		}
	}

	// Extract currency & price_micros from ProductPurchaseV2 payload when available.
	cc := strings.ToUpper(strings.TrimSpace(v2.Currency))
	if cc == "" {
		cc = strings.ToUpper(strings.TrimSpace(v2.PriceCurrencyCode))
	}
	micros := parseFlexibleInt64(v2.PriceMicros)
	if micros == 0 {
		micros = parseFlexibleInt64(v2.PriceAmountMicros)
	}
	for _, moneyCandidate := range []*playMoney{v2.Price, v2.Total, linePrice} {
		if cc != "" && micros > 0 {
			break
		}
		mCC, mMicros := moneyCandidate.extract()
		if cc == "" && mCC != "" {
			cc = mCC
		}
		if micros == 0 && mMicros > 0 {
			micros = mMicros
		}
	}

	// Optional best-effort enrichment via orders.get when orderId is known and priceMicros is still 0.
	if out.OrderID != nil && micros == 0 {
		if ordCC, ordMicros := s.fetchOrderTotalBestEffort(ctx, client, base, *out.OrderID); ordMicros > 0 || (cc == "" && ordCC != "") {
			if cc == "" && ordCC != "" {
				cc = ordCC
			}
			if micros == 0 && ordMicros > 0 {
				micros = ordMicros
			}
		}
	}

	if cc != "" {
		clippedCC := clipRunes(cc, 8)
		out.Currency = &clippedCC
	}
	out.PriceMicros = micros
	return out, nil
}

func (s *CADPlaySync) fetchOrderTotalBestEffort(ctx context.Context, client *http.Client, base, orderID string) (string, int64) {
	endpoint := fmt.Sprintf("%s/androidpublisher/v3/applications/%s/orders/%s",
		base, url.PathEscape(s.packageName), url.PathEscape(orderID))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return "", 0
	}
	res, err := client.Do(req)
	if err != nil {
		return "", 0
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return "", 0
	}
	raw, err := io.ReadAll(io.LimitReader(res.Body, 128*1024))
	if err != nil {
		return "", 0
	}
	var ord struct {
		Total *playMoney `json:"total"`
	}
	if json.Unmarshal(raw, &ord) != nil {
		return "", 0
	}
	return ord.Total.extract()
}

type pubSubPushEnvelope struct {
	Message struct {
		Data        string `json:"data"`
		MessageID   string `json:"messageId"`
		MessageID2  string `json:"message_id"`
		PublishTime string `json:"publishTime"`
	} `json:"message"`
}

type playDeveloperNotification struct {
	Version                    string          `json:"version"`
	PackageName                string          `json:"packageName"`
	EventTimeMillis            json.RawMessage `json:"eventTimeMillis"`
	OneTimeProductNotification *struct {
		Version          string `json:"version"`
		NotificationType int    `json:"notificationType"`
		PurchaseToken    string `json:"purchaseToken"`
		SKU              string `json:"sku"`
	} `json:"oneTimeProductNotification"`
	VoidedPurchaseNotification *struct {
		PurchaseToken string `json:"purchaseToken"`
		OrderID       string `json:"orderId"`
		ProductType   int    `json:"productType"`
		RefundType    int    `json:"refundType"`
	} `json:"voidedPurchaseNotification"`
	TestNotification *struct {
		Version string `json:"version"`
	} `json:"testNotification"`
}

func decodeBase64Any(encoded string) ([]byte, error) {
	trimmed := strings.TrimSpace(encoded)
	for _, enc := range []*base64.Encoding{base64.StdEncoding, base64.RawStdEncoding, base64.URLEncoding, base64.RawURLEncoding} {
		if b, err := enc.DecodeString(trimmed); err == nil {
			return b, nil
		}
	}
	return nil, ErrInvalidRTDNPayload
}

func (s *CADPlaySync) HandleRTDN(ctx context.Context, rawBody []byte) (*CADPlayRTDNResult, error) {
	var env pubSubPushEnvelope
	if err := json.Unmarshal(rawBody, &env); err != nil {
		return nil, ErrInvalidRTDNPayload
	}
	msgID := strings.TrimSpace(env.Message.MessageID)
	if msgID == "" {
		msgID = strings.TrimSpace(env.Message.MessageID2)
	}
	if msgID == "" || len(msgID) > 128 || strings.TrimSpace(env.Message.Data) == "" {
		return nil, ErrInvalidRTDNPayload
	}

	decoded, err := decodeBase64Any(env.Message.Data)
	if err != nil {
		return nil, ErrInvalidRTDNPayload
	}
	var notif playDeveloperNotification
	if err := json.Unmarshal(decoded, &notif); err != nil {
		return nil, ErrInvalidRTDNPayload
	}

	// Fast-path idempotency check before any external verification call.
	already, err := s.store.HasRTDNEvent(ctx, msgID)
	if err != nil {
		return nil, err
	}
	if already {
		return &CADPlayRTDNResult{Received: true, Duplicate: true}, nil
	}

	// Cross-app package guard.
	if pkg := strings.TrimSpace(notif.PackageName); pkg != "" && !strings.EqualFold(pkg, s.packageName) {
		return &CADPlayRTDNResult{Received: true, Ignored: "package_mismatch"}, nil
	}

	eventAt := s.nowFn().UTC()
	if pubTime, pErr := time.Parse(time.RFC3339Nano, strings.TrimSpace(env.Message.PublishTime)); pErr == nil {
		eventAt = pubTime.UTC()
	}
	if ms := parseFlexibleInt64(notif.EventTimeMillis); ms > 0 {
		eventAt = time.UnixMilli(ms).UTC()
	}

	switch {
	case notif.TestNotification != nil:
		dup, err := s.store.ApplyRTDNEvent(ctx, model.CADPlayRTDNEvent{
			MessageID:        msgID,
			NotificationKind: "test",
			NotificationType: 0,
		}, nil)
		if err != nil {
			return nil, err
		}
		return &CADPlayRTDNResult{Received: true, Duplicate: dup, Kind: "test"}, nil

	case notif.OneTimeProductNotification != nil:
		otp := notif.OneTimeProductNotification
		rawToken := strings.TrimSpace(otp.PurchaseToken)
		if rawToken == "" {
			return nil, ErrInvalidRTDNPayload
		}
		tokenHash := SHA256Hex(rawToken)
		sku := clipRunes(strings.TrimSpace(otp.SKU), 128)
		if sku == "" {
			sku = s.productID
		}

		pState := "purchased"
		switch otp.NotificationType {
		case 1:
			pState = "purchased"
		case 2:
			pState = "canceled"
		default:
			pState = "pending"
		}

		order := &model.CADPlayOrderUpsert{
			PurchaseTokenHash:    tokenHash,
			ProductID:            sku,
			PurchaseState:        pState,
			AcknowledgementState: "unknown",
			NotificationType:     otp.NotificationType,
			EventAt:              eventAt,
		}

		if s.PublisherConfigured() {
			verified, vErr := s.VerifyProductPurchase(ctx, sku, rawToken)
			if vErr != nil {
				slog.Warn("gagal enrich RTDN oneTimeProductNotification via Play API — tetap simpan RTDN",
					"token_hash_prefix", tokenHash[:12], "sku", sku, "error", vErr)
			} else if verified != nil {
				order.OrderID = verified.OrderID
				if verified.ProductID != "" {
					order.ProductID = verified.ProductID
				}
				if otp.NotificationType == 2 {
					order.PurchaseState = "canceled"
				} else if verified.PurchaseState != "" {
					order.PurchaseState = verified.PurchaseState
				}
				order.AcknowledgementState = verified.AcknowledgementState
				order.RegionCode = verified.RegionCode
				order.Currency = verified.Currency
				order.PriceMicros = verified.PriceMicros
				if verified.PurchaseTime != nil {
					order.EventAt = *verified.PurchaseTime
				}
			}
		}

		skuCopy := order.ProductID
		hashCopy := tokenHash
		dup, err := s.store.ApplyRTDNEvent(ctx, model.CADPlayRTDNEvent{
			MessageID:         msgID,
			NotificationKind:  "one_time_product",
			NotificationType:  otp.NotificationType,
			ProductID:         &skuCopy,
			PurchaseTokenHash: &hashCopy,
		}, order)
		if err != nil {
			return nil, err
		}
		return &CADPlayRTDNResult{
			Received:         true,
			Duplicate:        dup,
			Kind:             "one_time_product",
			NotificationType: otp.NotificationType,
		}, nil

	case notif.VoidedPurchaseNotification != nil:
		vp := notif.VoidedPurchaseNotification
		rawToken := strings.TrimSpace(vp.PurchaseToken)
		if rawToken == "" {
			return nil, ErrInvalidRTDNPayload
		}
		tokenHash := SHA256Hex(rawToken)
		var orderIDPtr *string
		if oid := clipRunes(strings.TrimSpace(vp.OrderID), 128); oid != "" {
			orderIDPtr = &oid
		}
		voidedAt := eventAt
		order := &model.CADPlayOrderUpsert{
			PurchaseTokenHash:    tokenHash,
			OrderID:              orderIDPtr,
			ProductID:            s.productID,
			PurchaseState:        "voided",
			AcknowledgementState: "unknown",
			NotificationType:     vp.RefundType,
			VoidedAt:             &voidedAt,
			EventAt:              eventAt,
		}

		if s.PublisherConfigured() {
			if verified, vErr := s.VerifyProductPurchase(ctx, s.productID, rawToken); vErr == nil && verified != nil {
				if order.OrderID == nil {
					order.OrderID = verified.OrderID
				}
				if verified.ProductID != "" {
					order.ProductID = verified.ProductID
				}
				order.AcknowledgementState = verified.AcknowledgementState
				order.RegionCode = verified.RegionCode
				order.Currency = verified.Currency
				order.PriceMicros = verified.PriceMicros
			}
		}

		prodCopy := order.ProductID
		hashCopy := tokenHash
		dup, err := s.store.ApplyRTDNEvent(ctx, model.CADPlayRTDNEvent{
			MessageID:         msgID,
			NotificationKind:  "voided_purchase",
			NotificationType:  vp.RefundType,
			ProductID:         &prodCopy,
			PurchaseTokenHash: &hashCopy,
		}, order)
		if err != nil {
			return nil, err
		}
		return &CADPlayRTDNResult{
			Received:         true,
			Duplicate:        dup,
			Kind:             "voided_purchase",
			NotificationType: vp.RefundType,
		}, nil

	default:
		dup, err := s.store.ApplyRTDNEvent(ctx, model.CADPlayRTDNEvent{
			MessageID:        msgID,
			NotificationKind: "ignored",
			NotificationType: 0,
		}, nil)
		if err != nil {
			return nil, err
		}
		return &CADPlayRTDNResult{Received: true, Duplicate: dup, Ignored: "unsupported_notification"}, nil
	}
}
