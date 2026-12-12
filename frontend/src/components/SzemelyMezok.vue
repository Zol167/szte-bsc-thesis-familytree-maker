<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { SzemelyUrlapAdat } from '../utils/szemelyUrlap'

// Egy személy adatainak mezői (új személy, szerkesztés, új rokon felvétele)
const adat = defineModel<SzemelyUrlapAdat>({ required: true })
const props = defineProps<{ fokusz?: boolean }>()

const elsoMezo = ref<HTMLInputElement>()
onMounted(() => {
  if (props.fokusz) elsoMezo.value?.focus()
})
</script>

<template>
  <div class="szemely-mezok">
    <label class="mezo">
      <span>Vezetéknév</span>
      <input ref="elsoMezo" v-model="adat.vezeteknev" type="text" maxlength="100" autocomplete="off" />
    </label>
    <label class="mezo">
      <span>Keresztnév</span>
      <input v-model="adat.keresztnev" type="text" maxlength="100" autocomplete="off" />
    </label>
    <label class="mezo">
      <span>Nem</span>
      <select v-model="adat.nem">
        <option value="M">férfi</option>
        <option value="F">nő</option>
        <option value="U">ismeretlen</option>
      </select>
    </label>
    <span aria-hidden="true" />
    <label class="mezo">
      <span>Született</span>
      <input v-model="adat.szuletesiDatum" type="text" maxlength="100" placeholder="pl. 1842 vagy 12 MAR 1842" />
    </label>
    <label class="mezo">
      <span>Elhunyt</span>
      <input v-model="adat.halalozasiDatum" type="text" maxlength="100" placeholder="pl. 1910" />
    </label>
    <p class="halvany-szoveg teljes-sor">
      A dátum GEDCOM-alakban is megadható (pl. ABT 1900: 1900 körül). A fa az évszámot olvassa ki belőle.
    </p>
  </div>
</template>
