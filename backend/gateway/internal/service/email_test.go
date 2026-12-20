package service

import (
	"context"
	"html"
	"strings"
	"testing"
	"time"

	"github.com/coreasia/gateway/internal/config"
	"github.com/coreasia/gateway/internal/model"
	"github.com/google/uuid"
)

func TestEmailServiceNoopWithoutKey(t *testing.T) {
	s := NewEmailService(config.EmailConfig{}) // no API key
	if s.IsConfigured() {
		t.Fatal("expected IsConfigured() = false when APIKey empty")
	}
	// Must be a no-op (return nil), never attempt a network call.
	if err := s.SendLicenseKey(context.Background(), "buyer@example.com", "CAD-XYZ", "https://example.com/app.dmg", "CoreAsia Download Manager"); err != nil {
		t.Fatalf("expected nil (no-op) without API key, got %v", err)
	}
}

func TestContactLeadTemplatesContainLeadAndEscapeHTML(t *testing.T) {
	phone := "+628123456789"
	campaign := "website-search"
	lead := &model.ContactLead{
		ID:          uuid.New(),
		Name:        `<script>alert("x")</script> Budi`,
		Email:       "budi@example.com",
		Phone:       &phone,
		Subject:     "website",
		Message:     "Butuh website <strong>baru</strong>",
		UTMCampaign: &campaign,
		CreatedAt:   time.Date(2026, time.August, 9, 8, 0, 0, 0, time.UTC),
	}

	htmlBody := contactLeadHTML(lead)
	if strings.Contains(htmlBody, lead.Name) || strings.Contains(htmlBody, lead.Message) {
		t.Fatal("HTML notification contains unescaped lead input")
	}
	if !strings.Contains(htmlBody, html.EscapeString(lead.Name)) || !strings.Contains(htmlBody, html.EscapeString(lead.Message)) {
		t.Fatal("HTML notification is missing escaped lead input")
	}
	if !strings.Contains(htmlBody, campaign) || !strings.Contains(htmlBody, lead.ID.String()) {
		t.Fatal("HTML notification is missing attribution or lead ID")
	}

	textBody := contactLeadText(lead)
	for _, want := range []string{lead.Name, lead.Email, phone, lead.Message, campaign, lead.ID.String()} {
		if !strings.Contains(textBody, want) {
			t.Fatalf("text notification missing %q", want)
		}
	}
}

func TestLicenseKeyTemplatesContainKeyAndLink(t *testing.T) {
	key := "CAD-TEST-KEY-123"
	link := "https://assets.coreasia.id/CoreAsia-Download-Manager.dmg"

	for _, product := range []string{"CoreAsia Download Manager", "CoreAsia Mounter"} {
		html := licenseKeyHTML(key, link, product)
		if !strings.Contains(html, key) {
			t.Fatal("HTML email missing license key")
		}
		if !strings.Contains(html, link) {
			t.Fatal("HTML email missing download link")
		}
		if !strings.Contains(html, "Activate") {
			t.Fatal("HTML email missing activation instruction")
		}
		if !strings.Contains(html, product) {
			t.Fatalf("HTML email missing product name %q", product)
		}

		text := licenseKeyText(key, link, product)
		if !strings.Contains(text, key) || !strings.Contains(text, link) {
			t.Fatal("text email missing key or link")
		}
		if !strings.Contains(text, product) {
			t.Fatalf("text email missing product name %q", product)
		}
	}
}

func TestLicenseDeliveryDualPlatformVsMacOnlyAndEscaping(t *testing.T) {
	cadDelivery := LicenseDelivery{
		ProductName:    "CoreAsia Download Manager",
		LicenseKey:     `CAD-KEY-<script>alert(1)</script>`,
		MacDownloadURL: "https://assets.coreasia.id/CoreAsia-Download-Manager.dmg",
		WinDownloadURL: "https://assets.coreasia.id/CoreAsia-Download-Manager-Setup.exe",
		SupportEmail:   "hello@coreasia.id",
		RecoverURL:     "https://coreasia.id/downloader/recover",
		FAQURL:         "https://coreasia.id/downloader/faq",
	}
	cadHTML := licenseDeliveryHTML(cadDelivery)
	if strings.Contains(cadHTML, "<script>") {
		t.Fatal("license delivery HTML must escape license key")
	}
	if strings.Contains(cadHTML, "Android (.apk)") || strings.Contains(cadHTML, ".apk") {
		t.Fatal("Desktop CAD HTML email must NOT contain Android APK link")
	}
	for _, want := range []string{
		html.EscapeString(cadDelivery.LicenseKey),
		cadDelivery.MacDownloadURL,
		cadDelivery.WinDownloadURL,
		"1 Mac + 1 Windows",
		cadDelivery.RecoverURL,
		cadDelivery.FAQURL,
		"hello@coreasia.id",
	} {
		if !strings.Contains(cadHTML, want) {
			t.Fatalf("CAD HTML email missing %q", want)
		}
	}
	cadText := licenseDeliveryText(cadDelivery)
	if strings.Contains(cadText, ".apk") || strings.Contains(cadText, "Android") {
		t.Fatal("Desktop CAD text email must NOT contain Android link or mention")
	}
	for _, want := range []string{cadDelivery.MacDownloadURL, cadDelivery.WinDownloadURL, "1 Mac + 1 Windows", "hello@coreasia.id"} {
		if !strings.Contains(cadText, want) {
			t.Fatalf("CAD text email missing %q", want)
		}
	}

	androidOnly := LicenseDelivery{
		ProductName:        "CoreAsia Download Manager Android",
		LicenseKey:         "CAD-AND-KEY-123",
		MacDownloadURL:     "",
		WinDownloadURL:     "",
		AndroidDownloadURL: "https://assets.coreasia.id/CoreAsia-Download-Manager.apk",
		SupportEmail:       "hello@coreasia.id",
		RecoverURL:         "https://coreasia.id/downloader/recover",
		FAQURL:             "https://coreasia.id/downloader/faq",
	}
	androidHTML := licenseDeliveryHTML(androidOnly)
	for _, want := range []string{
		androidOnly.ProductName,
		androidOnly.LicenseKey,
		androidOnly.AndroidDownloadURL,
		"Unduh Android (.apk)",
		"1 Lisensi = 1 Perangkat Android",
		"Install unknown apps",
	} {
		if !strings.Contains(androidHTML, want) {
			t.Fatalf("Android-only HTML email missing %q", want)
		}
	}
	for _, banned := range []string{".dmg", ".exe", "macOS", "Windows", "1 Mac"} {
		if strings.Contains(androidHTML, banned) {
			t.Fatalf("Android-only HTML email must NOT mention %q", banned)
		}
	}
	androidText := licenseDeliveryText(androidOnly)
	for _, want := range []string{
		androidOnly.AndroidDownloadURL,
		"1 Lisensi = 1 Perangkat Android",
		"Install unknown apps",
	} {
		if !strings.Contains(androidText, want) {
			t.Fatalf("Android-only text email missing %q", want)
		}
	}
	for _, banned := range []string{".dmg", ".exe", "macOS", "Windows", "1 Mac"} {
		if strings.Contains(androidText, banned) {
			t.Fatalf("Android-only text email must NOT mention %q", banned)
		}
	}

	mounterDelivery := LicenseDelivery{
		ProductName:    "CoreAsia Mounter",
		LicenseKey:     "MNTR-KEY-123",
		MacDownloadURL: "https://assets.coreasia.id/CoreAsia-Mounter.dmg",
		WinDownloadURL: "",
	}
	mounterHTML := licenseDeliveryHTML(mounterDelivery)
	if strings.Contains(mounterHTML, "Windows (.exe)") || strings.Contains(mounterHTML, "Android (.apk)") || strings.Contains(mounterHTML, "1 Mac + 1 Windows") {
		t.Fatal("Mounter email must NOT contain Windows/Android installer or multi-platform text")
	}
	if !strings.Contains(mounterHTML, mounterDelivery.MacDownloadURL) {
		t.Fatal("Mounter HTML email missing macOS DMG link")
	}

	cadTriple := LicenseDelivery{
		ProductName:        "CoreAsia Download Manager",
		LicenseKey:         "CAD-TRIPLE-KEY-789",
		MacDownloadURL:     "https://assets.coreasia.id/CoreAsia-Download-Manager.dmg",
		WinDownloadURL:     "https://assets.coreasia.id/CoreAsia-Download-Manager-Setup.exe",
		AndroidDownloadURL: "https://assets.coreasia.id/CoreAsia-Download-Manager.apk",
		SupportEmail:       "hello@coreasia.id",
		RecoverURL:         "https://coreasia.id/downloader/recover",
		FAQURL:             "https://coreasia.id/downloader/faq",
	}
	tripleHTML := licenseDeliveryHTML(cadTriple)
	for _, want := range []string{
		cadTriple.MacDownloadURL,
		cadTriple.WinDownloadURL,
		cadTriple.AndroidDownloadURL,
		"Unduh Android (.apk)",
		"1 Lisensi = 1 Mac + 1 Windows + 1 Android",
		"Install unknown apps",
	} {
		if !strings.Contains(tripleHTML, want) {
			t.Fatalf("CAD triple-platform HTML email missing %q", want)
		}
	}
	tripleText := licenseDeliveryText(cadTriple)
	for _, want := range []string{
		cadTriple.MacDownloadURL,
		cadTriple.WinDownloadURL,
		cadTriple.AndroidDownloadURL,
		"1 Lisensi = 1 Mac + 1 Windows + 1 Android",
		"Install unknown apps",
	} {
		if !strings.Contains(tripleText, want) {
			t.Fatalf("CAD triple-platform text email missing %q", want)
		}
	}
}
