<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { uresFa } from '../api/kliens'
import type { CsaladfaOsszegzesDto } from '../api/tipusok'
import { escaperaBezar } from './escape'

// Új, üres családfa, amelyet a tulajdonosa személyenként épít fel
const props = defineProps<{ alapTulajdonos: string }>()
const emit = defineEmits<{ bezar: []; letrehozva: [osszegzes: CsaladfaOsszegzesDto] }>()

const nev = ref('')
const tulajdonos = ref(props.alapTulajdonos)
const kuldes = ref(false)
const hiba = ref<string | null>(null)
const nevMezo = ref<HTMLInputElement>()

async function kuld() {
  if (!nev.value.trim() || !tulajdonos.value.trim()) return
  kuldes.value = true
  hiba.value = null
  try {
    emit('letrehozva', await uresFa(nev.value.trim(), tulajdonos.value.trim()))
  } catch (e) {
    hiba.value = (e as Error).message
  } finally {
    kuldes.value = false
  }
}

onMounted(() => nevMezo.value?.focus())
escaperaBezar(() => emit('bezar'))
</script>

<template>
  <div class="modal-hatter" @click.self="emit('bezar')">
    <form class="parbeszed" role="dialog" aria-modal="true" aria-labelledby="uj-fa-cim" @submit.prevent="kuld">
      <header class="parbeszed-fejlec">
        <h2 id="uj-fa-cim">Új családfa</h2>
        <button type="button" class="gomb ikon bezaro" aria-label="Bezárás" @click="emit('bezar')">×</button>
      </header>
      <label class="mezo">
        <span>A családfa neve</span>
        <input ref="nevMezo" v-model="nev" type="text" maxlength="200" required />
      </label>
      <label class="mezo">
        <span>Tulajdonos (felhasználó)</span>
        <input v-model="tulajdonos" type="text" required />
      </label>
      <p class="halvany-szoveg">A fát csak a tulajdonosa szerkesztheti; a létrehozás után az ő nevében folytatod.</p>
      <p v-if="hiba" class="hiba-szoveg" role="alert">{{ hiba }}</p>
      <div class="gombsor jobbra">
        <button type="button" class="gomb" @click="emit('bezar')">Mégse</button>
        <button type="submit" class="gomb elsodleges" :disabled="!nev.trim() || !tulajdonos.trim() || kuldes">
          {{ kuldes ? 'Létrehozás…' : 'Létrehozás' }}
        </button>
      </div>
    </form>
  </div>
</template>
