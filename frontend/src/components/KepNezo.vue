<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { cimkeTorles, cimkezes, kepCim, kepTorles, profilkepBeallitas } from '../api/kliens'
import type { CimkeDto, KepDto, Keret, SzemelyDto } from '../api/tipusok'
import { eletEvek, teljesNev } from '../utils/formazas'
import { szemelyKereses } from '../utils/kereses'
import { keretHuzasbol, keretStilus } from '../utils/keret'

// Egy fotó a címkekeretekkel. Új címke: keret húzása a képen, majd a személy kiválasztása.
// Meglévő címke: a keret újrarajzolása, profilképpé tétele, törlése, vagy a személy megnyitása a fán.
const props = defineProps<{
  kep: KepDto
  szemelyek: SzemelyDto[] // a fa személyei, közülük lehet címkézni
  szerkesztheto?: boolean // címkézés és törlés csak a fa tulajdonosának
}>()

const emit = defineEmits<{
  valtozott: [kep: KepDto]
  torolve: [kepId: number]
  bezar: []
  szemelyMegnyitas: [szemelyId: number]
  profilkepValtozott: []
}>()

const kepElem = ref<HTMLImageElement>()
const rajzolas = ref<{ ujraSzemelyId: number | null } | null>(null) // keret húzása folyamatban
const huzas = ref<{ x1: number; y1: number; x2: number; y2: number } | null>(null)
const ujKeret = ref<Keret | null>(null) // megrajzolt keret, a személy kiválasztására vár
const kivalasztottSzemelyId = ref<number | null>(null)
const kereses = ref('')
const valasztottUjSzemely = ref<number | null>(null)
const torlesMegerosites = ref(false)
const munka = ref(false)
const hiba = ref<string | null>(null)

const kivalasztottCimke = computed(() => props.kep.cimkek.find((c) => c.szemelyId === kivalasztottSzemelyId.value) ?? null)
const elonezetKeret = computed(() => {
  const h = huzas.value
  const kep = kepElem.value
  return h && kep ? keretHuzasbol(h.x1, h.y1, h.x2, h.y2, kep.clientWidth, kep.clientHeight) : null
})
// akit már megjelöltek ezen a fotón, annak a keretét az "újrarajzolás" helyezi át
const valaszthatoSzemelyek = computed(() => {
  const megjelolt = new Set(props.kep.cimkek.map((c) => c.szemelyId))
  const jeloltek = props.szemelyek.filter((sz) => !megjelolt.has(sz.id))
  return kereses.value.trim() ? szemelyKereses(jeloltek, kereses.value, 20) : jeloltek.slice(0, 200)
})

function cimkeNeve(c: CimkeDto): string {
  return teljesNev({ vezeteknev: c.vezeteknev, keresztnev: c.keresztnev })
}

function pont(e: PointerEvent): { x: number; y: number } {
  const r = kepElem.value!.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}

function huzasKezdete(e: PointerEvent) {
  if (!rajzolas.value || e.button !== 0) return
  e.preventDefault()
  const { x, y } = pont(e)
  huzas.value = { x1: x, y1: y, x2: x, y2: y }
  ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
}

function huzasKozben(e: PointerEvent) {
  if (!huzas.value) return
  const { x, y } = pont(e)
  huzas.value = { ...huzas.value, x2: x, y2: y }
}

async function huzasVege() {
  const keret = elonezetKeret.value
  huzas.value = null
  if (!keret || !rajzolas.value) return
  const ujraSzemelyId = rajzolas.value.ujraSzemelyId
  rajzolas.value = null
  if (ujraSzemelyId !== null) {
    await mentes(ujraSzemelyId, keret)
  } else {
    ujKeret.value = keret
    valasztottUjSzemely.value = null
    kereses.value = ''
  }
}

function ujCimke() {
  rajzolas.value = { ujraSzemelyId: null }
  ujKeret.value = null
  kivalasztottSzemelyId.value = null
}

function ujrarajzolas(szemelyId: number) {
  rajzolas.value = { ujraSzemelyId: szemelyId }
}

function megse() {
  rajzolas.value = null
  huzas.value = null
  ujKeret.value = null
}

async function muvelet(fn: () => Promise<void>) {
  munka.value = true
  hiba.value = null
  try {
    await fn()
  } catch (e) {
    hiba.value = (e as Error).message
  } finally {
    munka.value = false
  }
}

function mentes(szemelyId: number, keret: Keret) {
  return muvelet(async () => {
    const frissitett = await cimkezes(props.kep.id, szemelyId, keret)
    ujKeret.value = null
    kivalasztottSzemelyId.value = szemelyId
    emit('valtozott', frissitett)
  })
}

function ujCimkeMentese() {
  if (ujKeret.value && valasztottUjSzemely.value !== null) mentes(valasztottUjSzemely.value, ujKeret.value)
}

function cimkeTorlese(szemelyId: number) {
  return muvelet(async () => {
    await cimkeTorles(props.kep.id, szemelyId)
    kivalasztottSzemelyId.value = null
    emit('valtozott', { ...props.kep, cimkek: props.kep.cimkek.filter((c) => c.szemelyId !== szemelyId) })
    emit('profilkepValtozott') // ha a törölt címke profilkép volt, a fán is el kell tűnnie
  })
}

function profilkepnek(szemelyId: number) {
  return muvelet(async () => {
    await profilkepBeallitas(szemelyId, props.kep.id)
    emit('valtozott', {
      ...props.kep,
      cimkek: props.kep.cimkek.map((c) => (c.szemelyId === szemelyId ? { ...c, profilkep: true } : c)),
    })
    emit('profilkepValtozott')
  })
}

function fotoTorlese() {
  return muvelet(async () => {
    await kepTorles(props.kep.id)
    emit('torolve', props.kep.id)
  })
}

function billentyu(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  if (rajzolas.value || ujKeret.value) megse()
  else emit('bezar')
}
onMounted(() => document.addEventListener('keydown', billentyu))
onBeforeUnmount(() => document.removeEventListener('keydown', billentyu))
</script>

<template>
  <div class="kep-nezo">
    <div class="kep-nezo-fo">
      <div
        class="kep-tarolo"
        :class="{ rajzol: rajzolas }"
        @pointerdown="huzasKezdete"
        @pointermove="huzasKozben"
        @pointerup="huzasVege"
        @pointercancel="huzas = null"
      >
        <img ref="kepElem" :src="kepCim(kep.url)" :alt="kep.leiras ?? kep.eredetiNev ?? 'Fotó'" draggable="false" />
        <button
          v-for="c in kep.cimkek"
          :key="c.szemelyId"
          type="button"
          class="cimke-keret"
          :class="{ kivalasztott: c.szemelyId === kivalasztottSzemelyId, profil: c.profilkep }"
          :style="keretStilus(c)"
          :aria-label="`Címke: ${cimkeNeve(c)}`"
          @pointerdown.stop
          @click="kivalasztottSzemelyId = c.szemelyId"
        >
          <span class="cimke-nev">{{ cimkeNeve(c) }}</span>
        </button>
        <div v-if="elonezetKeret" class="cimke-keret elonezet" :style="keretStilus(elonezetKeret)" />
        <div v-if="ujKeret" class="cimke-keret elonezet" :style="keretStilus(ujKeret)" />
      </div>
      <p v-if="rajzolas" class="halvany-szoveg" role="status">
        Húzz egy keretet az arc köré a képen. <button type="button" class="gomb kicsi" @click="megse">Mégse</button>
      </p>
    </div>

    <div class="kep-nezo-oldal">
      <header class="kep-nezo-fejlec">
        <h2>{{ kep.leiras || kep.eredetiNev || 'Fotó' }}</h2>
        <button type="button" class="gomb ikon bezaro" aria-label="A fotó bezárása" @click="emit('bezar')">×</button>
      </header>
      <p v-if="hiba" class="hiba-szoveg" role="alert">{{ hiba }}</p>

      <button v-if="szerkesztheto" type="button" class="gomb elsodleges" :disabled="munka || !!rajzolas" @click="ujCimke">Új címke</button>

      <form v-if="ujKeret" class="uj-cimke" @submit.prevent="ujCimkeMentese">
        <label>
          <span>Ki van a keretben?</span>
          <input v-model="kereses" type="search" placeholder="Keresés név szerint" />
        </label>
        <select v-model="valasztottUjSzemely" size="6" aria-label="Személy kiválasztása">
          <option v-for="sz in valaszthatoSzemelyek" :key="sz.id" :value="sz.id">
            {{ teljesNev(sz) }}{{ eletEvek(sz) ? ` (${eletEvek(sz)})` : '' }}
          </option>
        </select>
        <div class="gombsor">
          <button type="submit" class="gomb elsodleges" :disabled="valasztottUjSzemely === null || munka">Mentés</button>
          <button type="button" class="gomb" @click="megse">Mégse</button>
        </div>
      </form>

      <section>
        <h3>Megjelölt személyek <span class="darab">{{ kep.cimkek.length }}</span></h3>
        <p v-if="kep.cimkek.length === 0" class="halvany-szoveg">Még senki sincs megjelölve ezen a fotón.</p>
        <ul class="cimke-lista">
          <li v-for="c in kep.cimkek" :key="c.szemelyId" :class="{ kivalasztott: c.szemelyId === kivalasztottSzemelyId }">
            <button type="button" class="rokon" @click="kivalasztottSzemelyId = c.szemelyId">
              <span class="rokon-nev">{{ cimkeNeve(c) }}</span>
              <span v-if="c.profilkep" class="cimke-jelveny">Profilkép</span>
            </button>
          </li>
        </ul>
      </section>

      <section v-if="kivalasztottCimke" class="cimke-muveletek">
        <h3>{{ cimkeNeve(kivalasztottCimke) }}</h3>
        <div class="gombsor oszlop">
          <template v-if="szerkesztheto">
            <button type="button" class="gomb" :disabled="munka" @click="ujrarajzolas(kivalasztottCimke.szemelyId)">Keret újrarajzolása</button>
            <button v-if="!kivalasztottCimke.profilkep" type="button" class="gomb" :disabled="munka" @click="profilkepnek(kivalasztottCimke.szemelyId)">Legyen ez a profilképe</button>
          </template>
          <button type="button" class="gomb" @click="emit('szemelyMegnyitas', kivalasztottCimke.szemelyId)">Megnyitás a fán</button>
          <button v-if="szerkesztheto" type="button" class="gomb veszelyes" :disabled="munka" @click="cimkeTorlese(kivalasztottCimke.szemelyId)">Címke törlése</button>
        </div>
      </section>

      <footer v-if="szerkesztheto" class="kep-nezo-lab">
        <template v-if="!torlesMegerosites">
          <button type="button" class="gomb veszelyes" @click="torlesMegerosites = true">Fotó törlése</button>
        </template>
        <template v-else>
          <span>Biztosan törlöd a fotót és a címkéit?</span>
          <button type="button" class="gomb veszelyes" :disabled="munka" @click="fotoTorlese">Igen, törlöm</button>
          <button type="button" class="gomb" @click="torlesMegerosites = false">Mégse</button>
        </template>
      </footer>
    </div>
  </div>
</template>
