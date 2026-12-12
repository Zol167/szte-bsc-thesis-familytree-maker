<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { CsaladfaGrafDto } from '../api/tipusok'
import { ALAP_BEALLITASOK, type Elrendezes } from '../elrendezes'
import { eltolas, illesztes, kozepre, nagyitasPontKorul, type Nezet } from '../utils/nagyitas'
import CsaladfaRajz from './CsaladfaRajz.vue'
import { RAJZ_MARGO } from './rajz'
import type { Kiemeles } from './tipusok'

// A rajz nézete: nagyítás (görgő, gombok, billentyűk), mozgatás (húzás), kiválasztás (kattintás),
// kiemelés (egérrel egy személy vagy egy család vonalai fölé), és egy személy középre hozása.
const props = withDefaults(
  defineProps<{
    graf: CsaladfaGrafDto
    elrendezes: Elrendezes
    szinek?: Map<number, number> | null
    kivalasztottId?: number | null
    tartosKiemeles?: Kiemeles | null // pl. a kiválasztott személy ősei
    kozepreKeres?: { szemelyId: number; sorszam: number } | null // új sorszám: középre hozás
  }>(),
  { szinek: null, kivalasztottId: null, tartosKiemeles: null, kozepreKeres: null },
)

const emit = defineEmits<{ kivalaszt: [szemelyId: number | null] }>()

const W = ALAP_BEALLITASOK.kartyaSzelesseg
const H = ALAP_BEALLITASOK.kartyaMagassag
const HUZAS_KUSZOB = 4 // ennyi képpont elmozdulás alatt kattintásnak számít

const tarolo = ref<HTMLDivElement>()
const meret = ref({ szelesseg: 0, magassag: 0 })
const nezet = ref<Nezet>({ skala: 1, x: 0, y: 0 })
const animalt = ref(false)
const folotte = ref<{ tipus: 'szemely' | 'csalad'; id: number } | null>(null)

const szemelyek = computed(() => new Map(props.graf.szemelyek.map((sz) => [sz.id, sz])))
const csaladok = computed(() => new Map(props.graf.csaladok.map((cs) => [cs.id, cs])))
const profilkepek = computed(() => new Map(props.graf.profilkepek.map((p) => [p.szemelyId, p])))
const helyek = computed(() => new Map(props.elrendezes.szemelyek.map((h) => [h.id, h])))
const rajzSzelesseg = computed(() => props.elrendezes.szelesseg + 2 * RAJZ_MARGO)
const rajzMagassag = computed(() => props.elrendezes.magassag + 2 * RAJZ_MARGO)

// Egér alatti kiemelés: egy személy összes családja, illetve egy család tagjai; különben a tartós kiemelés
const kiemeles = computed<Kiemeles | null>(() => {
  const f = folotte.value
  if (!f) return props.tartosKiemeles
  const erintett =
    f.tipus === 'csalad'
      ? [csaladok.value.get(f.id)].filter((cs) => cs !== undefined)
      : props.graf.csaladok.filter((cs) => cs.szuloIdk.includes(f.id) || cs.gyermekIdk.includes(f.id))
  const tagok = new Set(erintett.flatMap((cs) => [...cs.szuloIdk, ...cs.gyermekIdk]))
  if (f.tipus === 'szemely') tagok.add(f.id)
  return { szemelyek: tagok, csaladok: new Set(erintett.map((cs) => cs.id)) }
})

let animacioIdozito: ReturnType<typeof setTimeout> | undefined
function beallit(uj: Nezet, animalva = false) {
  animalt.value = animalva
  nezet.value = uj
  clearTimeout(animacioIdozito)
  if (animalva) animacioIdozito = setTimeout(() => (animalt.value = false), 400)
}

function illeszt(animalva = true) {
  beallit(illesztes(rajzSzelesseg.value, rajzMagassag.value, meret.value.szelesseg, meret.value.magassag), animalva)
}

function nagyit(szorzo: number) {
  beallit(nagyitasPontKorul(nezet.value, szorzo, meret.value.szelesseg / 2, meret.value.magassag / 2), true)
}

function termeszetesMeret() {
  // 100%-os nagyítás a nézet közepén lévő rajzpont körül
  nagyit(1 / nezet.value.skala)
}

function szemelyKozepre(szemelyId: number) {
  const h = helyek.value.get(szemelyId)
  if (!h) return
  const skala = Math.max(nezet.value.skala, 0.75) // olvasható méretre nagyít
  beallit(
    kozepre(
      { ...nezet.value, skala },
      h.x + W / 2 + RAJZ_MARGO,
      h.y + H / 2 + RAJZ_MARGO,
      meret.value.szelesseg,
      meret.value.magassag,
    ),
    true,
  )
}

// --- események ---

function gorgetes(e: WheelEvent) {
  const r = tarolo.value!.getBoundingClientRect()
  const lepes = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY // Firefox sorokban mér
  beallit(nagyitasPontKorul(nezet.value, Math.exp(-lepes * 0.0015), e.clientX - r.left, e.clientY - r.top))
}

let huzas: { kezdX: number; kezdY: number; nezet: Nezet; mozdult: boolean; celpont: EventTarget | null } | null =
  null

function lenyomas(e: PointerEvent) {
  if (e.button !== 0) return
  // a célpontot most jegyezzük meg: a pointer capture után az események már a tárolóhoz érkeznek
  huzas = { kezdX: e.clientX, kezdY: e.clientY, nezet: nezet.value, mozdult: false, celpont: e.target }
  ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
}

function mozgas(e: PointerEvent) {
  if (!huzas) {
    // csak az elem váltásakor: minden egérmozgásra egy új objektum a kiemelést és a teljes rajzot
    // újraszámoltatná (egy 3000 fős fán ez akadozó egérmozgást okozott)
    const uj = folottiElem(e.target)
    if (uj?.tipus !== folotte.value?.tipus || uj?.id !== folotte.value?.id) folotte.value = uj
    return
  }
  const dx = e.clientX - huzas.kezdX
  const dy = e.clientY - huzas.kezdY
  if (!huzas.mozdult && Math.hypot(dx, dy) < HUZAS_KUSZOB) return
  huzas.mozdult = true
  folotte.value = null
  beallit(eltolas(huzas.nezet, dx, dy))
}

function felengedes() {
  if (huzas && !huzas.mozdult) emit('kivalaszt', szemelyIdCelpontbol(huzas.celpont))
  huzas = null
}

function billentyu(e: KeyboardEvent) {
  const kartyaId = szemelyIdCelpontbol(e.target)
  if ((e.key === 'Enter' || e.key === ' ') && kartyaId !== null) {
    e.preventDefault()
    emit('kivalaszt', kartyaId)
    return
  }
  const lepes = 80
  const muveletek: Record<string, () => void> = {
    '+': () => nagyit(1.25),
    '=': () => nagyit(1.25),
    '-': () => nagyit(0.8),
    '0': () => illeszt(),
    ArrowLeft: () => beallit(eltolas(nezet.value, lepes, 0), true),
    ArrowRight: () => beallit(eltolas(nezet.value, -lepes, 0), true),
    ArrowUp: () => beallit(eltolas(nezet.value, 0, lepes), true),
    ArrowDown: () => beallit(eltolas(nezet.value, 0, -lepes), true),
    Escape: () => emit('kivalaszt', null),
  }
  if (muveletek[e.key]) {
    e.preventDefault()
    muveletek[e.key]()
  }
}

function szemelyIdCelpontbol(celpont: EventTarget | null): number | null {
  const id = (celpont as Element | null)?.closest?.('[data-szemely-id]')?.getAttribute('data-szemely-id')
  return id ? Number(id) : null
}

function folottiElem(celpont: EventTarget | null): { tipus: 'szemely' | 'csalad'; id: number } | null {
  const szemelyId = szemelyIdCelpontbol(celpont)
  if (szemelyId !== null) return { tipus: 'szemely', id: szemelyId }
  const csaladId = (celpont as Element | null)?.closest?.('[data-csalad-id]')?.getAttribute('data-csalad-id')
  return csaladId ? { tipus: 'csalad', id: Number(csaladId) } : null
}

// --- életciklus ---

let meretFigyelo: ResizeObserver | undefined
onMounted(() => {
  const frissit = () => {
    const r = tarolo.value!.getBoundingClientRect()
    const elso = meret.value.szelesseg === 0
    meret.value = { szelesseg: r.width, magassag: r.height }
    if (elso && r.width > 0) {
      illeszt(false)
      if (props.kozepreKeres) szemelyKozepre(props.kozepreKeres.szemelyId)
    }
  }
  frissit()
  if (typeof ResizeObserver !== 'undefined') {
    meretFigyelo = new ResizeObserver(frissit)
    meretFigyelo.observe(tarolo.value!)
  }
})
onBeforeUnmount(() => {
  meretFigyelo?.disconnect()
  clearTimeout(animacioIdozito)
})

// új fa: az egész fa a nézetbe (ugyanannak a fának az újratöltése, pl. profilkép-változás, nem mozdít)
watch(
  () => props.graf.id,
  () => illeszt(false),
)
watch(
  () => props.kozepreKeres?.sorszam,
  () => {
    if (props.kozepreKeres) szemelyKozepre(props.kozepreKeres.szemelyId)
  },
)

defineExpose({ illeszt, nagyit, szemelyKozepre, nezet })
</script>

<template>
  <div
    ref="tarolo"
    class="csaladfa-nezet"
    tabindex="0"
    aria-label="Családfa. Görgővel vagy a plusz és mínusz billentyűvel nagyítható, húzással vagy a nyilakkal mozgatható."
    @wheel.prevent="gorgetes"
    @pointerdown="lenyomas"
    @pointermove="mozgas"
    @pointerup="felengedes"
    @pointercancel="felengedes"
    @pointerleave="folotte = null"
    @keydown="billentyu"
  >
    <svg class="nezet-svg" width="100%" height="100%" role="img" aria-label="Családfa rajza">
      <g
        class="nezet-reteg"
        :class="{ animalt }"
        :style="{ transform: `translate(${nezet.x}px, ${nezet.y}px) scale(${nezet.skala})` }"
      >
        <CsaladfaRajz
          :elrendezes="elrendezes"
          :szemelyek="szemelyek"
          :csaladok="csaladok"
          :profilkepek="profilkepek"
          :szinek="szinek"
          :kivalasztott-id="kivalasztottId"
          :kiemelt-szemelyek="kiemeles?.szemelyek ?? null"
          :kiemelt-csaladok="kiemeles?.csaladok ?? null"
        />
      </g>
    </svg>

    <div class="eszkoztar" @pointerdown.stop>
      <button type="button" class="gomb ikon" title="Nagyítás (+)" aria-label="Nagyítás" @click="nagyit(1.25)">+</button>
      <span class="nagyitas-merteke" aria-live="polite">{{ Math.round(nezet.skala * 100) }}%</span>
      <button type="button" class="gomb ikon" title="Kicsinyítés (−)" aria-label="Kicsinyítés" @click="nagyit(0.8)">−</button>
      <button type="button" class="gomb" title="Az egész fa a nézetbe (0)" @click="illeszt()">Igazítás</button>
      <button type="button" class="gomb" title="Természetes méret" @click="termeszetesMeret">100%</button>
    </div>
    <p class="sugo">Görgő: nagyítás · Húzás: mozgatás · Kattintás: részletek</p>
  </div>
</template>
