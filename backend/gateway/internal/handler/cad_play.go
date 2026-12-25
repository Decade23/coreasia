package handler

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/url"
	"strings"

	"github.com/coreasia/gateway/internal/middleware"
	"github.com/coreasia/gateway/internal/model"
	"github.com/coreasia/gateway/internal/service"
	"github.com/coreasia/gateway/pkg/apperr"
	"github.com/gofiber/fiber/v3"
)

type cadPlayService interface {
	Overview(ctx context.Context) (*model.CADPlayOverview, error)
	Sync(ctx context.Context) error
	ReplyReview(ctx context.Context, reviewID, replyText string) (*model.CADPlayReviewRow, error)
	VerifyRTDNToken(candidate string) (configured bool, valid bool)
	HandleRTDN(ctx context.Context, rawBody []byte) (*service.CADPlayRTDNResult, error)
}

type CADPlayHandler struct {
	play     cadPlayService
	auditLog auditLogger
}

func NewCADPlayHandler(play cadPlayService, audit auditLogger) *CADPlayHandler {
	return &CADPlayHandler{
		play:     play,
		auditLog: audit,
	}
}

// Overview handles GET /api/admin/cad/play/overview.
func (h *CADPlayHandler) Overview(c fiber.Ctx) error {
	ov, err := h.play.Overview(c.Context())
	if err != nil {
		slog.Error("gagal muat cad play overview", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	return ok(c, ov)
}

// Sync handles POST /api/admin/cad/play/sync.
func (h *CADPlayHandler) Sync(c fiber.Ctx) error {
	if err := h.play.Sync(c.Context()); err != nil {
		if errors.Is(err, service.ErrPlaySyncRunning) {
			return errResponse(c, apperr.NewConflict(err.Error()))
		}
		return errResponse(c, apperr.NewServiceUnavailable(err.Error()))
	}

	claims := middleware.GetClaims(c)
	if h.auditLog != nil && claims != nil {
		desc := "Sinkronisasi data Google Play CoreAsia Download Manager Android"
		h.auditLog.LogAction(c.Context(), &claims.UserID, &claims.FullName, "play_sync", "cad_play", nil, &desc, middleware.ClientIP(c))
	}

	ov, err := h.play.Overview(c.Context())
	if err != nil {
		slog.Error("gagal muat cad play overview pasca sync", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	return ok(c, fiber.Map{
		"synced":   true,
		"overview": ov,
	})
}

// ReplyReview handles POST /api/admin/cad/play/reviews/:reviewId/reply.
func (h *CADPlayHandler) ReplyReview(c fiber.Ctx) error {
	rawID := c.Params("reviewId")
	if unescaped, err := url.PathUnescape(rawID); err == nil {
		rawID = unescaped
	}
	reviewID := strings.TrimSpace(rawID)
	if reviewID == "" || len(reviewID) > 128 {
		return errResponse(c, apperr.NewBadRequest("ID ulasan tidak valid"))
	}

	var req model.CADPlayReplyRequest
	if err := c.Bind().JSON(&req); err != nil {
		return errResponse(c, apperr.NewBadRequest("Format request tidak valid"))
	}

	review, err := h.play.ReplyReview(c.Context(), reviewID, req.ReplyText)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidReplyLength), errors.Is(err, service.ErrInvalidReviewID):
			return errResponse(c, apperr.NewBadRequest(err.Error()))
		case errors.Is(err, service.ErrPlayReviewNotFound):
			return errResponse(c, apperr.NewNotFound(err.Error()))
		case errors.Is(err, service.ErrPlayNotConfigured):
			return errResponse(c, apperr.NewServiceUnavailable(err.Error()))
		default:
			slog.Error("gagal balas ulasan google play", "review_id", reviewID, "error", err)
			return errResponse(c, apperr.NewServiceUnavailable(err.Error()))
		}
	}

	claims := middleware.GetClaims(c)
	if h.auditLog != nil && claims != nil {
		desc := fmt.Sprintf("Balas ulasan Google Play CAD (%s)", reviewID)
		h.auditLog.LogAction(c.Context(), &claims.UserID, &claims.FullName, "reply_review", "cad_play_reviews", &reviewID, &desc, middleware.ClientIP(c))
	}

	return ok(c, review)
}

// extractRTDNToken reads ?token= query parameter or Authorization: Bearer <token>.
func extractRTDNToken(c fiber.Ctx) string {
	if q := strings.TrimSpace(c.Query("token")); q != "" {
		return q
	}
	authHeader := strings.TrimSpace(c.Get("Authorization"))
	if len(authHeader) >= 7 && strings.EqualFold(authHeader[:7], "Bearer ") {
		return strings.TrimSpace(authHeader[7:])
	}
	return ""
}

// RTDNWebhook handles POST /api/cad/play/rtdn (Google Cloud Pub/Sub push webhook).
func (h *CADPlayHandler) RTDNWebhook(c fiber.Ctx) error {
	configured, valid := h.play.VerifyRTDNToken(extractRTDNToken(c))
	if !configured {
		return errResponse(c, apperr.NewServiceUnavailable("Webhook RTDN Google Play belum dikonfigurasi"))
	}
	if !valid {
		slog.Warn("cad play rtdn token tidak valid", "ip", middleware.ClientIP(c))
		return errResponse(c, apperr.NewUnauthorized("Token RTDN tidak valid"))
	}

	if len(c.Body()) == 0 || len(c.Body()) > 256*1024 {
		return errResponse(c, apperr.NewBadRequest("Payload RTDN Pub/Sub tidak valid"))
	}

	res, err := h.play.HandleRTDN(c.Context(), c.Body())
	if err != nil {
		if errors.Is(err, service.ErrInvalidRTDNPayload) {
			return errResponse(c, apperr.NewBadRequest(err.Error()))
		}
		slog.Error("gagal proses cad play rtdn", "error", err)
		return errResponse(c, apperr.NewInternal(err))
	}
	return ok(c, res)
}
