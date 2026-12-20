package service

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/coreasia/gateway/internal/config"
	"github.com/coreasia/gateway/internal/model"
)

// EmailService sends transactional email via the Resend REST API.
// If APIKey is empty it becomes a no-op (logs a warning), so dev/test never break.
type EmailService struct {
	cfg    config.EmailConfig
	client *http.Client
}

func NewEmailService(cfg config.EmailConfig) *EmailService {
	return &EmailService{
		cfg: cfg,
		client: &http.Client{
			Timeout: 20 * time.Second,
		},
	}
}

// IsConfigured reports whether an API key is set.
func (s *EmailService) IsConfigured() bool {
	return strings.TrimSpace(s.cfg.APIKey) != ""
}

type resendEmailRequest struct {
	From    string   `json:"from"`
	To      []string `json:"to"`
	ReplyTo string   `json:"reply_to,omitempty"`
	Subject string   `json:"subject"`
	HTML    string   `json:"html"`
	Text    string   `json:"text"`
}

// LicenseDelivery describes a transactional license delivery email.
// Installer URLs select the product layout automatically:
// - Android-only (`cad_android`): renders Android (.apk) CTA + 1 Android device note (no Mac/Windows).
// - Desktop dual-platform (`cad`): renders macOS (.dmg) + Windows (.exe) CTAs + 1 Mac + 1 Windows note.
// - Triple-platform (manual 3-device override): renders macOS + Windows + Android CTAs.
// - macOS-only (`mounter`): renders single macOS download button.
type LicenseDelivery struct {
	ProductName        string
	LicenseKey         string
	MacDownloadURL     string
	WinDownloadURL     string
	AndroidDownloadURL string
	SupportEmail       string
	RecoverURL         string
	FAQURL             string
	IdempotencyKey     string
}

// SendLicenseDelivery emails the buyer their license key + OS installer links +
// activation steps, setting Reply-To to the support address so replies reach
// support instead of noreply@.
func (s *EmailService) SendLicenseDelivery(ctx context.Context, toEmail string, d LicenseDelivery) error {
	if !s.IsConfigured() {
		slog.Warn("email service tidak dikonfigurasi (RESEND_API_KEY kosong), lewati kirim license key", "to", toEmail)
		return nil
	}
	d = normalizeLicenseDelivery(d, s.cfg.LeadNotificationEmail)
	subject := fmt.Sprintf("Lisensi %s Anda / Your License Key", d.ProductName)

	reqBody := resendEmailRequest{
		From:    s.cfg.From,
		To:      []string{toEmail},
		ReplyTo: d.SupportEmail,
		Subject: subject,
		HTML:    licenseDeliveryHTML(d),
		Text:    licenseDeliveryText(d),
	}
	if strings.TrimSpace(d.IdempotencyKey) != "" {
		return s.send(ctx, reqBody, "cad-license/"+strings.TrimSpace(d.IdempotencyKey))
	}
	return s.send(ctx, reqBody)
}

func normalizeLicenseDelivery(d LicenseDelivery, fallbackSupport string) LicenseDelivery {
	if strings.TrimSpace(d.ProductName) == "" {
		d.ProductName = "CoreAsia Download Manager"
	}
	if strings.TrimSpace(d.SupportEmail) == "" {
		if strings.TrimSpace(fallbackSupport) != "" {
			d.SupportEmail = strings.TrimSpace(fallbackSupport)
		} else {
			d.SupportEmail = "hello@coreasia.id"
		}
	}
	return d
}

type resendErrorResponse struct {
	Name    string `json:"name"`
	Message string `json:"message"`
}

// SendLicenseKey emails the buyer their license key + download link + activation
// steps. Retained as a backward-compatible wrapper around SendLicenseDelivery.
func (s *EmailService) SendLicenseKey(ctx context.Context, toEmail, licenseKey, downloadURL, productName string) error {
	return s.SendLicenseDelivery(ctx, toEmail, LicenseDelivery{
		ProductName:    productName,
		LicenseKey:     licenseKey,
		MacDownloadURL: downloadURL,
	})
}

// SendContactLeadNotification alerts the configured sales inbox after a lead
// has already been persisted. An empty API key/recipient is a safe no-op.
func (s *EmailService) SendContactLeadNotification(ctx context.Context, lead *model.ContactLead) error {
	if !s.IsConfigured() {
		slog.Warn("email service tidak dikonfigurasi (RESEND_API_KEY kosong), lewati notifikasi lead", "lead_id", lead.ID)
		return nil
	}

	recipient := strings.TrimSpace(s.cfg.LeadNotificationEmail)
	if recipient == "" {
		slog.Warn("LEAD_NOTIFICATION_EMAIL kosong, lewati notifikasi lead", "lead_id", lead.ID)
		return nil
	}

	subject := strings.ReplaceAll(strings.ReplaceAll(model.SubjectLabel(lead.Subject), "\r", " "), "\n", " ")
	reqBody := resendEmailRequest{
		From:    s.cfg.From,
		To:      []string{recipient},
		Subject: "[Lead Baru CoreAsia] " + subject,
		HTML:    contactLeadHTML(lead),
		Text:    contactLeadText(lead) + "\nReferensi: " + lead.Reference + "\nCara dihubungi: " + lead.PreferredContact + "\nMulai: " + model.TimelineLabels[lead.Timeline] + "\nPerusahaan: " + lead.Organization + "\nPaket: " + lead.SelectedPlan,
	}
	return s.send(ctx, reqBody, "contact-lead/"+lead.ID.String())
}

func (s *EmailService) send(ctx context.Context, reqBody resendEmailRequest, key ...string) error {

	payload, err := json.Marshal(reqBody)
	if err != nil {
		return fmt.Errorf("marshal resend request: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api.resend.com/emails", bytes.NewReader(payload))
	if err != nil {
		return fmt.Errorf("create resend request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+strings.TrimSpace(s.cfg.APIKey))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	if len(key) > 0 {
		req.Header.Set("Idempotency-Key", key[0])
	}

	resp, err := s.client.Do(req)
	if err != nil {
		return fmt.Errorf("resend request failed: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		var apiErr resendErrorResponse
		if json.Unmarshal(body, &apiErr) == nil && apiErr.Message != "" {
			return fmt.Errorf("resend error (%s): %s", apiErr.Name, apiErr.Message)
		}
		return fmt.Errorf("resend error (%d): %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	return nil
}

func contactLeadHTML(lead *model.ContactLead) string {
	value := func(input *string) string {
		if input == nil || strings.TrimSpace(*input) == "" {
			return "-"
		}
		return html.EscapeString(*input)
	}
	createdAt := lead.CreatedAt.Format(time.RFC3339)
	if lead.CreatedAt.IsZero() {
		createdAt = "-"
	}

	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:24px;background:#f4f5f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2329;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px;">
    <h1 style="font-size:20px;margin:0 0 20px;">Lead baru dari coreasia.id</h1>
    <table style="width:100%%;border-collapse:collapse;font-size:14px;line-height:1.6;">
      <tr><td style="padding:5px 12px 5px 0;color:#6b7280;">Referensi</td><td>%s</td></tr>
      <tr><td style="padding:5px 12px 5px 0;color:#6b7280;">Nama</td><td>%s</td></tr>
      <tr><td style="padding:5px 12px 5px 0;color:#6b7280;">Email</td><td>%s</td></tr>
      <tr><td style="padding:5px 12px 5px 0;color:#6b7280;">WhatsApp</td><td>%s</td></tr>
      <tr><td style="padding:5px 12px 5px 0;color:#6b7280;">Subjek</td><td>%s</td></tr>
      <tr><td style="padding:5px 12px 5px 0;color:#6b7280;">Anggaran</td><td><strong>%s</strong></td></tr>
      <tr><td style="padding:5px 12px 5px 0;color:#6b7280;">Diterima</td><td>%s</td></tr>
    </table>
    <h2 style="font-size:15px;margin:24px 0 8px;">Kebutuhan</h2>
    <div style="white-space:pre-wrap;background:#f8fafc;border-radius:8px;padding:16px;font-size:14px;line-height:1.6;">%s</div>
    <h2 style="font-size:15px;margin:24px 0 8px;">Attribution</h2>
    <table style="width:100%%;border-collapse:collapse;font-size:13px;line-height:1.6;">
      <tr><td style="padding:4px 12px 4px 0;color:#6b7280;">Source / Medium</td><td>%s / %s</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#6b7280;">Campaign</td><td>%s</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#6b7280;">Term</td><td>%s</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#6b7280;">Content</td><td>%s</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#6b7280;">GCLID</td><td style="word-break:break-all;">%s</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#6b7280;">FBCLID</td><td style="word-break:break-all;">%s</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#6b7280;">Landing page</td><td style="word-break:break-all;">%s</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#6b7280;">Referrer</td><td style="word-break:break-all;">%s</td></tr>
    </table>
  </div>
</body>
</html>`,
		html.EscapeString(lead.Reference+" / "+lead.ID.String()),
		html.EscapeString(lead.Name),
		html.EscapeString(lead.Email),
		value(lead.Phone),
		html.EscapeString(model.SubjectLabel(lead.Subject)),
		html.EscapeString(budgetLabel(lead.BudgetRange)),
		html.EscapeString(createdAt),
		html.EscapeString(lead.Message+"\n\nCara dihubungi: "+lead.PreferredContact+"\nMulai: "+model.TimelineLabels[lead.Timeline]+"\nPerusahaan: "+lead.Organization+"\nPaket: "+lead.SelectedPlan),
		value(lead.UTMSource),
		value(lead.UTMMedium),
		value(lead.UTMCampaign),
		value(lead.UTMTerm),
		value(lead.UTMContent),
		value(lead.GCLID),
		value(lead.FBCLID),
		value(lead.LandingPage),
		value(lead.Referrer),
	)
}

// budgetLabel mengubah kunci rentang anggaran menjadi teks yang dibaca tim
// sales. Kunci tak dikenal dikembalikan apa adanya agar data tetap terlihat
// bila daftar pilihan di formulir bertambah lebih dulu daripada gateway.
func budgetLabel(input *string) string {
	if input == nil || strings.TrimSpace(*input) == "" {
		return "Tidak diisi"
	}
	key := strings.TrimSpace(*input)
	if label, ok := model.BudgetRangeLabels[key]; ok {
		return label
	}
	return key
}

func contactLeadText(lead *model.ContactLead) string {
	value := func(input *string) string {
		if input == nil || strings.TrimSpace(*input) == "" {
			return "-"
		}
		return *input
	}
	createdAt := lead.CreatedAt.Format(time.RFC3339)
	if lead.CreatedAt.IsZero() {
		createdAt = "-"
	}

	return fmt.Sprintf(`Lead baru dari coreasia.id

Lead ID: %s
Nama: %s
Email: %s
WhatsApp: %s
Subjek: %s
Anggaran: %s
Diterima: %s

Kebutuhan:
%s

Attribution:
Source / Medium: %s / %s
Campaign: %s
Term: %s
Content: %s
GCLID: %s
FBCLID: %s
Landing page: %s
Referrer: %s`,
		lead.ID,
		lead.Name,
		lead.Email,
		value(lead.Phone),
		model.SubjectLabel(lead.Subject),
		budgetLabel(lead.BudgetRange),
		createdAt,
		lead.Message,
		value(lead.UTMSource),
		value(lead.UTMMedium),
		value(lead.UTMCampaign),
		value(lead.UTMTerm),
		value(lead.UTMContent),
		value(lead.GCLID),
		value(lead.FBCLID),
		value(lead.LandingPage),
		value(lead.Referrer),
	)
}

func licenseKeyHTML(licenseKey, downloadURL, productName string) string {
	return licenseDeliveryHTML(normalizeLicenseDelivery(LicenseDelivery{
		ProductName:    productName,
		LicenseKey:     licenseKey,
		MacDownloadURL: downloadURL,
	}, ""))
}

func licenseKeyText(licenseKey, downloadURL, productName string) string {
	return licenseDeliveryText(normalizeLicenseDelivery(LicenseDelivery{
		ProductName:    productName,
		LicenseKey:     licenseKey,
		MacDownloadURL: downloadURL,
	}, ""))
}

func licenseDeliveryHTML(d LicenseDelivery) string {
	d = normalizeLicenseDelivery(d, "")
	escKey := html.EscapeString(d.LicenseKey)
	escProd := html.EscapeString(d.ProductName)
	escMac := html.EscapeString(d.MacDownloadURL)
	escWin := html.EscapeString(d.WinDownloadURL)
	escAndroid := html.EscapeString(d.AndroidDownloadURL)
	escSupport := html.EscapeString(d.SupportEmail)

	var downloadBlock string
	var scopeNote string
	var launchTip string
	if d.AndroidDownloadURL != "" && d.MacDownloadURL == "" && d.WinDownloadURL == "" {
		downloadBlock = fmt.Sprintf(`    <p style="margin:0 0 12px;">
      <a href="%s" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:8px;margin:0 0 8px 0;">Unduh Android (.apk)</a>
    </p>`, escAndroid)
		scopeNote = `<p style="font-size:13px;color:#374151;background:#f8fafc;border-radius:8px;padding:12px 14px;line-height:1.6;margin:0 0 20px;"><strong>1 Lisensi = 1 Perangkat Android.</strong> Saat aktivasi, masukkan <strong>email yang sama</strong> dengan email pembelian ini.<br /><em>1 license covers 1 Android device. Enter the same email address used at checkout when activating.</em></p>`
		launchTip = `<p style="font-size:12px;color:#6b7280;line-height:1.6;margin:0 0 20px;"><strong>Catatan pasang APK / First install:</strong> Izinkan <em>Install unknown apps</em> (Instal aplikasi tidak dikenal) saat memasang file APK di Android pertama kali.</p>`
	} else if d.WinDownloadURL != "" && d.AndroidDownloadURL != "" {
		downloadBlock = fmt.Sprintf(`    <p style="margin:0 0 12px;">
      <a href="%s" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 18px;border-radius:8px;margin:0 8px 8px 0;">Unduh macOS (.dmg)</a>
      <a href="%s" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 18px;border-radius:8px;margin:0 8px 8px 0;">Unduh Windows (.exe)</a>
      <a href="%s" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 18px;border-radius:8px;margin:0 0 8px 0;">Unduh Android (.apk)</a>
    </p>`, escMac, escWin, escAndroid)
		scopeNote = `<p style="font-size:13px;color:#374151;background:#f8fafc;border-radius:8px;padding:12px 14px;line-height:1.6;margin:0 0 20px;"><strong>1 Lisensi = 1 Mac + 1 Windows + 1 Android.</strong> Saat aktivasi, masukkan <strong>email yang sama</strong> dengan email pembelian ini.<br /><em>1 license covers 1 Mac + 1 Windows PC + 1 Android device. Enter the same email address used at checkout when activating.</em></p>`
		launchTip = `<p style="font-size:12px;color:#6b7280;line-height:1.6;margin:0 0 20px;"><strong>Catatan buka pertama / First launch:</strong> macOS: klik kanan aplikasi lalu pilih <em>Open</em>. Windows: klik <em>More info -&gt; Run anyway</em> bila SmartScreen muncul. Android: izinkan <em>Install unknown apps</em> (Instal aplikasi tidak dikenal) saat memasang APK pertama kali.</p>`
	} else if d.WinDownloadURL != "" {
		downloadBlock = fmt.Sprintf(`    <p style="margin:0 0 12px;">
      <a href="%s" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 18px;border-radius:8px;margin:0 8px 8px 0;">Unduh macOS (.dmg)</a>
      <a href="%s" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 18px;border-radius:8px;margin:0 0 8px 0;">Unduh Windows (.exe)</a>
    </p>`, escMac, escWin)
		scopeNote = `<p style="font-size:13px;color:#374151;background:#f8fafc;border-radius:8px;padding:12px 14px;line-height:1.6;margin:0 0 20px;"><strong>1 Lisensi = 1 Mac + 1 Windows PC.</strong> Saat aktivasi, masukkan <strong>email yang sama</strong> dengan email pembelian ini.<br /><em>1 license covers 1 Mac + 1 Windows PC. Enter the same email address used at checkout when activating.</em></p>`
		launchTip = `<p style="font-size:12px;color:#6b7280;line-height:1.6;margin:0 0 20px;"><strong>Catatan buka pertama / First launch:</strong> macOS: klik kanan aplikasi lalu pilih <em>Open</em>. Windows: klik <em>More info -&gt; Run anyway</em> bila SmartScreen muncul.</p>`
	} else {
		downloadBlock = fmt.Sprintf(`    <p style="margin:0 0 24px;">
      <a href="%s" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:8px;">Unduh %s</a>
    </p>`, escMac, escProd)
	}

	var helpLinks string
	if d.RecoverURL != "" || d.FAQURL != "" {
		parts := make([]string, 0, 2)
		if d.FAQURL != "" {
			parts = append(parts, fmt.Sprintf(`<a href="%s" style="color:#2563eb;text-decoration:none;">FAQ &amp; Panduan</a>`, html.EscapeString(d.FAQURL)))
		}
		if d.RecoverURL != "" {
			parts = append(parts, fmt.Sprintf(`<a href="%s" style="color:#2563eb;text-decoration:none;">Pemulihan Lisensi</a>`, html.EscapeString(d.RecoverURL)))
		}
		helpLinks = `<p style="font-size:12px;color:#6b7280;line-height:1.6;margin:0 0 12px;">` + strings.Join(parts, " &middot; ") + `</p>`
	}

	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:24px;background:#f4f5f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2329;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px;">
    <h1 style="font-size:20px;margin:0 0 16px;">Terima kasih sudah membeli %s</h1>
    <p style="font-size:14px;line-height:1.6;margin:0 0 8px;">Berikut license key Anda. Simpan baik-baik.</p>
    <p style="font-size:13px;color:#6b7280;line-height:1.6;margin:0 0 16px;"><em>Thank you for your purchase. Below is your license key — please keep it safe.</em></p>

    <div style="background:#0f172a;color:#e2e8f0;font-family:'SF Mono',Menlo,Consolas,monospace;font-size:14px;padding:16px;border-radius:8px;word-break:break-all;margin:0 0 20px;">%s</div>
    %s
    <p style="font-size:14px;line-height:1.6;margin:0 0 8px;"><strong>Unduh aplikasi / Download the app:</strong></p>
%s
    <p style="font-size:14px;line-height:1.6;margin:0 0 4px;"><strong>Cara aktivasi / How to activate:</strong></p>
    <ol style="font-size:14px;line-height:1.7;margin:0 0 8px;padding-left:20px;">
      <li>Buka aplikasi %s.</li>
      <li>Klik <strong>Activate</strong>, masukkan email pembelian dan tempel (paste) license key di atas.</li>
      <li>Selesai — aplikasi aktif di perangkat Anda.</li>
    </ol>
    <p style="font-size:13px;color:#6b7280;line-height:1.6;margin:0 0 16px;"><em>Open the app, click Activate, enter your purchase email and paste the key above. Done.</em></p>
    %s
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:0 0 16px;" />
    %s
    <p style="font-size:12px;color:#9ca3af;line-height:1.6;margin:0;">CoreAsia — PT Inti Asia Teknologi. Butuh bantuan? Balas email ini atau hubungi <a href="mailto:%s" style="color:#6b7280;">%s</a>.</p>
  </div>
</body>
</html>`, escProd, escKey, scopeNote, downloadBlock, escProd, launchTip, helpLinks, escSupport, escSupport)
}

func licenseDeliveryText(d LicenseDelivery) string {
	d = normalizeLicenseDelivery(d, "")
	var b strings.Builder
	fmt.Fprintf(&b, "Terima kasih sudah membeli %s.\n(Thank you for your purchase.)\n\n", d.ProductName)
	fmt.Fprintf(&b, "License key Anda / Your license key:\n%s\n\n", d.LicenseKey)
	if d.AndroidDownloadURL != "" && d.MacDownloadURL == "" && d.WinDownloadURL == "" {
		b.WriteString("1 Lisensi = 1 Perangkat Android (gunakan email pembelian saat aktivasi).\n")
		b.WriteString("(1 license covers 1 Android device - enter your purchase email when activating.)\n\n")
		fmt.Fprintf(&b, "Unduh aplikasi / Download the app:\n- Android (.apk): %s\n\n", d.AndroidDownloadURL)
	} else if d.WinDownloadURL != "" && d.AndroidDownloadURL != "" {
		b.WriteString("1 Lisensi = 1 Mac + 1 Windows + 1 Android (gunakan email pembelian saat aktivasi).\n")
		b.WriteString("(1 license covers 1 Mac + 1 Windows PC + 1 Android device - enter your purchase email when activating.)\n\n")
		fmt.Fprintf(&b, "Unduh aplikasi / Download the app:\n- macOS (.dmg): %s\n- Windows (.exe): %s\n- Android (.apk): %s\n\n", d.MacDownloadURL, d.WinDownloadURL, d.AndroidDownloadURL)
	} else if d.WinDownloadURL != "" {
		b.WriteString("1 Lisensi = 1 Mac + 1 Windows PC (gunakan email pembelian saat aktivasi).\n")
		b.WriteString("(1 license covers 1 Mac + 1 Windows PC - enter your purchase email when activating.)\n\n")
		fmt.Fprintf(&b, "Unduh aplikasi / Download the app:\n- macOS (.dmg): %s\n- Windows (.exe): %s\n\n", d.MacDownloadURL, d.WinDownloadURL)
	} else {
		fmt.Fprintf(&b, "Unduh aplikasi / Download the app:\n%s\n\n", d.MacDownloadURL)
	}
	fmt.Fprintf(&b, "Cara aktivasi / How to activate:\n1. Buka aplikasi %s.\n2. Klik Activate, masukkan email pembelian lalu tempel (paste) license key di atas.\n3. Selesai.\n", d.ProductName)
	if d.AndroidDownloadURL != "" && d.MacDownloadURL == "" && d.WinDownloadURL == "" {
		b.WriteString("\nCatatan pasang APK / First install:\n- Android: izinkan \"Install unknown apps\" / \"Instal aplikasi tidak dikenal\" saat memasang APK pertama kali.\n")
	} else if d.WinDownloadURL != "" && d.AndroidDownloadURL != "" {
		b.WriteString("\nCatatan buka pertama / First launch:\n- macOS: klik kanan aplikasi -> Open.\n- Windows: More info -> Run anyway bila SmartScreen muncul.\n- Android: izinkan \"Install unknown apps\" / \"Instal aplikasi tidak dikenal\" saat memasang APK pertama kali.\n")
	} else if d.WinDownloadURL != "" {
		b.WriteString("\nCatatan buka pertama / First launch:\n- macOS: klik kanan aplikasi -> Open.\n- Windows: More info -> Run anyway bila SmartScreen muncul.\n")
	}
	if d.FAQURL != "" || d.RecoverURL != "" {
		b.WriteString("\nPanduan / Help:\n")
		if d.FAQURL != "" {
			fmt.Fprintf(&b, "- FAQ: %s\n", d.FAQURL)
		}
		if d.RecoverURL != "" {
			fmt.Fprintf(&b, "- Pemulihan lisensi / Key recovery: %s\n", d.RecoverURL)
		}
	}
	fmt.Fprintf(&b, "\nCoreAsia — PT Inti Asia Teknologi. Butuh bantuan? Balas email ini atau hubungi %s.", d.SupportEmail)
	return b.String()
}
