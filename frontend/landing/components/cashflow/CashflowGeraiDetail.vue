<script setup lang="ts">
import { angka } from '~/adapters/cashflow'
import type { DetailGeraiMinat } from '~/adapters/cashflowGerai'
import { waktuPendekWib, jamWib } from '~/adapters/cashflowWaktu'

const props = defineProps<{
  detail: DetailGeraiMinat
  memuat?: boolean
  tanpaInternal: boolean
  terbuka: boolean
}>()

const emit = defineEmits<{
  'ubah-internal': [tanpaInternal: boolean]
  'ubah-terbuka': [terbuka: boolean]
}>()

const { tcf, bahasa } = useCashflowI18n()
const tab = ref<'gerai' | 'akses' | 'usaha' | 'daftar'>('gerai')
const kategori = ref<'semua' | 'gerai' | 'pro' | 'sheets' | 'usaha'>('semua')

const tabOpsi = computed(() => [
  { nilai: 'gerai' as const, label: `${tcf('gerai.detail.tabGerai')} (${angka(props.detail.geraiDaftar.length + props.detail.minatDaftar.length)})` },
  { nilai: 'akses' as const, label: `${tcf('gerai.detail.tabAkses')} (${angka(props.detail.aksesPengguna.length)})` },
  { nilai: 'usaha' as const, label: `${tcf('gerai.detail.tabUsaha')} (${angka(props.detail.usahaDaftar.length)})` },
  { nilai: 'daftar' as const, label: `${tcf('gerai.detail.tabDaftar')} (${angka(props.detail.pendaftarHariIni.length)})` },
])

const timOpsi = computed(() => [
  { nilai: 'tanpa' as const, label: tcf('gerai.detail.timTanpa') as string },
  { nilai: 'ikut' as const, label: tcf('gerai.detail.timIkut') as string },
])

const idOpsi = computed(() => [
  { nilai: 'samar' as const, label: tcf('gerai.detail.identitasSamar') as string },
  { nilai: 'buka' as const, label: tcf('gerai.detail.identitasBuka') as string },
])

const katOpsi = computed(() => [
  { nilai: 'semua' as const, label: tcf('gerai.detail.katSemua') as string },
  { nilai: 'gerai' as const, label: `${tcf('gerai.detail.katGerai')} (${angka(props.detail.ringkas.pengunjungGerai)})` },
  { nilai: 'pro' as const, label: `${tcf('gerai.detail.katPro')} (${angka(props.detail.ringkas.pengunjungPro)})` },
  { nilai: 'sheets' as const, label: `${tcf('gerai.detail.katSheets')} (${angka(props.detail.ringkas.pengunjungSheets)})` },
  { nilai: 'usaha' as const, label: `${tcf('gerai.detail.katUsaha')} (${angka(props.detail.ringkas.pengunjungUsaha)})` },
])

const aksesLayarSaring = computed(() =>
  props.detail.aksesLayar.filter(x => kategori.value === 'semua' || x.kategori === kategori.value),
)
const aksesPenggunaSaring = computed(() =>
  props.detail.aksesPengguna.filter(x => kategori.value === 'semua' || x.kategori === kategori.value),
)

const labelOrang = (o: { nama: string | null; email: string | null; samaran: string }) =>
  o.nama || o.email || o.samaran || '—'
const waktu = (v: string) => waktuPendekWib(v, bahasa.value)
const jam = (v: string) => jamWib(v, bahasa.value)
</script>

<template>
  <section class="min-w-0 space-y-5 border-t border-[var(--ca-border)] pt-6" aria-labelledby="gerai-detail-judul" data-uji="gerai-detail">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 id="gerai-detail-judul" class="text-base font-semibold">
        {{ tcf('gerai.detail.judul') }}
      </h2>
      <div class="flex flex-wrap items-center gap-2">
        <CashflowSegmen
          :opsi="timOpsi"
          :nilai="tanpaInternal ? 'tanpa' : 'ikut'"
          :label="tcf('gerai.detail.timLabel')"
          @pilih="(v) => emit('ubah-internal', v === 'tanpa')"
        />
        <CashflowSegmen
          :opsi="idOpsi"
          :nilai="terbuka ? 'buka' : 'samar'"
          :label="tcf('gerai.detail.identitasLabel')"
          @pilih="(v) => emit('ubah-terbuka', v === 'buka')"
        />
      </div>
    </div>

    <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <CashflowStatTile
        icon="lucide:eye"
        warna="amber"
        :label="tcf('gerai.detail.ubinGeraiAkses')"
        :nilai="angka(detail.ringkas.pengunjungGerai)"
        :keterangan="tcf('gerai.detail.ubinSheetsKet')(angka(detail.ringkas.pengunjungSheets))"
      />
      <CashflowStatTile
        icon="lucide:sparkles"
        warna="sky"
        :label="tcf('gerai.detail.ubinProAkses')"
        :nilai="angka(detail.ringkas.pengunjungPro)"
      />
      <CashflowStatTile
        icon="lucide:briefcase"
        warna="emerald"
        :label="tcf('gerai.detail.ubinUsaha')"
        :nilai="angka(detail.ringkas.usahaTotal)"
        :keterangan="tcf('gerai.detail.ubinUsahaKet')(angka(detail.ringkas.usahaBaruHariIni))"
      />
      <CashflowStatTile
        icon="lucide:user-plus"
        warna="netral"
        :label="tcf('gerai.detail.ubinDaftar')"
        :nilai="angka(detail.ringkas.daftarHariIni)"
        :keterangan="tcf('gerai.detail.ubinDaftarKet')(angka(detail.ringkas.daftarHariIniWa), angka(detail.ringkas.daftarHariIniCatat))"
      />
    </div>

    <CashflowSegmen
      :opsi="tabOpsi"
      :nilai="tab"
      :label="tcf('gerai.detail.tabLabel')"
      @pilih="(v) => { tab = v }"
    />

    <div v-if="memuat" class="text-sm text-[var(--ca-muted)]" role="status">
      {{ tcf('umum.memuat') }}
    </div>

    <!-- TAB 1: GERAI, MINAT & COBA PAKAI -->
    <div v-else-if="tab === 'gerai'" class="space-y-6">
      <div class="space-y-3">
        <h3 class="text-sm font-semibold">{{ tcf('gerai.detail.daftarGerai') }}</h3>
        <CashflowKeadaanKosong v-if="!detail.geraiDaftar.length" :pesan="tcf('gerai.detail.kosongGerai')" icon="lucide:store" />
        <CashflowTabel v-else lebar-min="42rem" rapat>
          <thead>
            <tr>
              <th scope="col">{{ tcf('gerai.detail.kolRuang') }}</th>
              <th scope="col">{{ tcf('gerai.ragam') }}</th>
              <th scope="col">{{ tcf('gerai.detail.kolPemilik') }}</th>
              <th scope="col">{{ tcf('gerai.status') }}</th>
              <th scope="col" class="cf-ka">{{ tcf('gerai.nota') }}</th>
              <th scope="col">{{ tcf('gerai.detail.kolWaktu') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="g in detail.geraiDaftar" :key="g.workspaceId">
              <th scope="row" class="text-left">
                <NuxtLink :to="`/console/cashflow/ruang/${g.workspaceId}`" class="font-medium underline-offset-2 hover:underline">
                  {{ g.wsName }}
                </NuxtLink>
                <span v-if="g.internal" class="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  {{ tcf('gerai.detail.tandaInternal') }}
                </span>
              </th>
              <td>{{ tcf(`gerai.jenis.${g.ragam}`) }}</td>
              <td>
                <NuxtLink :to="`/console/cashflow/pengguna/${g.ownerId}`" class="underline-offset-2 hover:underline">
                  {{ labelOrang(g) }}
                </NuxtLink>
                <span v-if="g.nama && g.email" class="block text-xs text-[var(--ca-muted)]">{{ g.email }}</span>
              </td>
              <td>{{ tcf(`gerai.statusPaket.${g.paketStatus}`) }}</td>
              <td class="cf-ka">{{ angka(g.jmlPesanan) }}</td>
              <td>{{ waktu(g.dibuatPada) }}</td>
            </tr>
          </tbody>
        </CashflowTabel>
      </div>

      <div class="space-y-3">
        <h3 class="text-sm font-semibold">{{ tcf('gerai.detail.daftarMinat') }}</h3>
        <CashflowKeadaanKosong v-if="!detail.minatDaftar.length" :pesan="tcf('gerai.detail.kosongMinat')" icon="lucide:heart" />
        <CashflowTabel v-else lebar-min="34rem" rapat>
          <thead>
            <tr>
              <th scope="col">{{ tcf('gerai.detail.kolPengguna') }}</th>
              <th scope="col">{{ tcf('gerai.ragam') }}</th>
              <th scope="col">{{ tcf('gerai.detail.kolWaktu') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(m, idx) in detail.minatDaftar" :key="`${m.userId}-${m.ragam}-${idx}`">
              <th scope="row" class="text-left">
                <NuxtLink :to="`/console/cashflow/pengguna/${m.userId}`" class="font-medium underline-offset-2 hover:underline">
                  {{ labelOrang(m) }}
                </NuxtLink>
                <span v-if="m.internal" class="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  {{ tcf('gerai.detail.tandaInternal') }}
                </span>
                <span v-if="m.nama && m.email" class="block text-xs text-[var(--ca-muted)]">{{ m.email }}</span>
              </th>
              <td>{{ tcf(`gerai.jenis.${m.ragam}`) }}</td>
              <td>{{ waktu(m.dibuatPada) }}</td>
            </tr>
          </tbody>
        </CashflowTabel>
      </div>
    </div>

    <!-- TAB 2: AKSES FITUR (/gerai, /pro, /google-sheets, /usaha) -->
    <div v-else-if="tab === 'akses'" class="space-y-5">
      <CashflowSegmen
        :opsi="katOpsi"
        :nilai="kategori"
        :label="tcf('gerai.detail.kategoriLabel')"
        @pilih="(v) => { kategori = v }"
      />

      <div class="space-y-3">
        <h3 class="text-sm font-semibold">{{ tcf('gerai.detail.daftarAksesLayar') }}</h3>
        <CashflowKeadaanKosong v-if="!aksesLayarSaring.length" :pesan="tcf('gerai.detail.kosongAkses')" icon="lucide:eye" />
        <CashflowTabel v-else lebar-min="32rem" rapat>
          <thead>
            <tr>
              <th scope="col">{{ tcf('gerai.detail.kolLayar') }}</th>
              <th scope="col">{{ tcf('gerai.detail.kolKategori') }}</th>
              <th scope="col" class="cf-ka">{{ tcf('gerai.detail.kolOrang') }}</th>
              <th scope="col" class="cf-ka">{{ tcf('gerai.detail.kolBuka') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(x, idx) in aksesLayarSaring" :key="`${x.kategori}-${x.layar}-${idx}`">
              <th scope="row" class="text-left font-mono text-xs">{{ x.layar }}</th>
              <td>{{ x.kategori }}</td>
              <td class="cf-ka">{{ angka(x.userUnik) }}</td>
              <td class="cf-ka">{{ angka(x.jumlah) }}</td>
            </tr>
          </tbody>
        </CashflowTabel>
      </div>

      <div class="space-y-3">
        <h3 class="text-sm font-semibold">{{ tcf('gerai.detail.daftarAksesPengguna') }}</h3>
        <CashflowKeadaanKosong v-if="!aksesPenggunaSaring.length" :pesan="tcf('gerai.detail.kosongAkses')" icon="lucide:users" />
        <CashflowTabel v-else lebar-min="42rem" rapat>
          <thead>
            <tr>
              <th scope="col">{{ tcf('gerai.detail.kolPengguna') }}</th>
              <th scope="col">{{ tcf('gerai.detail.kolLayar') }}</th>
              <th scope="col" class="cf-ka">{{ tcf('gerai.detail.kolBuka') }}</th>
              <th scope="col">{{ tcf('gerai.detail.kolWaktu') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(u, idx) in aksesPenggunaSaring" :key="`${u.userId}-${u.layar}-${idx}`">
              <th scope="row" class="text-left">
                <NuxtLink :to="`/console/cashflow/pengguna/${u.userId}`" class="font-medium underline-offset-2 hover:underline">
                  {{ labelOrang(u) }}
                </NuxtLink>
                <span v-if="u.internal" class="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  {{ tcf('gerai.detail.tandaInternal') }}
                </span>
                <span v-if="u.nama && u.email" class="block text-xs text-[var(--ca-muted)]">{{ u.email }}</span>
              </th>
              <td class="font-mono text-xs">{{ u.layar }}</td>
              <td class="cf-ka">{{ angka(u.jumlah) }}</td>
              <td>{{ waktu(u.terakhirPada) }}</td>
            </tr>
          </tbody>
        </CashflowTabel>
      </div>
    </div>

    <!-- TAB 3: RUANG USAHA -->
    <div v-else-if="tab === 'usaha'" class="space-y-3">
      <h3 class="text-sm font-semibold">{{ tcf('gerai.detail.daftarUsaha') }}</h3>
      <CashflowKeadaanKosong v-if="!detail.usahaDaftar.length" :pesan="tcf('gerai.detail.kosongUsaha')" icon="lucide:briefcase" />
      <CashflowTabel v-else lebar-min="42rem" rapat>
        <thead>
          <tr>
            <th scope="col">{{ tcf('gerai.detail.kolRuang') }}</th>
            <th scope="col">{{ tcf('gerai.detail.kolPemilik') }}</th>
            <th scope="col" class="cf-ka">{{ tcf('gerai.detail.kolProduk') }}</th>
            <th scope="col" class="cf-ka">{{ tcf('gerai.detail.kolTx') }}</th>
            <th scope="col">{{ tcf('gerai.detail.kolWaktu') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="w in detail.usahaDaftar" :key="w.workspaceId">
            <th scope="row" class="text-left">
              <NuxtLink :to="`/console/cashflow/ruang/${w.workspaceId}`" class="font-medium underline-offset-2 hover:underline">
                {{ w.wsName }}
              </NuxtLink>
              <span v-if="w.punyaGerai" class="ml-1.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                {{ tcf('gerai.detail.tandaGerai') }}
              </span>
              <span v-if="w.internal" class="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                {{ tcf('gerai.detail.tandaInternal') }}
              </span>
            </th>
            <td>
              <NuxtLink :to="`/console/cashflow/pengguna/${w.ownerId}`" class="underline-offset-2 hover:underline">
                {{ labelOrang(w) }}
              </NuxtLink>
              <span v-if="w.nama && w.email" class="block text-xs text-[var(--ca-muted)]">{{ w.email }}</span>
            </td>
            <td class="cf-ka">{{ angka(w.jmlProduk) }}</td>
            <td class="cf-ka">{{ angka(w.jmlTx) }}</td>
            <td>{{ waktu(w.dibuatPada) }}</td>
          </tr>
        </tbody>
      </CashflowTabel>
    </div>

    <!-- TAB 4: PENDAFTAR HARI INI (WIB) -->
    <div v-else class="space-y-3">
      <h3 class="text-sm font-semibold">{{ tcf('gerai.detail.daftarPendaftar') }}</h3>
      <CashflowKeadaanKosong v-if="!detail.pendaftarHariIni.length" :pesan="tcf('gerai.detail.kosongDaftar')" icon="lucide:user-plus" />
      <CashflowTabel v-else lebar-min="42rem" rapat>
        <thead>
          <tr>
            <th scope="col">{{ tcf('gerai.detail.kolPengguna') }}</th>
            <th scope="col">{{ tcf('gerai.detail.kolWaktu') }}</th>
            <th scope="col">{{ tcf('gerai.detail.kolAsal') }}</th>
            <th scope="col">{{ tcf('gerai.detail.kolVerif') }}</th>
            <th scope="col">{{ tcf('gerai.detail.kolVersi') }}</th>
            <th scope="col" class="cf-ka">{{ tcf('gerai.detail.kolTx') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="d in detail.pendaftarHariIni" :key="d.userId">
            <th scope="row" class="text-left">
              <NuxtLink :to="`/console/cashflow/pengguna/${d.userId}`" class="font-medium underline-offset-2 hover:underline">
                {{ labelOrang(d) }}
              </NuxtLink>
              <span v-if="d.nama && d.email" class="block text-xs text-[var(--ca-muted)]">{{ d.email }}</span>
            </th>
            <td>{{ jam(d.daftarPada) }}</td>
            <td>{{ d.asal || '—' }}</td>
            <td>
              <span class="text-xs">{{ d.emailOk ? 'Email' : '—' }} · {{ d.waOk ? 'WA' : '—' }}</span>
            </td>
            <td class="font-mono text-xs">{{ d.versi || '—' }}</td>
            <td class="cf-ka">{{ angka(d.jmlTx) }}</td>
          </tr>
        </tbody>
      </CashflowTabel>
    </div>
  </section>
</template>
