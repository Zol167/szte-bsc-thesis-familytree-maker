<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { gedcomImport } from '../api/kliens'
import type { CsaladfaOsszegzesDto } from '../api/tipusok'

// GEDCOM fájl importálása új családfaként (fájlválasztóval vagy behúzással)
const props = defineProps<{ alapTulajdonos: string }>()
const emit = defineEmits<{ bezar: []; importalva: [osszegzes: CsaladfaOsszegzesDto] }>()

const fajl = ref<File | null>(null)
const nev = ref('')
const tulajdonos = ref(props.alapTulajdonos)
const kuldes = ref(false)
const hiba = ref<string | null>(null)
const eredmeny = ref<CsaladfaOsszegzesDto | null>(null)
const huzasFolotte = ref(false)

function fajlBeallitasa(uj: File | null) {
  fajl.value = uj
  eredmeny.value = null
  hiba.value = null
  // a fa neve alapértelmezésben a fájlnév kiterjesztés nélkül
  if (uj && !nev.value.trim()) nev.value = uj.name.replace(/\.ged$/i, '')
}

function fajlKivalasztva(e: Event) {
  fajlBeallitasa((e.target as HTMLInputElement).files?.[0] ?? null)
}

function behuzas(e: DragEvent) {
  huzasFolotte.value = false
  fajlBeallitasa(e.dataTransfer?.files?.[0] ?? null)
}

async function kuld() {
  if (!fajl.value || !nev.value.trim() || !tulajdonos.value.trim()) return
  kuldes.value = true
  hiba.value = null
  try {
    eredmeny.value = await gedcomImport(fajl.value, nev.value.trim(), tulajdonos.value.trim())
  } catch (e) {
    hiba.value = (e as Error).message
  } finally {
    kuldes.value = false
  }
}

function billentyu(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('bezar')
}
onMounted(() => document.addEventListener('keydown', billentyu))
onBeforeUnmount(() => document.removeEventListener('keydown', billentyu))
</script>

<template>
  <div class="modal-hatter" @click.self="emit('bezar')">
    <div class="parbeszed" role="dialog" aria-modal="true" aria-labelledby="gedcom-cim">
      <header class="parbeszed-fejlec">
        <h2 id="gedcom-cim">GEDCOM fájl importálása</h2>
        <button type="button" class="gomb ikon bezaro" aria-label="Bezárás" @click="emit('bezar')">×</button>
      </header>

      <template v-if="!eredmeny">
        <form @submit.prevent="kuld">
          <label
            class="behuzo-mezo"
            :class="{ folotte: huzasFolotte }"
            @dragover.prevent="huzasFolotte = true"
            @dragleave="huzasFolotte = false"
            @drop.prevent="behuzas"
          >
            <input type="file" accept=".ged,.gedcom" class="rejtett-fajlvalaszto" @change="fajlKivalasztva" />
            <strong>{{ fajl ? fajl.name : 'Válassz egy .ged fájlt' }}</strong>
            <span class="halvany-szoveg">{{ fajl ? `${(fajl.size / 1024).toFixed(0)} KB` : 'vagy húzd ide' }}</span>
          </label>
          <label class="mezo">
            <span>A családfa neve</span>
            <input v-model="nev" type="text" required />
          </label>
          <label class="mezo">
            <span>Tulajdonos (felhasználó)</span>
            <input v-model="tulajdonos" type="text" required />
          </label>
          <p v-if="hiba" class="hiba-szoveg" role="alert">{{ hiba }}</p>
          <div class="gombsor jobbra">
            <button type="button" class="gomb" @click="emit('bezar')">Mégse</button>
            <button type="submit" class="gomb elsodleges" :disabled="!fajl || !nev.trim() || !tulajdonos.trim() || kuldes">
              {{ kuldes ? 'Importálás…' : 'Importálás' }}
            </button>
          </div>
        </form>
      </template>

      <template v-else>
        <div class="eredmeny" role="status">
          <p><strong>{{ eredmeny.nev }}</strong> importálva.</p>
          <p>{{ eredmeny.szemelyDb }} személy, {{ eredmeny.csaladDb }} család.</p>
          <p v-if="eredmeny.egyezesDb > 0">
            {{ eredmeny.egyezesDb }} lehetséges egyezést találtunk más felhasználók fáival – lásd az értesítéseket.
          </p>
          <p v-else class="halvany-szoveg">Más felhasználók fáival nem találtunk egyezést.</p>
          <p v-if="eredmeny.karakterkeszlet" class="halvany-szoveg">Karakterkódolás: {{ eredmeny.karakterkeszlet }}</p>
          <div v-if="eredmeny.figyelmeztetesek?.length" class="import-figyelmeztetesek">
            <p>A fájl hiányos vagy ellentmondásos részeit így kezeltük:</p>
            <ul>
              <li v-for="(f, i) in eredmeny.figyelmeztetesek" :key="i">{{ f }}</li>
            </ul>
          </div>
        </div>
        <div class="gombsor jobbra">
          <button type="button" class="gomb" @click="emit('bezar')">Bezárás</button>
          <button type="button" class="gomb elsodleges" @click="emit('importalva', eredmeny)">A fa megnyitása</button>
        </div>
      </template>
    </div>
  </div>
</template>
