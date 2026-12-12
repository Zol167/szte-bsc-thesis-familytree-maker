<script setup lang="ts">
import { ref } from 'vue'
import { szemelyLetrehozasa, szemelyModositasa } from '../api/kliens'
import type { SzemelyDto } from '../api/tipusok'
import { teljesNev } from '../utils/formazas'
import { keresUrlapbol, uresUrlap, urlapHiba, urlapSzemelybol } from '../utils/szemelyUrlap'
import { escaperaBezar } from './escape'
import SzemelyMezok from './SzemelyMezok.vue'

// Új személy felvétele a fába (még kapcsolatok nélkül), vagy egy személy adatainak szerkesztése
const props = defineProps<{
  faId: number
  szemely?: SzemelyDto | null // ha meg van adva: szerkesztés
}>()
const emit = defineEmits<{ bezar: []; mentve: [szemely: SzemelyDto] }>()

const urlap = ref(props.szemely ? urlapSzemelybol(props.szemely) : uresUrlap())
const kuldes = ref(false)
const hiba = ref<string | null>(null)

async function kuld() {
  hiba.value = urlapHiba(urlap.value)
  if (hiba.value) return
  kuldes.value = true
  try {
    const keres = keresUrlapbol(urlap.value)
    const mentett = props.szemely
      ? await szemelyModositasa(props.szemely.id, keres)
      : await szemelyLetrehozasa(props.faId, keres)
    emit('mentve', mentett)
  } catch (e) {
    hiba.value = (e as Error).message
  } finally {
    kuldes.value = false
  }
}

escaperaBezar(() => emit('bezar'))
</script>

<template>
  <div class="modal-hatter" @click.self="emit('bezar')">
    <form class="parbeszed" role="dialog" aria-modal="true" aria-labelledby="szemely-urlap-cim" novalidate @submit.prevent="kuld">
      <header class="parbeszed-fejlec">
        <h2 id="szemely-urlap-cim">{{ szemely ? `${teljesNev(szemely)} adatai` : 'Új személy' }}</h2>
        <button type="button" class="gomb ikon bezaro" aria-label="Bezárás" @click="emit('bezar')">×</button>
      </header>
      <SzemelyMezok v-model="urlap" fokusz />
      <p v-if="!szemely" class="halvany-szoveg">
        A szüleit, a házastársát és a gyermekeit a mentés után, a személy részleteinél lehet megadni.
      </p>
      <p v-if="hiba" class="hiba-szoveg" role="alert">{{ hiba }}</p>
      <div class="gombsor jobbra">
        <button type="button" class="gomb" @click="emit('bezar')">Mégse</button>
        <button type="submit" class="gomb elsodleges" :disabled="kuldes">{{ kuldes ? 'Mentés…' : 'Mentés' }}</button>
      </div>
    </form>
  </div>
</template>
