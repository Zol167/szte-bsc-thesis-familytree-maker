<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { kepCim, profilkepBeallitas, profilkepTorles, szemelyKepei } from '../api/kliens'
import type { CsaladfaGrafDto, EgyezesDto, KepDto, ProfilkepDto, SzemelyDto } from '../api/tipusok'
import { eletEvek, teljesNev } from '../utils/formazas'
import { profilkepKivagas } from '../utils/keret'
import { leszarmazottak, osok, rokonsag } from '../utils/rokonsag'
import type { KiemelesMod } from './tipusok'

const props = defineProps<{
  szemely: SzemelyDto
  graf: CsaladfaGrafDto
  profilkep?: ProfilkepDto
  egyezesek: EgyezesDto[] // a személyre vonatkozó lehetséges egyezések más felhasználók fáiban
  kiemelesMod: KiemelesMod
}>()

const emit = defineEmits<{
  bezar: []
  kivalaszt: [szemelyId: number]
  kiemeles: [mod: KiemelesMod]
  kepMegnyitas: [kepId: number]
  profilkepValtozott: []
  faMegnyitas: [faId: number, szemelyId: number]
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
        Még nincs megjelölve egyetlen fotón sem. A Fotók lapon lehet képet feltölteni és címkézni.
      </p>
      <ul v-else class="panel-kepek">
        <li v-for="kep in kepek" :key="kep.id">
          <button type="button" class="kep-elonezet" :aria-label="`Fotó megnyitása: ${kep.leiras ?? kep.eredetiNev ?? ''}`" @click="emit('kepMegnyitas', kep.id)">
            <img :src="kepCim(kep.url)" :alt="kep.leiras ?? kep.eredetiNev ?? 'Fotó'" loading="lazy" />
          </button>
          <button v-if="profilkep?.kepId !== kep.id" type="button" class="gomb kicsi" @click="profilkepnek(kep.id)">Profilkép</button>
          <span v-else class="cimke-jelveny">Profilkép</span>
        </li>
      </ul>
      <button v-if="profilkep" type="button" class="gomb kicsi" @click="profilkepEltavolitasa">Profilkép eltávolítása</button>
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
