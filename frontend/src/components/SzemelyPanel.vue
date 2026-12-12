<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { kepCim, profilkepBeallitas, profilkepTorles, szemelyKepei, szemelyTorlese } from '../api/kliens'
import type { CsaladfaGrafDto, EgyezesDto, KepDto, ProfilkepDto, SzemelyDto } from '../api/tipusok'
import { eletEvek, teljesNev } from '../utils/formazas'
import { nevLista, type KapcsolatTipus } from '../utils/kapcsolatMuveletek'
import { profilkepKivagas } from '../utils/keret'
import { leszarmazottak, osok, rokonsag } from '../utils/rokonsag'
import type { KiemelesMod } from './tipusok'

const props = defineProps<{
  szemely: SzemelyDto
  graf: CsaladfaGrafDto
  profilkep?: ProfilkepDto
  egyezesek: EgyezesDto[] // a személyre vonatkozó lehetséges egyezések más felhasználók fáiban
  kiemelesMod: KiemelesMod
  szerkesztheto?: boolean // a fa tulajdonosa nézi: szerkesztés, törlés, kapcsolatok, profilkép
}>()

const emit = defineEmits<{
  bezar: []
  kivalaszt: [szemelyId: number]
  kiemeles: [mod: KiemelesMod]
  kepMegnyitas: [kepId: number]
  profilkepValtozott: []
  faMegnyitas: [faId: number, szemelyId: number]
  szerkesztes: []
  torolve: []
  kapcsolatHozzaadas: [tipus: KapcsolatTipus]
  csaladSzerkesztes: [csaladId: number]
}>()

const szemelyek = computed(() => new Map(props.graf.szemelyek.map((sz) => [sz.id, sz])))
const r = computed(() => rokonsag(props.graf.csaladok, props.szemely.id))
const osokSzama = computed(() => osok(props.graf.csaladok, props.szemely.id).size)
const leszarmazottakSzama = computed(() => leszarmazottak(props.graf.csaladok, props.szemely.id).size)
const kivagas = computed(() => (props.profilkep ? profilkepKivagas(props.profilkep) : null))
const nemSzoveg = computed(() => ({ M: 'férfi', F: 'nő' })[props.szemely.nem ?? ''] ?? 'ismeretlen')

const csoportok = computed(() => [
  { cim: 'Szülők', idk: r.value.szulok, megjegyzes: () => '' },
  {
    cim: 'Házastársak',
    idk: r.value.hazastarsak.map((h) => h.id),
    megjegyzes: (id: number) => {
      const datum = r.value.hazastarsak.find((h) => h.id === id)?.hazassagDatum
      return datum ? `házasság: ${datum}` : ''
    },
  },
  { cim: 'Gyermekek', idk: r.value.gyermekek, megjegyzes: () => '' },
  { cim: 'Testvérek', idk: r.value.testverek, megjegyzes: () => '' },
])

// A személy családjai a szerkesztéshez: ahol gyermek (szülői család) és ahol szülő (saját család)
const csaladjai = computed(() => {
  const id = props.szemely.id
  const szuloi = props.graf.csaladok
    .filter((cs) => cs.gyermekIdk.includes(id))
    .map((cs) => ({
      csalad: cs,
      cim: 'Szülői család',
      leiras: cs.szuloIdk.length > 0 ? nevLista(cs.szuloIdk, nev) : 'a szülők nincsenek megadva',
    }))
  const sajat = props.graf.csaladok
    .filter((cs) => cs.szuloIdk.includes(id))
    .map((cs) => {
      const tars = cs.szuloIdk.find((p) => p !== id)
      return {
        csalad: cs,
        cim: tars === undefined ? 'Saját család (a másik szülő ismeretlen)' : `Házasság: ${nev(tars)}`,
        leiras: [`${cs.gyermekIdk.length} gyermek`, cs.hazassagDatum].filter(Boolean).join(' · '),
      }
    })
  return [...szuloi, ...sajat]
})

const torlesMegerosites = ref(false)
const torlesFolyamatban = ref(false)
const szerkesztesHiba = ref<string | null>(null)
watch(
  () => props.szemely.id,
  () => {
    torlesMegerosites.value = false
    szerkesztesHiba.value = null
  },
)

async function torles() {
  torlesFolyamatban.value = true
  szerkesztesHiba.value = null
  try {
    await szemelyTorlese(props.szemely.id)
    emit('torolve')
  } catch (e) {
    szerkesztesHiba.value = (e as Error).message
  } finally {
    torlesFolyamatban.value = false
  }
}

const kepek = ref<KepDto[]>([])
const kepekToltese = ref(false)
const hiba = ref<string | null>(null)

async function kepekBetoltese() {
  kepekToltese.value = true
  hiba.value = null
  try {
    kepek.value = await szemelyKepei(props.szemely.id)
  } catch (e) {
    hiba.value = (e as Error).message
  } finally {
    kepekToltese.value = false
  }
}
watch(() => props.szemely.id, kepekBetoltese, { immediate: true })

async function profilkepnek(kepId: number) {
  try {
    await profilkepBeallitas(props.szemely.id, kepId)
    emit('profilkepValtozott')
  } catch (e) {
    hiba.value = (e as Error).message
  }
}

async function profilkepEltavolitasa() {
  try {
    await profilkepTorles(props.szemely.id)
    emit('profilkepValtozott')
  } catch (e) {
    hiba.value = (e as Error).message
  }
}

function nev(id: number): string {
  const sz = szemelyek.value.get(id)
  return sz ? teljesNev(sz) : 'Ismeretlen'
}

function evek(id: number): string {
  const sz = szemelyek.value.get(id)
  return sz ? eletEvek(sz) : ''
}

function kiemelesValtas(mod: Exclude<KiemelesMod, null>) {
  emit('kiemeles', props.kiemelesMod === mod ? null : mod)
}
</script>

<template>
  <aside class="szemely-panel" aria-labelledby="panel-cim">
    <header class="panel-fejlec">
      <svg v-if="profilkep && kivagas" class="panel-profilkep" width="96" height="96" :viewBox="kivagas.viewBox" preserveAspectRatio="xMidYMid slice" role="img" :aria-label="`${teljesNev(szemely)} profilképe`">
        <image :href="kepCim(profilkep.url)" :width="kivagas.kepSzelesseg" :height="kivagas.kepMagassag" preserveAspectRatio="none" />
      </svg>
      <div>
        <h2 id="panel-cim">{{ teljesNev(szemely) }}</h2>
        <p class="halvany-szoveg">{{ eletEvek(szemely) }}</p>
      </div>
      <button type="button" class="gomb ikon bezaro" aria-label="A részletek bezárása" @click="emit('bezar')">×</button>
    </header>

    <div v-if="szerkesztheto" class="panel-muveletek">
      <div v-if="!torlesMegerosites" class="gombsor">
        <button type="button" class="gomb kicsi" @click="emit('szerkesztes')">Adatok szerkesztése</button>
        <button type="button" class="gomb kicsi veszelyes" @click="torlesMegerosites = true">Személy törlése</button>
      </div>
      <div v-else class="torles-megerosites" role="alert">
        <p>
          Biztosan törlöd {{ teljesNev(szemely) }} adatait? A családi kapcsolatai és a fotócímkéi is törlődnek;
          a csak vele alkotott családok megszűnnek.
        </p>
        <div class="gombsor">
          <button type="button" class="gomb kicsi veszelyes" :disabled="torlesFolyamatban" @click="torles">Igen, törlöm</button>
          <button type="button" class="gomb kicsi" @click="torlesMegerosites = false">Mégse</button>
        </div>
      </div>
      <p v-if="szerkesztesHiba" class="hiba-szoveg" role="alert">{{ szerkesztesHiba }}</p>
    </div>

    <dl class="adatok">
      <div v-if="szemely.szuletesiDatum"><dt>Született</dt><dd>{{ szemely.szuletesiDatum }}</dd></div>
      <div v-if="szemely.halalozasiDatum"><dt>Elhunyt</dt><dd>{{ szemely.halalozasiDatum }}</dd></div>
      <div><dt>Nem</dt><dd>{{ nemSzoveg }}</dd></div>
      <div v-if="szemely.gedcomId"><dt>GEDCOM azonosító</dt><dd>{{ szemely.gedcomId }}</dd></div>
    </dl>

    <section v-for="csoport in csoportok" :key="csoport.cim" class="panel-szakasz">
      <h3>{{ csoport.cim }} <span class="darab">{{ csoport.idk.length }}</span></h3>
      <p v-if="csoport.idk.length === 0" class="halvany-szoveg">Nincs adat</p>
      <ul v-else class="rokon-lista">
        <li v-for="id in csoport.idk" :key="id">
          <button type="button" class="rokon" @click="emit('kivalaszt', id)">
            <span class="rokon-nev">{{ nev(id) }}</span>
            <span class="halvany-szoveg">{{ [evek(id), csoport.megjegyzes(id)].filter(Boolean).join(' · ') }}</span>
          </button>
        </li>
      </ul>
    </section>

    <section v-if="szerkesztheto" class="panel-szakasz">
      <h3>Kapcsolatok szerkesztése</h3>
      <div class="gombsor">
        <button type="button" class="gomb kicsi" @click="emit('kapcsolatHozzaadas', 'szulo')">+ Szülő</button>
        <button type="button" class="gomb kicsi" @click="emit('kapcsolatHozzaadas', 'hazastars')">+ Házastárs</button>
        <button type="button" class="gomb kicsi" @click="emit('kapcsolatHozzaadas', 'gyermek')">+ Gyermek</button>
      </div>
      <ul v-if="csaladjai.length > 0" class="csalad-lista">
        <li v-for="c in csaladjai" :key="c.csalad.id">
          <span>
            <span class="rokon-nev">{{ c.cim }}</span>
            <span class="halvany-szoveg">{{ c.leiras }}</span>
          </span>
          <button type="button" class="gomb kicsi" :aria-label="`${c.cim} szerkesztése`" @click="emit('csaladSzerkesztes', c.csalad.id)">
            Szerkesztés
          </button>
        </li>
      </ul>
    </section>

    <section class="panel-szakasz">
      <h3>Kiemelés a fán</h3>
      <div class="gombsor">
        <button type="button" class="gomb" :class="{ aktiv: kiemelesMod === 'osok' }" :aria-pressed="kiemelesMod === 'osok'" :disabled="osokSzama === 0" @click="kiemelesValtas('osok')">
          Ősök ({{ osokSzama }})
        </button>
        <button type="button" class="gomb" :class="{ aktiv: kiemelesMod === 'leszarmazottak' }" :aria-pressed="kiemelesMod === 'leszarmazottak'" :disabled="leszarmazottakSzama === 0" @click="kiemelesValtas('leszarmazottak')">
          Leszármazottak ({{ leszarmazottakSzama }})
        </button>
      </div>
    </section>

    <section class="panel-szakasz">
      <h3>Fotók <span class="darab">{{ kepek.length }}</span></h3>
      <p v-if="hiba" class="hiba-szoveg">{{ hiba }}</p>
      <p v-else-if="kepekToltese" class="halvany-szoveg">Betöltés…</p>
      <p v-else-if="kepek.length === 0" class="halvany-szoveg">
        Még nincs megjelölve egyetlen fotón sem.<template v-if="szerkesztheto"> A Fotók lapon lehet képet feltölteni és címkézni.</template>
      </p>
      <ul v-else class="panel-kepek">
        <li v-for="kep in kepek" :key="kep.id">
          <button type="button" class="kep-elonezet" :aria-label="`Fotó megnyitása: ${kep.leiras ?? kep.eredetiNev ?? ''}`" @click="emit('kepMegnyitas', kep.id)">
            <img :src="kepCim(kep.url)" :alt="kep.leiras ?? kep.eredetiNev ?? 'Fotó'" loading="lazy" />
          </button>
          <span v-if="profilkep?.kepId === kep.id" class="cimke-jelveny">Profilkép</span>
          <button v-else-if="szerkesztheto" type="button" class="gomb kicsi" @click="profilkepnek(kep.id)">Profilkép</button>
        </li>
      </ul>
      <button v-if="profilkep && szerkesztheto" type="button" class="gomb kicsi" @click="profilkepEltavolitasa">Profilkép eltávolítása</button>
    </section>

    <section v-if="egyezesek.length > 0" class="panel-szakasz">
      <h3>Lehetséges egyezések <span class="darab">{{ egyezesek.length }}</span></h3>
      <ul class="egyezes-lista">
        <li v-for="e in egyezesek" :key="e.id">
          <span>Szerepel <strong>{{ e.masikTulajdonos }}</strong> „{{ e.masikFaNev }}” fájában is.</span>
          <button type="button" class="gomb kicsi" @click="emit('faMegnyitas', e.masikFaId, e.masikSzemely.id)">Megnyitás</button>
        </li>
      </ul>
    </section>
  </aside>
</template>
