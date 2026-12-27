<script setup lang="ts">
/**
 * Laci cepat Domi AI CashFlow Admin memakai elemen <dialog> top-layer native.
 *
 * - Dibuka lewat showModal(), memiliki overscroll-behavior: contain
 * - Tutup lewat Esc, tombol tutup, atau klik backdrop dengan pointer bounds check
 * - Meneruskan route.path aktif sebagai konteks halaman ke CashflowDomiAdminChat
 */
const props = defineProps<{
  show: boolean
  promptAwal?: string | null
}>()

const emit = defineEmits<{ close: [] }>()

const { tcf } = useCashflowI18n()
const route = useRoute()
const dialogRef = ref<HTMLDialogElement | null>(null)
const promptAktif = ref<string | null>(null)

const sinkronDialog = (buka: boolean) => {
  const el = dialogRef.value
  if (!el) return
  if (buka) {
    if (props.promptAwal) promptAktif.value = props.promptAwal
    if (!el.open) el.showModal()
  } else if (el.open) {
    el.close()
  }
}

watch(() => props.show, (buka) => {
  if (!import.meta.client) return
  nextTick(() => sinkronDialog(buka))
})

watch(() => props.promptAwal, (p) => {
  if (p) promptAktif.value = p
})

onMounted(() => {
  if (props.show) sinkronDialog(true)
})

const tutup = () => {
  emit('close')
}

const saatCancel = (e: Event) => {
  e.preventDefault()
  tutup()
}

/** Klik di luar kotak dialog (backdrop) menutup laci dengan pemeriksaan koordinat pointer. */
const saatKlikBackdrop = (e: MouseEvent) => {
  const el = dialogRef.value
  if (!el || e.target !== el) return
  const r = el.getBoundingClientRect()
  const diLuar = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
  if (diLuar) tutup()
}
</script>

<template>
  <dialog
    ref="dialogRef"
    class="cf-domi-dialog"
    :aria-label="tcf('asisten.judul')"
    data-uji="cf-domi-laci"
    @cancel="saatCancel"
    @click="saatKlikBackdrop"
  >
    <div v-if="show" class="cf-domi-laci-isi">
      <header class="flex items-start justify-between gap-3 border-b border-[color:var(--ca-border)] px-4 py-3.5">
        <div class="min-w-0">
          <h2 class="text-sm font-bold text-[var(--ca-text)]">{{ tcf('asisten.judul') }}</h2>
          <p class="mt-0.5 truncate text-xs text-[var(--ca-subtle)]">
            {{ tcf('asisten.konteksLabel')(route.path) }}
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <NuxtLink
            to="/console/cashflow/asisten"
            class="ca-btn-secondary !px-2.5 !py-1 text-xs"
            @click="tutup"
          >
            {{ tcf('asisten.bukaPenuh') }}
          </NuxtLink>
          <button
            type="button"
            class="cf-domi-tutup"
            :aria-label="tcf('asisten.tutupLaci')"
            data-uji="cf-domi-laci-tutup"
            @click="tutup"
          >
            <Icon name="lucide:x" class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div class="min-h-0 flex-1">
        <CashflowDomiAdminChat
          :konteks-halaman="route.path"
          :prompt-awal="promptAktif"
          ringkas
          @navigasi="tutup"
        />
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.cf-domi-dialog {
  margin: 0 0 0 auto;
  padding: 0;
  width: min(100vw, 34rem);
  max-width: 100vw;
  height: 100dvh;
  max-height: 100dvh;
  border: 0;
  border-left: 1px solid var(--cf-garis);
  background: var(--cf-kartu);
  color: var(--cf-tinta);
  box-shadow: var(--cf-bayang-lapis);
  overscroll-behavior: contain;
}
.cf-domi-dialog::backdrop {
  background: color-mix(in srgb, var(--cf-layar) 68%, transparent);
}
.cf-domi-laci-isi {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.cf-domi-tutup {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  border: 0;
  background: transparent;
  color: var(--cf-tinta2);
}
.cf-domi-tutup:hover {
  color: var(--cf-tinta);
}
</style>
