<script setup lang="ts">
import { computed, ref } from 'vue'
import type { SzemelyDto } from '../api/tipusok'
import { eletEvek, teljesNev } from '../utils/formazas'
import { szemelyKereses } from '../utils/kereses'

// Egy személy kiválasztása a fából névkereséssel; a kizárt személyek nem jelennek meg
const props = withDefaults(
  defineProps<{
    szemelyek: SzemelyDto[]
    kizartak?: Set<number>
    cimke?: string
  }>(),
  { kizartak: () => new Set<number>(), cimke: 'Személy' },
)
const valasztott = defineModel<number | null>({ required: true })

const MAX_TALALAT = 200
const kereses = ref('')

const jeloltek = computed(() => {
  const szabad = props.szemelyek.filter((sz) => !props.kizartak.has(sz.id))
  if (kereses.value.trim()) return szemelyKereses(szabad, kereses.value, MAX_TALALAT)
  return [...szabad].sort((a, b) => teljesNev(a).localeCompare(teljesNev(b), 'hu')).slice(0, MAX_TALALAT)
})

function felirat(sz: SzemelyDto): string {
  const evek = eletEvek(sz)
  return evek ? `${teljesNev(sz)} (${evek})` : teljesNev(sz)
}
</script>

<template>
  <div class="szemely-valaszto">
    <label class="mezo">
      <span>{{ cimke }}</span>
      <input v-model="kereses" type="search" placeholder="Keresés név szerint" autocomplete="off" />
    </label>
    <select v-model="valasztott" size="6" :aria-label="`${cimke}: találatok`">
      <option v-for="sz in jeloltek" :key="sz.id" :value="sz.id">{{ felirat(sz) }}</option>
    </select>
    <p v-if="jeloltek.length === 0" class="halvany-szoveg">Nincs választható személy.</p>
  </div>
</template>
