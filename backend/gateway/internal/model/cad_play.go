package model

import "time"

// ───────────────────────── CAD Google Play Console DTOs ─────────────────────────

// CADPlayOverview is the locked response contract for GET /api/admin/cad/play/overview.
// Every slice MUST be initialized to non-nil []T{} so JSON never emits null arrays.
type CADPlayOverview struct {
	PackageName   string               `json:"package_name"`
	ProductID     string               `json:"product_id"`
	Sync          CADPlaySyncInfo      `json:"sync"`
	KPIs          CADPlayKPIs          `json:"kpis"`
	Vitals        CADPlayVitals        `json:"vitals"`
	DailyInstalls []CADPlayDailyPoint  `json:"daily_installs"`
	StoreBySource []CADPlayStoreSource `json:"store_by_source"`
	ByCountry     []CADPlayCountryRow  `json:"by_country"`
	RecentOrders  []CADPlayOrderRow    `json:"recent_orders"`
	Reviews       []CADPlayReviewRow   `json:"reviews"`
}

// NormalizeSlices guarantees all array fields serialize as [] rather than null.
func (o *CADPlayOverview) NormalizeSlices() {
	if o == nil {
		return
	}
	if o.Vitals.TopIssues == nil {
		o.Vitals.TopIssues = []CADPlayIssue{}
	}
	if o.DailyInstalls == nil {
		o.DailyInstalls = []CADPlayDailyPoint{}
	}
	if o.StoreBySource == nil {
		o.StoreBySource = []CADPlayStoreSource{}
	}
	if o.ByCountry == nil {
		o.ByCountry = []CADPlayCountryRow{}
	}
	if o.RecentOrders == nil {
		o.RecentOrders = []CADPlayOrderRow{}
	}
	if o.Reviews == nil {
		o.Reviews = []CADPlayReviewRow{}
	}
}

type CADPlaySyncInfo struct {
	GCSConfigured        bool       `json:"gcs_configured"`
	PublisherConfigured  bool       `json:"publisher_configured"`
	RTDNSecretConfigured bool       `json:"rtdn_secret_configured"`
	LastAttempt          *time.Time `json:"last_attempt"`
	LastSuccess          *time.Time `json:"last_success"`
	Error                string     `json:"error"`
}

type CADPlayKPIs struct {
	ActiveDevices        int64   `json:"active_devices"`
	Installs30d          int64   `json:"installs_30d"`
	Uninstalls30d        int64   `json:"uninstalls_30d"`
	StoreVisitors30d     int64   `json:"store_visitors_30d"`
	StoreAcquisitions30d int64   `json:"store_acquisitions_30d"`
	StoreCVRPct          float64 `json:"store_cvr_pct"`
	PurchasesTotal       int64   `json:"purchases_total"`
	Purchases30d         int64   `json:"purchases_30d"`
	Refunds30d           int64   `json:"refunds_30d"`
	AvgRating            float64 `json:"avg_rating"`
	ReviewsCount         int64   `json:"reviews_count"`
}

type CADPlayVitals struct {
	CrashRatePct         float64        `json:"crash_rate_pct"`
	ANRRatePct           float64        `json:"anr_rate_pct"`
	SlowStartRatePct     float64        `json:"slow_start_rate_pct"`
	StuckWakelockRatePct float64        `json:"stuck_wakelock_rate_pct"`
	DistinctUsers7d      int            `json:"distinct_users_7d"`
	FreshUntil           *time.Time     `json:"fresh_until"`
	TopIssues            []CADPlayIssue `json:"top_issues"`
}

type CADPlayIssue struct {
	IssueID       string `json:"issue_id"`
	Type          string `json:"type"`
	Title         string `json:"title"`
	Subtitle      string `json:"subtitle"`
	VersionCode   int64  `json:"version_code"`
	ErrorCount    int64  `json:"error_count"`
	AffectedUsers int64  `json:"affected_users"`
}

type CADPlayDailyPoint struct {
	Day             string `json:"day"`
	DailyInstalls   int    `json:"daily_installs"`
	DailyUninstalls int    `json:"daily_uninstalls"`
	ActiveDevices   int    `json:"active_devices"`
}

type CADPlayStoreSource struct {
	Source       string  `json:"source"`
	Visitors     int     `json:"visitors"`
	Acquisitions int     `json:"acquisitions"`
	CVRPct       float64 `json:"cvr_pct"`
}

type CADPlayCountryRow struct {
	Country   string `json:"country"`
	Installs  int64  `json:"installs"`
	Purchases int64  `json:"purchases"`
}

type CADPlayOrderRow struct {
	ID                   string    `json:"id"`
	OrderID              *string   `json:"order_id"`
	ProductID            string    `json:"product_id"`
	PurchaseState        string    `json:"purchase_state"`
	RegionCode           *string   `json:"region_code"`
	Currency             *string   `json:"currency"`
	PriceMicros          int64     `json:"price_micros"`
	AcknowledgementState string    `json:"acknowledgement_state"`
	NotificationType     int       `json:"notification_type"`
	EventAt              time.Time `json:"event_at"`
}

type CADPlayReviewRow struct {
	ReviewID       string     `json:"review_id"`
	AuthorName     string     `json:"author_name"`
	StarRating     int        `json:"star_rating"`
	Comment        string     `json:"comment"`
	AppVersionName *string    `json:"app_version_name"`
	AppVersionCode *int       `json:"app_version_code"`
	Device         *string    `json:"device"`
	ReviewedAt     time.Time  `json:"reviewed_at"`
	ReplyText      *string    `json:"reply_text"`
	RepliedAt      *time.Time `json:"replied_at"`
}

type CADPlayReplyRequest struct {
	ReplyText string `json:"reply_text"`
}

// ───────────────────────── Internal Persistence Records ─────────────────────────

type CADPlayCountryDayRecord struct {
	Day           string
	Country       string
	DailyInstalls int
	ActiveDevices int
}

type CADPlayStoreSourceRecord struct {
	Month         string
	TrafficSource string
	Visitors      int
	Acquisitions  int
}

type CADPlayRTDNEvent struct {
	MessageID         string
	NotificationKind  string
	NotificationType  int
	ProductID         *string
	PurchaseTokenHash *string
}

type CADPlayOrderUpsert struct {
	PurchaseTokenHash    string
	OrderID              *string
	ProductID            string
	PurchaseState        string
	AcknowledgementState string
	RegionCode           *string
	Currency             *string
	PriceMicros          int64
	NotificationType     int
	VoidedAt             *time.Time
	EventAt              time.Time
}
