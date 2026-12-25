package repository

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"time"

	"github.com/coreasia/gateway/internal/model"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type CADPlayRepo struct {
	pool *pgxpool.Pool
}

func NewCADPlayRepo(pool *pgxpool.Pool) *CADPlayRepo {
	return &CADPlayRepo{pool: pool}
}

func pct2(num, den int64) float64 {
	if den <= 0 || num <= 0 {
		return 0
	}
	raw := float64(num) * 100.0 / float64(den)
	return math.Round(raw*100) / 100
}

func (r *CADPlayRepo) ImportInstalls(ctx context.Context, daily []model.CADPlayDailyPoint, countries []model.CADPlayCountryDayRecord, sourceObject string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin cad_play installs import tx: %w", err)
	}
	defer tx.Rollback(ctx)

	for _, d := range daily {
		_, err := tx.Exec(ctx, `
			INSERT INTO public.cad_play_daily (day, daily_installs, daily_uninstalls, active_devices, source_object, updated_at)
			VALUES ($1::date, $2, $3, $4, $5, NOW())
			ON CONFLICT (day) DO UPDATE SET
				daily_installs   = EXCLUDED.daily_installs,
				daily_uninstalls = EXCLUDED.daily_uninstalls,
				active_devices   = EXCLUDED.active_devices,
				source_object    = EXCLUDED.source_object,
				updated_at       = NOW()`,
			d.Day, d.DailyInstalls, d.DailyUninstalls, d.ActiveDevices, sourceObject,
		)
		if err != nil {
			return fmt.Errorf("upsert cad_play_daily %s: %w", d.Day, err)
		}
	}

	for _, c := range countries {
		_, err := tx.Exec(ctx, `
			INSERT INTO public.cad_play_country_daily (day, country, daily_installs, active_devices)
			VALUES ($1::date, $2, $3, $4)
			ON CONFLICT (day, country) DO UPDATE SET
				daily_installs = EXCLUDED.daily_installs,
				active_devices = EXCLUDED.active_devices`,
			c.Day, c.Country, c.DailyInstalls, c.ActiveDevices,
		)
		if err != nil {
			return fmt.Errorf("upsert cad_play_country_daily %s/%s: %w", c.Day, c.Country, err)
		}
	}

	return tx.Commit(ctx)
}

func (r *CADPlayRepo) ImportStoreSourcesMonth(ctx context.Context, month string, sources []model.CADPlayStoreSourceRecord) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin cad_play_store_sources tx: %w", err)
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `DELETE FROM public.cad_play_store_sources WHERE month = $1`, month); err != nil {
		return fmt.Errorf("clear cad_play_store_sources %s: %w", month, err)
	}

	for _, s := range sources {
		_, err := tx.Exec(ctx, `
			INSERT INTO public.cad_play_store_sources (month, traffic_source, visitors, acquisitions, updated_at)
			VALUES ($1, $2, $3, $4, NOW())
			ON CONFLICT (month, traffic_source) DO UPDATE SET
				visitors     = EXCLUDED.visitors,
				acquisitions = EXCLUDED.acquisitions,
				updated_at   = NOW()`,
			month, s.TrafficSource, s.Visitors, s.Acquisitions,
		)
		if err != nil {
			return fmt.Errorf("upsert cad_play_store_sources %s/%s: %w", month, s.TrafficSource, err)
		}
	}

	return tx.Commit(ctx)
}

func (r *CADPlayRepo) SaveVitals(ctx context.Context, v model.CADPlayVitals) error {
	issues := v.TopIssues
	if issues == nil {
		issues = []model.CADPlayIssue{}
	}
	issuesJSON, err := json.Marshal(issues)
	if err != nil {
		return fmt.Errorf("marshal top_issues_json: %w", err)
	}

	_, err = r.pool.Exec(ctx, `
		INSERT INTO public.cad_play_vitals_snapshot (
			id, crash_rate_pct, anr_rate_pct, slow_start_rate_pct, stuck_wakelock_rate_pct,
			distinct_users_7d, fresh_until, top_issues_json, updated_at
		) VALUES (
			TRUE,
			$1::numeric(8,4),
			$2::numeric(8,4),
			$3::numeric(8,4),
			$4::numeric(8,4),
			$5,
			$6,
			$7::jsonb,
			NOW()
		)
		ON CONFLICT (id) DO UPDATE SET
			crash_rate_pct          = EXCLUDED.crash_rate_pct,
			anr_rate_pct            = EXCLUDED.anr_rate_pct,
			slow_start_rate_pct     = EXCLUDED.slow_start_rate_pct,
			stuck_wakelock_rate_pct = EXCLUDED.stuck_wakelock_rate_pct,
			distinct_users_7d       = EXCLUDED.distinct_users_7d,
			fresh_until             = EXCLUDED.fresh_until,
			top_issues_json         = EXCLUDED.top_issues_json,
			updated_at              = NOW()`,
		fmt.Sprintf("%.4f", v.CrashRatePct),
		fmt.Sprintf("%.4f", v.ANRRatePct),
		fmt.Sprintf("%.4f", v.SlowStartRatePct),
		fmt.Sprintf("%.4f", v.StuckWakelockRatePct),
		v.DistinctUsers7d,
		v.FreshUntil,
		string(issuesJSON),
	)
	if err != nil {
		return fmt.Errorf("save cad_play_vitals_snapshot: %w", err)
	}
	return nil
}

func (r *CADPlayRepo) RecordPlaySync(ctx context.Context, success bool, message string) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO public.cad_play_vitals_snapshot (id, last_attempt, last_success, last_error, updated_at)
		VALUES (TRUE, NOW(), CASE WHEN $1 THEN NOW() ELSE NULL END, $2, NOW())
		ON CONFLICT (id) DO UPDATE SET
			last_attempt = NOW(),
			last_success = CASE WHEN $1 THEN NOW() ELSE public.cad_play_vitals_snapshot.last_success END,
			last_error   = $2,
			updated_at   = NOW()`,
		success, message,
	)
	if err != nil {
		return fmt.Errorf("record cad_play_sync: %w", err)
	}
	return nil
}

func (r *CADPlayRepo) UpsertReviews(ctx context.Context, reviews []model.CADPlayReviewRow) error {
	if len(reviews) == 0 {
		return nil
	}
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin cad_play_reviews tx: %w", err)
	}
	defer tx.Rollback(ctx)

	for _, rev := range reviews {
		_, err := tx.Exec(ctx, `
			INSERT INTO public.cad_play_reviews (
				review_id, author_name, star_rating, comment, app_version_name,
				app_version_code, device, reviewed_at, reply_text, replied_at, updated_at
			) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
			ON CONFLICT (review_id) DO UPDATE SET
				author_name      = EXCLUDED.author_name,
				star_rating      = EXCLUDED.star_rating,
				comment          = EXCLUDED.comment,
				app_version_name = EXCLUDED.app_version_name,
				app_version_code = EXCLUDED.app_version_code,
				device           = EXCLUDED.device,
				reviewed_at      = EXCLUDED.reviewed_at,
				reply_text       = COALESCE(EXCLUDED.reply_text, public.cad_play_reviews.reply_text),
				replied_at       = COALESCE(EXCLUDED.replied_at, public.cad_play_reviews.replied_at),
				updated_at       = NOW()`,
			rev.ReviewID, rev.AuthorName, rev.StarRating, rev.Comment, rev.AppVersionName,
			rev.AppVersionCode, rev.Device, rev.ReviewedAt, rev.ReplyText, rev.RepliedAt,
		)
		if err != nil {
			return fmt.Errorf("upsert cad_play_review %s: %w", rev.ReviewID, err)
		}
	}
	return tx.Commit(ctx)
}

func (r *CADPlayRepo) GetReview(ctx context.Context, reviewID string) (*model.CADPlayReviewRow, error) {
	var rev model.CADPlayReviewRow
	err := r.pool.QueryRow(ctx, `
		SELECT review_id, author_name, star_rating, comment, app_version_name,
		       app_version_code, device, reviewed_at, reply_text, replied_at
		FROM public.cad_play_reviews
		WHERE review_id = $1`, reviewID,
	).Scan(
		&rev.ReviewID, &rev.AuthorName, &rev.StarRating, &rev.Comment, &rev.AppVersionName,
		&rev.AppVersionCode, &rev.Device, &rev.ReviewedAt, &rev.ReplyText, &rev.RepliedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("get cad_play_review: %w", err)
	}
	return &rev, nil
}

func (r *CADPlayRepo) UpdateReviewReply(ctx context.Context, reviewID, replyText string, repliedAt time.Time) (*model.CADPlayReviewRow, error) {
	var rev model.CADPlayReviewRow
	err := r.pool.QueryRow(ctx, `
		UPDATE public.cad_play_reviews
		   SET reply_text = $2,
		       replied_at = $3,
		       updated_at = NOW()
		 WHERE review_id = $1
		 RETURNING review_id, author_name, star_rating, comment, app_version_name,
		           app_version_code, device, reviewed_at, reply_text, replied_at`,
		reviewID, replyText, repliedAt,
	).Scan(
		&rev.ReviewID, &rev.AuthorName, &rev.StarRating, &rev.Comment, &rev.AppVersionName,
		&rev.AppVersionCode, &rev.Device, &rev.ReviewedAt, &rev.ReplyText, &rev.RepliedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("update cad_play_review reply: %w", err)
	}
	return &rev, nil
}

func (r *CADPlayRepo) HasRTDNEvent(ctx context.Context, messageID string) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM public.cad_play_rtdn_events WHERE message_id = $1)`, messageID).Scan(&exists)
	if err != nil {
		return false, fmt.Errorf("check cad_play_rtdn_events: %w", err)
	}
	return exists, nil
}

func (r *CADPlayRepo) ApplyRTDNEvent(ctx context.Context, evt model.CADPlayRTDNEvent, order *model.CADPlayOrderUpsert) (bool, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return false, fmt.Errorf("begin rtdn tx: %w", err)
	}
	defer tx.Rollback(ctx)

	tag, err := tx.Exec(ctx, `
		INSERT INTO public.cad_play_rtdn_events (message_id, notification_kind, notification_type, product_id, purchase_token_hash, received_at)
		VALUES ($1, $2, $3, $4, $5, NOW())
		ON CONFLICT (message_id) DO NOTHING`,
		evt.MessageID, evt.NotificationKind, evt.NotificationType, evt.ProductID, evt.PurchaseTokenHash,
	)
	if err != nil {
		return false, fmt.Errorf("insert cad_play_rtdn_events: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return true, nil
	}

	if order != nil {
		_, err := tx.Exec(ctx, `
			INSERT INTO public.cad_play_orders (
				purchase_token_hash, order_id, product_id, purchase_state,
				acknowledgement_state, region_code, currency, price_micros,
				notification_type, voided_at, event_at, updated_at
			) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
			ON CONFLICT (purchase_token_hash) DO UPDATE SET
				order_id              = COALESCE(EXCLUDED.order_id, public.cad_play_orders.order_id),
				product_id            = CASE WHEN EXCLUDED.product_id <> '' THEN EXCLUDED.product_id ELSE public.cad_play_orders.product_id END,
				purchase_state        = CASE
				                            WHEN public.cad_play_orders.voided_at IS NOT NULL AND EXCLUDED.voided_at IS NULL
				                            THEN public.cad_play_orders.purchase_state
				                            ELSE EXCLUDED.purchase_state
				                        END,
				acknowledgement_state = CASE
				                            WHEN EXCLUDED.acknowledgement_state <> 'unknown' THEN EXCLUDED.acknowledgement_state
				                            ELSE public.cad_play_orders.acknowledgement_state
				                        END,
				region_code           = COALESCE(EXCLUDED.region_code, public.cad_play_orders.region_code),
				currency              = COALESCE(EXCLUDED.currency, public.cad_play_orders.currency),
				price_micros          = CASE WHEN EXCLUDED.price_micros > 0 THEN EXCLUDED.price_micros ELSE public.cad_play_orders.price_micros END,
				notification_type     = EXCLUDED.notification_type,
				voided_at             = COALESCE(EXCLUDED.voided_at, public.cad_play_orders.voided_at),
				event_at              = GREATEST(public.cad_play_orders.event_at, EXCLUDED.event_at),
				updated_at            = NOW()`,
			order.PurchaseTokenHash, order.OrderID, order.ProductID, order.PurchaseState,
			order.AcknowledgementState, order.RegionCode, order.Currency, order.PriceMicros,
			order.NotificationType, order.VoidedAt, order.EventAt,
		)
		if err != nil {
			return false, fmt.Errorf("upsert cad_play_orders: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return false, fmt.Errorf("commit rtdn tx: %w", err)
	}
	return false, nil
}

func (r *CADPlayRepo) Overview(ctx context.Context, packageName, productID string, syncInfo model.CADPlaySyncInfo) (*model.CADPlayOverview, error) {
	out := &model.CADPlayOverview{
		PackageName:   packageName,
		ProductID:     productID,
		Sync:          syncInfo,
		Vitals:        model.CADPlayVitals{TopIssues: []model.CADPlayIssue{}},
		DailyInstalls: []model.CADPlayDailyPoint{},
		StoreBySource: []model.CADPlayStoreSource{},
		ByCountry:     []model.CADPlayCountryRow{},
		RecentOrders:  []model.CADPlayOrderRow{},
		Reviews:       []model.CADPlayReviewRow{},
	}

	// 1. Vitals snapshot + sync metadata
	var rawIssues []byte
	err := r.pool.QueryRow(ctx, `
		SELECT crash_rate_pct::float8,
		       anr_rate_pct::float8,
		       slow_start_rate_pct::float8,
		       stuck_wakelock_rate_pct::float8,
		       distinct_users_7d,
		       fresh_until,
		       top_issues_json,
		       last_attempt,
		       last_success,
		       last_error
		FROM public.cad_play_vitals_snapshot
		WHERE id = TRUE`,
	).Scan(
		&out.Vitals.CrashRatePct,
		&out.Vitals.ANRRatePct,
		&out.Vitals.SlowStartRatePct,
		&out.Vitals.StuckWakelockRatePct,
		&out.Vitals.DistinctUsers7d,
		&out.Vitals.FreshUntil,
		&rawIssues,
		&out.Sync.LastAttempt,
		&out.Sync.LastSuccess,
		&out.Sync.Error,
	)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, fmt.Errorf("query cad_play_vitals_snapshot: %w", err)
	}
	if len(rawIssues) > 0 {
		var issues []model.CADPlayIssue
		if json.Unmarshal(rawIssues, &issues) == nil && issues != nil {
			out.Vitals.TopIssues = issues
		}
	}

	// 2. Daily installs KPIs (active_devices is a latest-day level metric; installs/uninstalls are 30d sums)
	err = r.pool.QueryRow(ctx, `
		SELECT COALESCE((SELECT active_devices FROM public.cad_play_daily ORDER BY day DESC LIMIT 1), 0),
		       COALESCE((SELECT SUM(daily_installs) FROM public.cad_play_daily WHERE day >= (NOW() AT TIME ZONE 'UTC')::date - 29), 0),
		       COALESCE((SELECT SUM(daily_uninstalls) FROM public.cad_play_daily WHERE day >= (NOW() AT TIME ZONE 'UTC')::date - 29), 0)`,
	).Scan(&out.KPIs.ActiveDevices, &out.KPIs.Installs30d, &out.KPIs.Uninstalls30d)
	if err != nil {
		return nil, fmt.Errorf("query cad_play_daily kpis: %w", err)
	}

	// 3. Daily installs timeline (latest 30 days, chronological oldest -> newest)
	rows, err := r.pool.Query(ctx, `
		SELECT to_char(day, 'YYYY-MM-DD'), daily_installs, daily_uninstalls, active_devices
		FROM (
			SELECT day, daily_installs, daily_uninstalls, active_devices
			FROM public.cad_play_daily
			ORDER BY day DESC
			LIMIT 30
		) sub
		ORDER BY day ASC`)
	if err != nil {
		return nil, fmt.Errorf("query cad_play_daily series: %w", err)
	}
	for rows.Next() {
		var pt model.CADPlayDailyPoint
		if err := rows.Scan(&pt.Day, &pt.DailyInstalls, &pt.DailyUninstalls, &pt.ActiveDevices); err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan cad_play_daily: %w", err)
		}
		out.DailyInstalls = append(out.DailyInstalls, pt)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()

	// 4. Store traffic sources (latest available month) + store conversion KPIs
	rows, err = r.pool.Query(ctx, `
		SELECT traffic_source, visitors, acquisitions
		FROM public.cad_play_store_sources
		WHERE month = (SELECT MAX(month) FROM public.cad_play_store_sources)
		ORDER BY acquisitions DESC, visitors DESC, traffic_source ASC`)
	if err != nil {
		return nil, fmt.Errorf("query cad_play_store_sources: %w", err)
	}
	var totalVisitors, totalAcquisitions int64
	for rows.Next() {
		var src model.CADPlayStoreSource
		if err := rows.Scan(&src.Source, &src.Visitors, &src.Acquisitions); err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan cad_play_store_sources: %w", err)
		}
		src.CVRPct = pct2(int64(src.Acquisitions), int64(src.Visitors))
		totalVisitors += int64(src.Visitors)
		totalAcquisitions += int64(src.Acquisitions)
		out.StoreBySource = append(out.StoreBySource, src)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()
	out.KPIs.StoreVisitors30d = totalVisitors
	out.KPIs.StoreAcquisitions30d = totalAcquisitions
	out.KPIs.StoreCVRPct = pct2(totalAcquisitions, totalVisitors)

	// 5. Orders KPIs + recent orders
	err = r.pool.QueryRow(ctx, `
		SELECT COUNT(*) FILTER (WHERE purchase_state = 'purchased' AND voided_at IS NULL),
		       COUNT(*) FILTER (WHERE purchase_state = 'purchased' AND voided_at IS NULL AND event_at >= NOW() - INTERVAL '30 days'),
		       COUNT(*) FILTER (WHERE (purchase_state = 'voided' OR voided_at IS NOT NULL) AND COALESCE(voided_at, event_at) >= NOW() - INTERVAL '30 days')
		FROM public.cad_play_orders`,
	).Scan(&out.KPIs.PurchasesTotal, &out.KPIs.Purchases30d, &out.KPIs.Refunds30d)
	if err != nil {
		return nil, fmt.Errorf("query cad_play_orders kpis: %w", err)
	}

	rows, err = r.pool.Query(ctx, `
		SELECT id::text, order_id, product_id, purchase_state, region_code, currency,
		       price_micros, acknowledgement_state, notification_type, event_at
		FROM public.cad_play_orders
		ORDER BY event_at DESC, updated_at DESC
		LIMIT 50`)
	if err != nil {
		return nil, fmt.Errorf("query cad_play_orders recent: %w", err)
	}
	for rows.Next() {
		var ord model.CADPlayOrderRow
		if err := rows.Scan(
			&ord.ID, &ord.OrderID, &ord.ProductID, &ord.PurchaseState, &ord.RegionCode, &ord.Currency,
			&ord.PriceMicros, &ord.AcknowledgementState, &ord.NotificationType, &ord.EventAt,
		); err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan cad_play_orders: %w", err)
		}
		out.RecentOrders = append(out.RecentOrders, ord)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()

	// 6. Top countries breakdown (installs + verified non-voided purchases)
	rows, err = r.pool.Query(ctx, `
		WITH inst AS (
			SELECT UPPER(BTRIM(country)) AS cc, COALESCE(SUM(daily_installs), 0)::bigint AS installs
			FROM public.cad_play_country_daily
			WHERE BTRIM(country) <> ''
			GROUP BY UPPER(BTRIM(country))
		),
		purch AS (
			SELECT UPPER(BTRIM(region_code)) AS cc, COUNT(*)::bigint AS purchases
			FROM public.cad_play_orders
			WHERE purchase_state = 'purchased'
			  AND voided_at IS NULL
			  AND region_code IS NOT NULL
			  AND BTRIM(region_code) <> ''
			GROUP BY UPPER(BTRIM(region_code))
		)
		SELECT COALESCE(inst.cc, purch.cc) AS country,
		       COALESCE(inst.installs, 0) AS installs,
		       COALESCE(purch.purchases, 0) AS purchases
		FROM inst
		FULL OUTER JOIN purch ON inst.cc = purch.cc
		ORDER BY purchases DESC, installs DESC, country ASC
		LIMIT 20`)
	if err != nil {
		return nil, fmt.Errorf("query cad_play by_country: %w", err)
	}
	for rows.Next() {
		var cr model.CADPlayCountryRow
		if err := rows.Scan(&cr.Country, &cr.Installs, &cr.Purchases); err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan cad_play by_country: %w", err)
		}
		out.ByCountry = append(out.ByCountry, cr)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()

	// 7. Reviews KPIs + latest reviews
	err = r.pool.QueryRow(ctx, `
		SELECT COALESCE(ROUND(AVG(star_rating)::numeric, 2)::float8, 0),
		       COUNT(*)
		FROM public.cad_play_reviews`,
	).Scan(&out.KPIs.AvgRating, &out.KPIs.ReviewsCount)
	if err != nil {
		return nil, fmt.Errorf("query cad_play_reviews kpis: %w", err)
	}

	rows, err = r.pool.Query(ctx, `
		SELECT review_id, author_name, star_rating, comment, app_version_name,
		       app_version_code, device, reviewed_at, reply_text, replied_at
		FROM public.cad_play_reviews
		ORDER BY reviewed_at DESC
		LIMIT 50`)
	if err != nil {
		return nil, fmt.Errorf("query cad_play_reviews list: %w", err)
	}
	for rows.Next() {
		var rev model.CADPlayReviewRow
		if err := rows.Scan(
			&rev.ReviewID, &rev.AuthorName, &rev.StarRating, &rev.Comment, &rev.AppVersionName,
			&rev.AppVersionCode, &rev.Device, &rev.ReviewedAt, &rev.ReplyText, &rev.RepliedAt,
		); err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan cad_play_reviews: %w", err)
		}
		out.Reviews = append(out.Reviews, rev)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()

	out.NormalizeSlices()
	return out, nil
}
