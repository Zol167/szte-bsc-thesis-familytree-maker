<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { EgyezesDto, EgyezesListaDto } from '../api/tipusok'
import { teljesNev } from '../utils/formazas'

// Az ütközés-detektálás értesítései lenyíló ablakban. Az adatokat és a műveleteket a szülő kezeli,
// ez a komponens csak megjelenít és eseményeket küld.
defineProps<{ lista: EgyezesListaDto | null }>()
const emit = defineEmits<{
  olvasott: [egyezesId: number]
  mindOlvasott: []
  megnyitas: [faId: number, szemelyId: number]
  megnyilt: []
}>()

const nyitva = ref(false)
const gyoker = ref<HTMLElement>()

function valtas() {
  nyitva.value = !nyitva.value
  if (nyitva.value) emit('megnyilt')
}

function sajatMegnyitasa(e: EgyezesDto) {
  if (!e.olvasott) emit('olvasott', e.id)
  emit('megnyitas', e.sajatFaId, e.sajatSzemely.id)
  nyitva.value = false
}

function masikMegnyitasa(e: EgyezesDto) {
  if (!e.olvasott) emit('olvasott', e.id)
  emit('megnyitas', e.masikFaId, e.masikSzemely.id)
  nyitva.value = false
}

function idopont(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('hu-HU', { dateStyle: 'medium', timeStyle: 'short' })
}

// kattintás a menün kívül vagy Escape: bezárás
function kivulKattintas(e: MouseEvent) {
  if (nyitva.value && gyoker.value && !gyoker.value.contains(e.target as Node)) nyitva.value = false
}
function billentyu(e: KeyboardEvent) {
  if (e.key === 'Escape') nyitva.value = false
}
onMounted(() => {
  document.addEventListener('click', kivulKattintas)
  document.addEventListener('keydown', billentyu)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', kivulKattintas)
  document.removeEventListener('keydown', billentyu)
})
</script>

<template>
  <div ref="gyoker" class="ertesitesek">
    <button
      type="button"
      class="gomb ertesites-gomb"
      :aria-expanded="nyitva"
      aria-haspopup="true"
      :aria-label="`Értesítések, ${lista?.olvasatlanDb ?? 0} olvasatlan`"
      @click="valtas"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6zm0 18a2.5 2.5 0 0 0 2.4-2h-4.8A2.5 2.5 0 0 0 12 21z" fill="currentColor" />
      </svg>
      <span v-if="lista && lista.olvasatlanDb > 0" class="jelveny">{{ lista.olvasatlanDb }}</span>
    </button>

    <div v-if="nyitva" class="ertesites-panel" role="region" aria-label="Értesítések">
      <header class="ertesites-fejlec">
        <h2>Értesítések</h2>
        <button type="button" class="gomb kicsi" :disabled="!lista || lista.olvasatlanDb === 0" @click="emit('mindOlvasott')">
          Mind olvasott
        </button>
      </header>
      <p v-if="!lista || lista.egyezesek.length === 0" class="halvany-szoveg ures-allapot">
        Nincs értesítés. Ha egy másik felhasználó fájában is szerepel valamelyik családtagod, itt jelezzük.
      </p>
      <ul v-else class="ertesites-lista">
        <li v-for="e in lista.egyezesek" :key="e.id" :class="{ olvasatlan: !e.olvasott }">
          <button type="button" class="ertesites-tetel" @click="sajatMegnyitasa(e)">
            <span v-if="!e.olvasott" class="olvasatlan-pont" aria-label="olvasatlan" />
            <span>
              <strong>{{ teljesNev(e.sajatSzemely) }}</strong>
              <template v-if="e.sajatSzemely.szuletesiEv"> ({{ e.sajatSzemely.szuletesiEv }})</template>
              a te „{{ e.sajatFaNev }}” fádból <strong>{{ e.masikTulajdonos }}</strong> „{{ e.masikFaNev }}” fájában is szerepel.
              <span class="halvany-szoveg idopont">{{ idopont(e.letrehozva) }}</span>
            </span>
          </button>
          <button type="button" class="gomb kicsi" @click="masikMegnyitasa(e)">Másik fa</button>
        </li>
      </ul>
    </div>
  </div>
</template>
