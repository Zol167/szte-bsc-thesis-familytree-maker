<script setup lang="ts">
import { computed, ref } from 'vue'
import type { SzemelyDto } from '../api/tipusok'
import { eletEvek, teljesNev } from '../utils/formazas'
import { szemelyKereses } from '../utils/kereses'

// Névkeresés a megnyitott fában (ékezet- és kisbetűfüggetlen); a találat kiválasztása a fán középre hozza
const props = defineProps<{ szemelyek: SzemelyDto[] }>()
const emit = defineEmits<{ valaszt: [szemelyId: number] }>()

const kifejezes = ref('')
const aktiv = ref(0)
const nyitva = ref(false)
const talalatok = computed(() => szemelyKereses(props.szemelyek, kifejezes.value))

function valaszt(sz: SzemelyDto) {
  emit('valaszt', sz.id)
  kifejezes.value = ''
  nyitva.value = false
}

function billentyu(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') aktiv.value = Math.min(aktiv.value + 1, talalatok.value.length - 1)
  else if (e.key === 'ArrowUp') aktiv.value = Math.max(aktiv.value - 1, 0)
  else if (e.key === 'Enter' && talalatok.value[aktiv.value]) valaszt(talalatok.value[aktiv.value])
  else if (e.key === 'Escape') {
    kifejezes.value = ''
    nyitva.value = false
  } else return
  e.preventDefault()
}
</script>

<template>
  <div class="szemely-kereso">
    <input
      v-model="kifejezes"
      type="search"
      placeholder="Keresés a fában…"
      role="combobox"
      aria-label="Személy keresése a fában"
      aria-autocomplete="list"
      aria-controls="kereso-talalatok"
      :aria-expanded="nyitva && talalatok.length > 0"
      @input="((nyitva = true), (aktiv = 0))"
      @focus="nyitva = true"
      @blur="nyitva = false"
      @keydown="billentyu"
    />
    <ul v-if="nyitva && talalatok.length > 0" id="kereso-talalatok" class="kereso-talalatok" role="listbox">
      <li
        v-for="(sz, i) in talalatok"
        :key="sz.id"
        role="option"
        :aria-selected="i === aktiv"
        :class="{ aktiv: i === aktiv }"
        @mousedown.prevent="valaszt(sz)"
      >
        <span class="rokon-nev">{{ teljesNev(sz) }}</span>
        <span class="halvany-szoveg">{{ eletEvek(sz) }}</span>
      </li>
    </ul>
  </div>
</template>
