<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  csaladfaGraf,
  csaladfakListaja,
  csaladfaTorles,
  egyezesek,
  egyezesOlvasott,
  mindOlvasott,
} from './api/kliens'
import type { CsaladfaGrafDto, CsaladfaOsszegzesDto, EgyezesListaDto } from './api/tipusok'
import CsaladfaNezet from './components/CsaladfaNezet.vue'
import ErtesitesekMenu from './components/ErtesitesekMenu.vue'
import GedcomFeltoltes from './components/GedcomFeltoltes.vue'
import KepekNezet from './components/KepekNezet.vue'
import SzemelyKereso from './components/SzemelyKereso.vue'
import SzemelyPanel from './components/SzemelyPanel.vue'
import type { Kiemeles, KiemelesMod } from './components/tipusok'
import { csaladSzinezes, elrendezes } from './elrendezes'
import { gedcomSorrend } from './utils/formazas'
import { leszarmazottak, osok, osszekotoCsaladok } from './utils/rokonsag'

type Lap = 'fa' | 'fotok'
const FELHASZNALO_KULCS = 'csaladfa.felhasznalo'
const ERTESITES_FRISSITES_MS = 60_000

const fak = ref<CsaladfaOsszegzesDto[]>([])
const valasztottId = ref<number | null>(null)
const graf = ref<CsaladfaGrafDto | null>(null)
const betoltes = ref(false)
const hiba = ref<string | null>(null)
const lap = ref<Lap>('fa')
const szinesVonalak = ref(true)
const kivalasztottId = ref<number | null>(null)
const kiemelesMod = ref<KiemelesMod>(null)
const kozepreKeres = ref<{ szemelyId: number; sorszam: number } | null>(null)
const nyitandoKepId = ref<number | null>(null)
const gedcomNyitva = ref(false)
const torlesMegerosites = ref(false)
const felhasznalo = ref(betoltottFelhasznalo())
const egyezesLista = ref<EgyezesListaDto | null>(null)
let fuggoKijeloles: number | null = null // másik fára váltáskor a betöltés után kiválasztandó személy

// --- származtatott adatok ---

// Az elrendezés a böngészőben fut; a GEDCOM-beli sorrend miatt független a backend sorrendjétől
const eredmeny = computed(() => {
  if (!graf.value) return null
  const bemenet = {
    szemelyek: [...graf.value.szemelyek].sort(gedcomSorrend),
    csaladok: [...graf.value.csaladok].sort(gedcomSorrend),
  }
  const kezdet = performance.now()
  const kesz = elrendezes(bemenet)
  return { elrendezes: kesz, ido: performance.now() - kezdet }
})

const szinek = computed(() =>
  eredmeny.value && graf.value && szinesVonalak.value
    ? csaladSzinezes(eredmeny.value.elrendezes.vonalak, graf.value.csaladok)
    : null,
)

const kivalasztottSzemely = computed(() => graf.value?.szemelyek.find((sz) => sz.id === kivalasztottId.value) ?? null)
const kivalasztottProfilkep = computed(() => graf.value?.profilkepek.find((p) => p.szemelyId === kivalasztottId.value))

const tartosKiemeles = computed<Kiemeles | null>(() => {
  if (!graf.value || kivalasztottId.value === null || kiemelesMod.value === null) return null
  const rokonok = (kiemelesMod.value === 'osok' ? osok : leszarmazottak)(graf.value.csaladok, kivalasztottId.value)
  const szemelyek = new Set([kivalasztottId.value, ...rokonok])
  return { szemelyek, csaladok: osszekotoCsaladok(graf.value.csaladok, szemelyek) }
})

const panelEgyezesek = computed(
  () => egyezesLista.value?.egyezesek.filter((e) => e.sajatSzemely.id === kivalasztottId.value) ?? [],
)

const felhasznalok = computed(() => [...new Set([felhasznalo.value, ...fak.value.map((f) => f.tulajdonos)])].filter(Boolean))

// --- betöltés ---

async function fakBetoltese() {
  fak.value = await csaladfakListaja()
}

async function grafBetoltese(id: number) {
  betoltes.value = true
  hiba.value = null
  try {
    graf.value = await csaladfaGraf(id)
  } catch (e) {
    hiba.value = (e as Error).message
  } finally {
    betoltes.value = false
  }
}

// a profilképek változása után: a kiválasztás és a nézet megmarad
async function grafFrissitese() {
  if (valasztottId.value === null) return
  try {
    graf.value = await csaladfaGraf(valasztottId.value)
  } catch (e) {
    hiba.value = (e as Error).message
  }
}

async function egyezesekFrissitese() {
  if (!felhasznalo.value.trim()) {
    egyezesLista.value = null
    return
  }
  try {
    egyezesLista.value = await egyezesek(felhasznalo.value.trim())
  } catch {
    // az értesítések hibája ne akassza meg a fa használatát
  }
}

watch(valasztottId, async (id) => {
  graf.value = null
  kivalasztottId.value = null
  kiemelesMod.value = null
  torlesMegerosites.value = false
  if (id == null) return
  await grafBetoltese(id)
  const betoltott = graf.value as CsaladfaGrafDto | null // a fenti null-ra állítás után a TS szűkítése elavult
  if (fuggoKijeloles !== null && betoltott?.szemelyek.some((sz) => sz.id === fuggoKijeloles)) {
    szemelyKivalasztas(fuggoKijeloles)
    kozepre(fuggoKijeloles)
  }
  fuggoKijeloles = null
})

watch(felhasznalo, (nev) => {
  try {
    localStorage.setItem(FELHASZNALO_KULCS, nev)
  } catch {
    // privát böngészés: csak erre a munkamenetre jegyezzük meg
  }
  egyezesekFrissitese()
})

// A nézet állapota az URL-ben (?fa=&szemely=&lap=), így egy fa, személy vagy a fotók linkelhető
watch([valasztottId, kivalasztottId, lap], () => {
  const url = new URL(window.location.href)
  const beallit = (kulcs: string, ertek: string | null) =>
    ertek === null ? url.searchParams.delete(kulcs) : url.searchParams.set(kulcs, ertek)
  beallit('fa', valasztottId.value === null ? null : String(valasztottId.value))
  beallit('szemely', kivalasztottId.value === null ? null : String(kivalasztottId.value))
  beallit('lap', lap.value === 'fa' ? null : lap.value)
  window.history.replaceState(null, '', url)
})

let ertesitesIdozito: ReturnType<typeof setInterval> | undefined
onMounted(async () => {
  const parameterek = new URLSearchParams(window.location.search)
  if (parameterek.get('lap') === 'fotok') lap.value = 'fotok'
  const kertKep = Number(parameterek.get('kep'))
  if (kertKep) nyitandoKepId.value = kertKep // egy fotó közvetlen linkje: ?lap=fotok&kep=<id>
  const kertSzemely = Number(parameterek.get('szemely'))
  try {
    await fakBetoltese()
    const kertFa = Number(parameterek.get('fa'))
    if (kertSzemely) fuggoKijeloles = kertSzemely
    valasztottId.value = fak.value.find((fa) => fa.id === kertFa)?.id ?? fak.value[0]?.id ?? null
    if (!felhasznalo.value && fak.value[0]) felhasznalo.value = fak.value[0].tulajdonos
  } catch (e) {
    hiba.value = (e as Error).message
  }
  egyezesekFrissitese()
  ertesitesIdozito = setInterval(egyezesekFrissitese, ERTESITES_FRISSITES_MS)
})
onBeforeUnmount(() => clearInterval(ertesitesIdozito))

// --- műveletek ---

function betoltottFelhasznalo(): string {
  try {
    return localStorage.getItem(FELHASZNALO_KULCS) ?? ''
  } catch {
    return ''
  }
}

function szemelyKivalasztas(id: number | null) {
  if (id !== kivalasztottId.value) kiemelesMod.value = null
  kivalasztottId.value = id
}

let kozepreSorszam = 0
function kozepre(szemelyId: number) {
  kozepreKeres.value = { szemelyId, sorszam: ++kozepreSorszam }
}

// egy személy megnyitása a fán, akár egy másik családfában (pl. értesítésből)
function szemelyMegnyitas(faId: number, szemelyId: number) {
  lap.value = 'fa'
  if (faId === valasztottId.value) {
    szemelyKivalasztas(szemelyId)
    kozepre(szemelyId)
  } else {
    fuggoKijeloles = szemelyId
    valasztottId.value = faId
  }
}

function rokonMegnyitasa(szemelyId: number) {
  szemelyKivalasztas(szemelyId)
  kozepre(szemelyId)
}

function keresesiTalalat(szemelyId: number) {
  rokonMegnyitasa(szemelyId)
}

function fotoMegnyitasa(kepId: number) {
  nyitandoKepId.value = kepId
  lap.value = 'fotok'
}

async function olvasottnak(id: number) {
  await egyezesOlvasott(id, felhasznalo.value.trim()).catch(() => undefined)
  egyezesekFrissitese()
}

async function mindOlvasottnak() {
  await mindOlvasott(felhasznalo.value.trim()).catch(() => undefined)
  egyezesekFrissitese()
}

async function importalva(osszegzes: CsaladfaOsszegzesDto) {
  gedcomNyitva.value = false
  lap.value = 'fa'
  await fakBetoltese()
  valasztottId.value = osszegzes.id
  egyezesekFrissitese()
}

async function faTorlese() {
  if (valasztottId.value === null) return
  try {
    await csaladfaTorles(valasztottId.value)
    await fakBetoltese()
    valasztottId.value = fak.value[0]?.id ?? null
    egyezesekFrissitese()
  } catch (e) {
    hiba.value = (e as Error).message
  }
}
</script>

<template>
  <header class="fejlec">
    <div class="fejlec-sor">
      <h1>Családfa</h1>
      <label v-if="fak.length > 0" class="fa-valaszto">
        <span class="lathatatlan">Családfa kiválasztása</span>
        <select v-model="valasztottId">
          <option v-for="fa in fak" :key="fa.id" :value="fa.id">
            {{ fa.nev }} ({{ fa.tulajdonos }}) – {{ fa.szemelyDb }} személy
          </option>
        </select>
      </label>
      <nav v-if="graf" class="lapok" role="tablist" aria-label="Nézetek">
        <button type="button" role="tab" :aria-selected="lap === 'fa'" :class="{ aktiv: lap === 'fa' }" @click="lap = 'fa'">
          Családfa
        </button>
        <button type="button" role="tab" :aria-selected="lap === 'fotok'" :class="{ aktiv: lap === 'fotok' }" @click="lap = 'fotok'">
          Fotók
        </button>
      </nav>
      <div class="fejlec-jobb">
        <SzemelyKereso v-if="graf && lap === 'fa'" :szemelyek="graf.szemelyek" @valaszt="keresesiTalalat" />
        <button type="button" class="gomb" @click="gedcomNyitva = true">GEDCOM importálása</button>
        <label class="felhasznalo">
          <span>Felhasználó</span>
          <input v-model.lazy.trim="felhasznalo" list="felhasznalok" placeholder="név" size="10" />
          <datalist id="felhasznalok">
            <option v-for="f in felhasznalok" :key="f" :value="f" />
          </datalist>
        </label>
        <ErtesitesekMenu
          :lista="egyezesLista"
          @olvasott="olvasottnak"
          @mind-olvasott="mindOlvasottnak"
          @megnyitas="szemelyMegnyitas"
          @megnyilt="egyezesekFrissitese"
        />
      </div>
    </div>

    <div v-if="eredmeny && graf && lap === 'fa'" class="fejlec-sor masodlagos">
      <dl class="statisztika">
        <div><dt>Személyek</dt><dd>{{ graf.szemelyek.length }}</dd></div>
        <div><dt>Családok</dt><dd>{{ graf.csaladok.length }}</dd></div>
        <div><dt>Generációk</dt><dd>{{ eredmeny.elrendezes.generaciokSzama }}</dd></div>
        <div><dt>Keresztezések</dt><dd>{{ eredmeny.elrendezes.keresztezesek }}</dd></div>
        <div><dt>Elrendezés</dt><dd>{{ eredmeny.ido.toFixed(1) }} ms</dd></div>
      </dl>
      <label class="kapcsolo">
        <input v-model="szinesVonalak" type="checkbox" />
        <span>Színes családi vonalak</span>
      </label>
      <div class="fa-torles">
        <button v-if="!torlesMegerosites" type="button" class="gomb kicsi veszelyes" @click="torlesMegerosites = true">
          Fa törlése
        </button>
        <template v-else>
          <span>Biztosan törlöd a(z) „{{ graf.nev }}” fát a fotóival együtt?</span>
          <button type="button" class="gomb kicsi veszelyes" @click="faTorlese">Igen, törlöm</button>
          <button type="button" class="gomb kicsi" @click="torlesMegerosites = false">Mégse</button>
        </template>
      </div>
    </div>
  </header>

  <main class="tartalom">
    <p v-if="hiba" class="uzenet hiba-szoveg" role="alert">{{ hiba }}</p>
    <p v-else-if="betoltes" class="uzenet">Betöltés…</p>
    <div v-else-if="fak.length === 0 && !graf" class="ures-allapot nagy">
      <p>Még nincs családfa.</p>
      <button type="button" class="gomb elsodleges" @click="gedcomNyitva = true">GEDCOM fájl importálása</button>
    </div>
    <template v-else-if="graf && eredmeny">
      <ul v-if="eredmeny.elrendezes.figyelmeztetesek.length > 0" class="uzenet figyelmeztetes">
        <li v-for="(f, i) in eredmeny.elrendezes.figyelmeztetesek" :key="i">{{ f }}</li>
      </ul>
      <div v-if="lap === 'fa'" class="fa-terulet">
        <CsaladfaNezet
          :graf="graf"
          :elrendezes="eredmeny.elrendezes"
          :szinek="szinek"
          :kivalasztott-id="kivalasztottId"
          :tartos-kiemeles="tartosKiemeles"
          :kozepre-keres="kozepreKeres"
          @kivalaszt="szemelyKivalasztas"
        />
        <SzemelyPanel
          v-if="kivalasztottSzemely"
          :szemely="kivalasztottSzemely"
          :graf="graf"
          :profilkep="kivalasztottProfilkep"
          :egyezesek="panelEgyezesek"
          :kiemeles-mod="kiemelesMod"
          @bezar="szemelyKivalasztas(null)"
          @kivalaszt="rokonMegnyitasa"
          @kiemeles="kiemelesMod = $event"
          @kep-megnyitas="fotoMegnyitasa"
          @profilkep-valtozott="grafFrissitese"
          @fa-megnyitas="szemelyMegnyitas"
        />
      </div>
      <KepekNezet
        v-else
        :graf="graf"
        :nyitando-kep-id="nyitandoKepId"
        @graf-valtozott="grafFrissitese"
        @szemely-megnyitas="(id) => szemelyMegnyitas(graf!.id, id)"
        @kep-bezarva="nyitandoKepId = null"
      />
    </template>
  </main>

  <GedcomFeltoltes
    v-if="gedcomNyitva"
    :alap-tulajdonos="felhasznalo || 'demo'"
    @bezar="gedcomNyitva = false"
    @importalva="importalva"
  />
</template>
