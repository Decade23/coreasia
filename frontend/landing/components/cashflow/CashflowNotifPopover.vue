<script setup lang="ts">
/**
 * Pusat notifikasi lonceng di bilah navigasi CashFlow.
 *
 * Memuat daftar notifikasi pembelian dan alert churn dari admin_notif_daftar,
 * menampilkan lencana angka belum dibaca, status kirim aktual (Terkirim FCM,
 * Terkirim Expo, Gagal), tombol Tandai dibaca, serta tombol Uji Push sinkron.
 */
import { angka, rupiah } from '~/adapters/cashflow'
import {
  keAdminNotifDaftar, kunciStatusPush, pillStatusPush, tujuanNotifAdmin,
  type AdminNotifBaris, type AdminNotifDaftar,
} from '~/adapters/cashflowNotif'
import { waktuPendekWib } from '~/adapters/cashflowWaktu'

const { tcf, bahasa } = useCashflowI18n()
const api = useCashflowAdmin()

const wadah = ref<HTMLElement | null>(null)
const tombolRef = ref<HTMLButtonElement | null>(null)
const terbuka = ref(false)
const memuat = ref(false)
const belumAktif = ref(false)
const data = shallowRef<AdminNotifDaftar | null>(null)
const sibukBaca = ref(false)
const sibukUji = ref(false)
const kabarUji = ref<{ ok: boolean; teks: string } | null>(null)

const belumDibaca = computed(() => data.value?.belumDibaca ?? 0)
const baris = computed(() => data.value?.baris ?? [])

async function muatNotif(diam = false) {
  if (!diam) memuat.value = true
  try {
    const res = await api.notifDaftar(40)
    data.value = keAdminNotifDaftar(res)
    belumAktif.value = false
  } catch (e: unknown) {
    const jenis = (e as { jenis?: string } | null)?.jenis
    if (jenis === 'belum-aktif') belumAktif.value = true
  } finally {
    memuat.value = false
  }
}

const togglePopover = () => {
  terbuka.value = !terbuka.value
  if (terbuka.value) {
    kabarUji.value = null
    void muatNotif(!!data.value)
  }
}

const tutup = (kembalikanFokus = false) => {
  if (!terbuka.value) return
  terbuka.value = false
  if (kembalikanFokus) nextTick(() => tombolRef.value?.focus())
}

const tandaiSemuaDibaca = async () => {
  if (sibukBaca.value) return
  sibukBaca.value = true
  try {
    await api.notifTandaiBaca(null)
    await muatNotif(true)
  } catch {
    // Biarkan tetap tenang di popover bila gagal sementara.
  } finally {
    sibukBaca.value = false
  }
}

const jalankanUjiPush = async () => {
  if (sibukUji.value) return
  sibukUji.value = true
  kabarUji.value = null
  try {
    const h = await api.ujiPushAdmin()
    if (h.ok) {
      const jalurLabel = h.pushJalur === 'fcm_v1' ? 'FCM' : h.pushJalur === 'expo' ? 'Expo' : 'push'
      kabarUji.value = {
        ok: true,
        teks: tcf('notif.ujiBerhasil')(jalurLabel, angka(h.berhasil || h.jumlahPerangkat)),
      }
    } else {
      kabarUji.value = {
        ok: false,
        teks: tcf('notif.ujiGagal')(h.pushError || tcf(`notif.status.${kunciStatusPush(h.pushStatus, h.pushJalur)}`)),
      }
    }
    await muatNotif(true)
  } catch (e: unknown) {
    const pesan = e instanceof Error ? e.message : tcf('umum.gagal')
    kabarUji.value = { ok: false, teks: tcf('notif.ujiGagal')(pesan) }
  } finally {
    sibukUji.value = false
  }
}

const bukaBaris = async (item: AdminNotifBaris) => {
  tutup(false)
  await navigateTo(tujuanNotifAdmin(item))
}

const kePengguna = (uid: string) => `/console/cashflow/pengguna/${uid}`

const saatKlikLuar = (e: PointerEvent) => {
  if (!terbuka.value) return
  if (wadah.value && !wadah.value.contains(e.target as Node)) tutup(false)
}
const saatTombol = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && terbuka.value) {
    e.preventDefault()
    tutup(true)
  }
}

watch(terbuka, (buka) => {
  if (!import.meta.client) return
  if (buka) {
    document.addEventListener('pointerdown', saatKlikLuar)
    document.addEventListener('keydown', saatTombol)
  } else {
    document.removeEventListener('pointerdown', saatKlikLuar)
    document.removeEventListener('keydown', saatTombol)
  }
})

onMounted(() => {
  void muatNotif(true)
})

onBeforeUnmount(() => {
  if (!import.meta.client) return
  document.removeEventListener('pointerdown', saatKlikLuar)
  document.removeEventListener('keydown', saatTombol)
})
</script>

<template>
  <div ref="wadah" class="relative" data-uji="cf-notif-wadah">
    <button
      ref="tombolRef"
      type="button"
      class="cf-nav-ikon-btn"
      :aria-label="tcf('notif.tombol')"
      :aria-expanded="terbuka"
      aria-haspopup="dialog"
      data-uji="cf-notif-tombol"
      @click="togglePopover"
    >
      <Icon name="lucide:bell" class="h-4 w-4" aria-hidden="true" />
      <span
        v-if="belumDibaca > 0"
        class="cf-notif-lencana tabular-nums"
        data-uji="cf-notif-lencana"
      >{{ belumDibaca > 99 ? '99+' : belumDibaca }}</span>
    </button>

    <div
      v-if="terbuka"
      role="dialog"
      :aria-label="tcf('notif.judul')"
      class="cf-notif-popover ca-console-dialog"
      data-uji="cf-notif-popover"
    >
      <div class="border-b border-[color:var(--ca-border)] p-3.5">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <h2 class="text-sm font-bold text-[var(--ca-text)]">{{ tcf('notif.judul') }}</h2>
            <p v-if="data" class="mt-0.5 text-xs text-[var(--ca-subtle)] tabular-nums">
              {{ tcf('notif.perangkat')(angka(data.perangkatTotal), angka(data.perangkatFcm)) }}
            </p>
          </div>
          <button
            type="button"
            class="cf-ikon-polos text-[var(--ca-subtle)] hover:text-[var(--ca-text)]"
            :aria-label="tcf('umum.tutup')"
            @click="tutup(true)"
          >
            <Icon name="lucide:x" class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div class="mt-2.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="ca-btn-secondary !px-2.5 !py-1 text-xs"
            :disabled="sibukBaca || belumDibaca === 0 || belumAktif"
            data-uji="cf-notif-tandai-baca"
            @click="tandaiSemuaDibaca"
          >
            {{ sibukBaca ? tcf('notif.menandai') : tcf('notif.tandaiBaca') }}
          </button>
          <button
            type="button"
            class="ca-btn-secondary !px-2.5 !py-1 text-xs"
            :disabled="sibukUji || belumAktif"
            data-uji="cf-notif-uji-push"
            @click="jalankanUjiPush"
          >
            {{ sibukUji ? tcf('notif.menguji') : tcf('notif.ujiPush') }}
          </button>
        </div>

        <p
          v-if="kabarUji"
          class="mt-2 rounded-lg px-2.5 py-1.5 text-xs"
          :class="kabarUji.ok ? 'bg-[var(--ca-emerald-bg)] text-[var(--ca-emerald-text)]' : 'bg-[var(--ca-danger-bg)] text-[var(--ca-danger-text)]'"
          role="status"
          data-uji="cf-notif-kabar-uji"
        >
          {{ kabarUji.teks }}
        </p>
      </div>

      <div class="cf-notif-daftar ca-scrollbar">
        <div v-if="belumAktif" class="p-4 text-xs text-[var(--ca-muted)]" role="status">
          {{ tcf('notif.belumAktif') }}
        </div>
        <CashflowKeadaan v-else-if="memuat && !baris.length" jenis="memuat" polos :pesan="tcf('umum.memuat')" :baris="3" :kolom="2" />
        <p v-else-if="!baris.length" class="p-4 text-xs text-[var(--ca-muted)]">
          {{ tcf('notif.kosong') }}
        </p>
        <ul v-else class="divide-y divide-[color:var(--ca-border)]">
          <li
            v-for="item in baris"
            :key="item.id"
            class="p-3 transition-colors hover:bg-[var(--cf-awan)]"
            :class="!item.sudahDibaca && item.jenis !== 'uji' ? 'bg-[var(--ca-panel-bg-strong)]' : ''"
          >
            <button
              type="button"
              class="block w-full text-left"
              @click="bukaBaris(item)"
            >
              <div class="flex items-start justify-between gap-2">
                <span class="flex min-w-0 items-center gap-1.5 text-xs font-bold text-[var(--ca-text)]">
                  <span
                    v-if="!item.sudahDibaca && item.jenis !== 'uji'"
                    class="inline-block h-2 w-2 shrink-0 rounded-full bg-[var(--ca-emerald-text)]"
                    aria-hidden="true"
                  />
                  <span class="truncate">{{ item.judul }}</span>
                </span>
                <span class="shrink-0 whitespace-nowrap text-[0.6875rem] tabular-nums text-[var(--ca-subtle)]">
                  {{ waktuPendekWib(item.dibuatIso, bahasa) }}
                </span>
              </div>
              <p class="mt-1 break-words text-xs text-[var(--ca-muted)]">{{ item.isi }}</p>
            </button>

            <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <span :class="pillStatusPush(item.pushStatus)" class="!px-2 !py-0.5 text-[0.6875rem]">
                  {{ tcf(`notif.status.${kunciStatusPush(item.pushStatus, item.pushJalur)}`) }}
                </span>
                <span v-if="item.nominalKotorIdr > 0" class="text-[0.6875rem] font-semibold tabular-nums text-[var(--ca-text)]">
                  {{ rupiah(item.nominalKotorIdr) }}
                </span>
              </div>
              <NuxtLink
                v-if="item.userPembeli"
                :to="kePengguna(item.userPembeli)"
                class="text-[0.6875rem] font-semibold text-[var(--ca-info-text)] underline-offset-2 hover:underline"
                @click="tutup(false)"
              >
                {{ tcf('notif.bukaPengguna') }}
              </NuxtLink>
            </div>
            <p v-if="item.pushError && item.pushStatus === 'gagal'" class="mt-1 break-words text-[0.6875rem] text-[var(--ca-danger-text)]">
              {{ item.pushError }}
            </p>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cf-nav-ikon-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 38px;
  height: 38px;
  padding: 0 8px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--cf-tinta2);
  transition: color 0.15s;
}
.cf-nav-ikon-btn:hover {
  color: var(--cf-tinta);
}
.cf-ikon-polos {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  border: 0;
  background: transparent;
}
.cf-notif-lencana {
  position: absolute;
  top: 2px;
  right: 1px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--cf-galat);
  color: var(--cf-kartu);
  font-size: 0.625rem;
  font-weight: 800;
  line-height: 16px;
  text-align: center;
}
.cf-notif-popover {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  z-index: 45;
  width: min(92vw, 24rem);
  overflow: hidden;
  box-shadow: var(--cf-bayang-lapis);
}
.cf-notif-daftar {
  max-height: min(65vh, 24rem);
  overflow-y: auto;
  overscroll-behavior: contain;
}
</style>
