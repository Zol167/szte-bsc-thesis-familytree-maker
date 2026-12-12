<script setup lang="ts">
import { computed, ref } from 'vue'
import { csaladLetrehozasa, csaladModositasa, szemelyLetrehozasa, szemelyTorlese } from '../api/kliens'
import type { CsaladfaGrafDto, SzemelyDto } from '../api/tipusok'
import { teljesNev } from '../utils/formazas'
import {
  celCsaladFelirat,
  celCsaladok,
  kapcsolatFelvetele,
  kizartSzemelyek,
  type KapcsolatTipus,
} from '../utils/kapcsolatMuveletek'
import { keresUrlapbol, uresUrlap, urlapHiba, type SzemelyUrlapAdat } from '../utils/szemelyUrlap'
import { escaperaBezar } from './escape'
import SzemelyMezok from './SzemelyMezok.vue'
import SzemelyValaszto from './SzemelyValaszto.vue'

// Szülő, házastárs vagy gyermek felvétele: új személyként, vagy a fa egy meglévő személyét választva.
// A kapcsolat egyetlen családművelet (új család vagy egy meglévő bővítése, lásd kapcsolatMuveletek.ts).
const props = defineProps<{
  tipus: KapcsolatTipus
  szemely: SzemelyDto
  graf: CsaladfaGrafDto
}>()
const emit = defineEmits<{ bezar: []; mentve: [rokonId: number] }>()

const CIMEK: Record<KapcsolatTipus, string> = {
  szulo: 'Szülő hozzáadása',
  hazastars: 'Házastárs hozzáadása',
  gyermek: 'Gyermek hozzáadása',
}
const VISZONYOK: Record<KapcsolatTipus, string> = {
  szulo: 'szülőjeként',
  hazastars: 'házastársaként',
  gyermek: 'gyermekeként',
}

const szemelyek = computed(() => new Map(props.graf.szemelyek.map((sz) => [sz.id, sz])))
const celok = computed(() => celCsaladok(props.tipus, props.graf.csaladok, props.szemely.id))
const kizartak = computed(() => kizartSzemelyek(props.tipus, props.graf.csaladok, props.szemely.id))

const mod = ref<'uj' | 'meglevo'>('uj')
const urlap = ref(uresUrlap(alapertekek()))
const valasztottId = ref<number | null>(null)
const celIndex = ref(0)
const hazassagDatum = ref('')
const kuldes = ref(false)
const hiba = ref<string | null>(null)

function nev(id: number): string {
  const sz = szemelyek.value.get(id)
  return sz ? teljesNev(sz) : 'Ismeretlen'
}

// Kényelmi alapértékek az új személynek: a házastárs és a második szülő neme a meglévőével ellentétes,
// a gyermek vezetékneve az apáé (a magyar névhasználat szerint), ennek híján a kiválasztott személyé
function alapertekek(): Partial<SzemelyUrlapAdat> {
  const ellentetes = (nem: string | null | undefined) => (nem === 'M' ? 'F' : nem === 'F' ? 'M' : 'U')
  const cel = celCsaladok(props.tipus, props.graf.csaladok, props.szemely.id)[0]?.csalad ?? null
  const szemelyAdat = (id: number) => props.graf.szemelyek.find((sz) => sz.id === id)
  if (props.tipus === 'hazastars') return { nem: ellentetes(props.szemely.nem) }
  if (props.tipus === 'szulo') {
    const masikSzulo = cel?.szuloIdk[0]
    return masikSzulo === undefined ? {} : { nem: ellentetes(szemelyAdat(masikSzulo)?.nem) }
  }
  const szulok = [...(cel?.szuloIdk ?? []), props.szemely.id].map(szemelyAdat)
  const apa = szulok.find((sz) => sz?.nem === 'M') ?? props.szemely
  return { vezeteknev: apa.vezeteknev ?? '' }
}

async function kuld() {
  hiba.value = mod.value === 'uj' ? urlapHiba(urlap.value) : valasztottId.value === null ? 'Válassz egy személyt a listából' : null
  if (hiba.value) return
  kuldes.value = true
  let ujSzemelyId: number | null = null
  try {
    let rokonId = valasztottId.value!
    if (mod.value === 'uj') {
      ujSzemelyId = (await szemelyLetrehozasa(props.graf.id, keresUrlapbol(urlap.value))).id
      rokonId = ujSzemelyId
    }
    const cel = celok.value[celIndex.value]?.csalad ?? null
    const datum = props.tipus === 'hazastars' ? hazassagDatum.value.trim() || null : null
    const muvelet = kapcsolatFelvetele(props.tipus, props.szemely.id, rokonId, cel, datum)
    if (muvelet.tipus === 'letrehozas') await csaladLetrehozasa(props.graf.id, muvelet.keres)
    else await csaladModositasa(muvelet.csaladId, muvelet.keres)
    emit('mentve', rokonId)
  } catch (e) {
    // ha a kapcsolat nem jött létre, az imént felvett személy ne maradjon kapcsolat nélkül a fában
    if (ujSzemelyId !== null) await szemelyTorlese(ujSzemelyId).catch(() => undefined)
    hiba.value = (e as Error).message
  } finally {
    kuldes.value = false
  }
}

escaperaBezar(() => emit('bezar'))
</script>

<template>
  <div class="modal-hatter" @click.self="emit('bezar')">
    <form class="parbeszed" role="dialog" aria-modal="true" aria-labelledby="kapcsolat-cim" novalidate @submit.prevent="kuld">
      <header class="parbeszed-fejlec">
        <div>
          <h2 id="kapcsolat-cim">{{ CIMEK[tipus] }}</h2>
          <p class="halvany-szoveg">{{ teljesNev(szemely) }} {{ VISZONYOK[tipus] }}</p>
        </div>
        <button type="button" class="gomb ikon bezaro" aria-label="Bezárás" @click="emit('bezar')">×</button>
      </header>

      <div class="valaszto-kapcsolo" role="radiogroup" aria-label="Ki legyen az új rokon?">
        <label class="kapcsolo"><input v-model="mod" type="radio" value="uj" /> <span>Új személy</span></label>
        <label class="kapcsolo"><input v-model="mod" type="radio" value="meglevo" /> <span>Meglévő személy a fából</span></label>
      </div>
      <SzemelyMezok v-if="mod === 'uj'" v-model="urlap" fokusz />
      <SzemelyValaszto v-else v-model="valasztottId" :szemelyek="graf.szemelyek" :kizartak="kizartak" cimke="Személy keresése" />

      <fieldset v-if="celok.length > 1" class="mezo-csoport">
        <legend>Melyik családba kerüljön?</legend>
        <label v-for="(cel, i) in celok" :key="cel.csalad?.id ?? 'uj'" class="kapcsolo">
          <input v-model="celIndex" type="radio" name="celcsalad" :value="i" />
          <span>{{ celCsaladFelirat(tipus, cel, szemely.id, nev) }}</span>
        </label>
      </fieldset>

      <label v-if="tipus === 'hazastars'" class="mezo">
        <span>A házasságkötés dátuma (nem kötelező)</span>
        <input v-model="hazassagDatum" type="text" maxlength="100" placeholder="pl. 1866" />
      </label>

      <p v-if="hiba" class="hiba-szoveg" role="alert">{{ hiba }}</p>
      <div class="gombsor jobbra">
        <button type="button" class="gomb" @click="emit('bezar')">Mégse</button>
        <button type="submit" class="gomb elsodleges" :disabled="kuldes">{{ kuldes ? 'Mentés…' : 'Hozzáadás' }}</button>
      </div>
    </form>
  </div>
</template>
