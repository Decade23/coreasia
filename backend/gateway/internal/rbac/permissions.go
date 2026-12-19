package rbac

// Permission represents a granular access control permission.
type Permission string

const (
	LeadkuView     Permission = "leadku:view"
	LeadkuSettings Permission = "leadku:settings"
)

// Dashboard
const (
	DashboardView Permission = "dashboard:view"
)

// CashFlow — modul produk di dalam console. Gateway tidak pernah membaca data
// CashFlow; izin di sini dibaca Nitro landing (server/api/cashflow/sesi.post.ts,
// cermin di utils/rbac.ts) saat mencetak sesi Supabase console, lalu ditulis
// ke admin_konsol_sesi.izin. Penegaknya Postgres (konsol_boleh, migrasi 0089):
//
//	CashflowView         T0: menu, agregat, daftar & kepala tersamar, audit.
//	CashflowPII          T1/T2: membuka kasus (akun, buku), email utuh, cari.
//	CashflowInvestigasi  T3: kasus anak — teks bebas (catatan, merchant, judul).
//	CashflowTindak       tangguhkan/pulihkan akun (Fase 5).
//	CashflowEkspor       ekspor daftar tersamar & salinan subjek (Fase 5).
//
// Empat selain View hanya ditulis ke sesi bila login gateway ber-MFA (klaim
// mfa di /admin/auth/me) — keputusan Nitro, bukan di sini.
// K11: super_admin memegang semuanya; peran lain PALING JAUH View + PII.
const (
	CashflowView        Permission = "cashflow:view"
	CashflowPII         Permission = "cashflow:pii"
	CashflowInvestigasi Permission = "cashflow:investigasi"
	CashflowTindak      Permission = "cashflow:tindak"
	CashflowEkspor      Permission = "cashflow:ekspor"
)

// Articles
const (
	BriefsList Permission = "briefs:list"
	BriefsView Permission = "briefs:view"
)

// Articles
const (
	ArticlesList    Permission = "articles:list"
	ArticlesView    Permission = "articles:view"
	ArticlesCreate  Permission = "articles:create"
	ArticlesUpdate  Permission = "articles:update"
	ArticlesDelete  Permission = "articles:delete"
	ArticlesPublish Permission = "articles:publish"
	ArticlesStats   Permission = "articles:stats"
)

// Users
const (
	UsersList   Permission = "users:list"
	UsersCreate Permission = "users:create"
	UsersUpdate Permission = "users:update"
	UsersDelete Permission = "users:delete"
)

// Bots
const (
	BotsList    Permission = "bots:list"
	BotsView    Permission = "bots:view"
	BotsCreate  Permission = "bots:create"
	BotsUpdate  Permission = "bots:update"
	BotsDelete  Permission = "bots:delete"
	BotsTrigger Permission = "bots:trigger"
)

// AI
const (
	AIGenerate       Permission = "ai:generate"
	AIModels         Permission = "ai:models"
	AISettingsView   Permission = "ai:settings:view"
	AISettingsUpdate Permission = "ai:settings:update"
)

// API Keys
const (
	APIKeysList   Permission = "apikeys:list"
	APIKeysView   Permission = "apikeys:view"
	APIKeysCreate Permission = "apikeys:create"
	APIKeysUpdate Permission = "apikeys:update"
	APIKeysDelete Permission = "apikeys:delete"
	APIKeysCopy   Permission = "apikeys:copy"
)

// Upload
const (
	UploadCreate Permission = "upload:create"
)

// Keywords
const (
	KeywordsList      Permission = "keywords:list"
	KeywordsView      Permission = "keywords:view"
	KeywordsCreate    Permission = "keywords:create"
	KeywordsUpdate    Permission = "keywords:update"
	KeywordsDelete    Permission = "keywords:delete"
	KeywordsAISuggest Permission = "keywords:ai_suggest"
)

// Audit
const (
	AuditList Permission = "audit:list"
)

// CAD (CoreAsia Download Manager)
const (
	CADLicensesList   Permission = "cad:licenses:list"
	CADLicensesView   Permission = "cad:licenses:view"
	CADLicensesCreate Permission = "cad:licenses:create"
	CADLicensesUpdate Permission = "cad:licenses:update"
	CADLicensesDelete Permission = "cad:licenses:delete"
	CADLicensesCopy   Permission = "cad:licenses:copy"
	CADLicensesImport Permission = "cad:licenses:import"
	CADDevicesList    Permission = "cad:devices:list"
	CADDevicesManage  Permission = "cad:devices:manage"
	CADAnalyticsView  Permission = "cad:analytics:view"
)

// Leads
const (
	LeadsStats Permission = "leads:stats"
)

// RolePermissions maps each role to its allowed permissions.
// To add a new role, add an entry here. To grant/revoke a permission, edit the map.
// Keep in sync with frontend: utils/rbac.ts (landing; paritasnya diuji vitest
// tests/cashflow/rbac-paritas.test.ts dan permissions_test.go).
var RolePermissions = map[string]map[Permission]bool{
	"super_admin": {
		LeadkuView:          true,
		LeadkuSettings:      true,
		BriefsList:          true,
		BriefsView:          true,
		DashboardView:       true,
		CashflowView:        true,
		CashflowPII:         true,
		CashflowInvestigasi: true,
		CashflowTindak:      true,
		CashflowEkspor:      true,
		ArticlesList:        true,
		ArticlesView:        true,
		ArticlesCreate:      true,
		ArticlesUpdate:      true,
		ArticlesDelete:      true,
		ArticlesPublish:     true,
		ArticlesStats:       true,
		UsersList:           true,
		UsersCreate:         true,
		UsersUpdate:         true,
		UsersDelete:         true,
		BotsList:            true,
		BotsView:            true,
		BotsCreate:          true,
		BotsUpdate:          true,
		BotsDelete:          true,
		BotsTrigger:         true,
		AIGenerate:          true,
		AIModels:            true,
		AISettingsView:      true,
		AISettingsUpdate:    true,
		APIKeysList:         true,
		APIKeysView:         true,
		APIKeysCreate:       true,
		APIKeysUpdate:       true,
		APIKeysDelete:       true,
		APIKeysCopy:         true,
		KeywordsList:        true,
		KeywordsView:        true,
		KeywordsCreate:      true,
		KeywordsUpdate:      true,
		KeywordsDelete:      true,
		KeywordsAISuggest:   true,
		UploadCreate:        true,
		AuditList:           true,
		CADLicensesList:     true,
		CADLicensesView:     true,
		CADLicensesCreate:   true,
		CADLicensesUpdate:   true,
		CADLicensesDelete:   true,
		CADLicensesCopy:     true,
		CADLicensesImport:   true,
		CADDevicesList:      true,
		CADDevicesManage:    true,
		CADAnalyticsView:    true,
		LeadsStats:          true,
	},
	"admin": {
		LeadkuView:        true,
		BriefsList:        true,
		BriefsView:        true,
		DashboardView:     true,
		ArticlesList:      true,
		ArticlesView:      true,
		ArticlesCreate:    true,
		ArticlesUpdate:    true,
		ArticlesStats:     true,
		UsersList:         true,
		BotsList:          true,
		BotsView:          true,
		AIGenerate:        true,
		AIModels:          true,
		AISettingsView:    true,
		KeywordsList:      true,
		KeywordsView:      true,
		KeywordsAISuggest: true,
		APIKeysList:       true,
		APIKeysView:       true,
		UploadCreate:      true,
		AuditList:         true,
		CADLicensesList:   true,
		CADLicensesView:   true,
		CADDevicesList:    true,
		CADDevicesManage:  true,
		CADAnalyticsView:  true,
		LeadsStats:        true,
	},
}

// HasPermission checks if a role has a specific permission.
func HasPermission(role string, perm Permission) bool {
	perms, ok := RolePermissions[role]
	if !ok {
		return false
	}
	return perms[perm]
}

// PermissionsForRole returns all permission strings for a given role.
func PermissionsForRole(role string) []string {
	perms, ok := RolePermissions[role]
	if !ok {
		return nil
	}
	result := make([]string, 0, len(perms))
	for p := range perms {
		result = append(result, string(p))
	}
	return result
}
