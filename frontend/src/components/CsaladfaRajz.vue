<script setup lang="ts">
import type { CsaladDto, ProfilkepDto, SzemelyDto } from '../api/tipusok'
import { ALAP_BEALLITASOK, type CsaladVonal, type Elrendezes, type ElrendezesBeallitasok } from '../elrendezes'
import { teljesNev } from '../utils/formazas'
import { RAJZ_MARGO } from './rajz'
import SzemelyKartya from './SzemelyKartya.vue'

// A kiszámított koordináták kirajzolása natív SVG elemekkel: a vonalak útvonalak (<path>),
// a személyek téglalapok, szövegek és képek. Elrendezési logika itt nincs, csak megjelenítés;
// a nézet (nagyítás, eltolás) és az események kezelése a CsaladfaNezet feladata.
const props = withDefaults(
  defineProps<{
    elrendezes: Elrendezes
    szemelyek: Map<number, SzemelyDto>
    csaladok?: Map<number, CsaladDto>
    profilkepek?: Map<number, ProfilkepDto>
    szinek?: Map<number, number> | null // családazonosító → színindex; null: egyszínű vonalak
    kivalasztottId?: number | null
    kiemeltSzemelyek?: Set<number> | null // ha van kiemelés, a többi elem halványabb
    kiemeltCsaladok?: Set<number> | null
    beallitasok?: ElrendezesBeallitasok
  }>(),
  {
    csaladok: () => new Map(),
    profilkepek: () => new Map(),
    szinek: null,
    kivalasztottId: null,
    kiemeltSzemelyek: null,
    kiemeltCsaladok: null,
    beallitasok: () => ALAP_BEALLITASOK,
  },
)

function vonalOsztalyok(vonal: CsaladVonal) {
  const szin = props.szinek?.get(vonal.csaladId)
  return [
    szin === undefined ? 'egyszinu' : `csalad-szin-${szin}`,
    {
      kiemelt: props.kiemeltCsaladok?.has(vonal.csaladId) ?? false,
      halvany: props.kiemeltCsaladok != null && !props.kiemeltCsaladok.has(vonal.csaladId),
    },
  ]
}

// A család felirata a vonalak fölé húzott egérhez: "Kovács István és Szabó Erzsébet családja (1866)"
function csaladFelirat(csaladId: number): string {
  const cs = props.csaladok.get(csaladId)
  if (!cs) return ''
  const nevek = cs.szuloIdk.map((id) => {
    const sz = props.szemelyek.get(id)
    return sz ? teljesNev(sz) : '?'
  })
  const kinek = nevek.length > 0 ? `${nevek.join(' és ')} családja` : 'Szülők nélküli testvérek'
  return cs.hazassagDatum ? `${kinek} (házasság: ${cs.hazassagDatum})` : kinek
}

function talalatiUtvonal(vonal: CsaladVonal): string {
  return [vonal.leszarmazas, vonal.hazassag].filter(Boolean).join(' ')
}
</script>

<template>
  <g class="csaladfa-rajz" :transform="`translate(${RAJZ_MARGO} ${RAJZ_MARGO})`">
    <!-- előbb a vonalak, hogy a kártyák fölöttük legyenek -->
    <g class="vonalak">
      <g
        v-for="vonal in elrendezes.vonalak"
        :key="vonal.csaladId"
        class="csalad-vonal"
        :class="vonalOsztalyok(vonal)"
        :data-csalad-id="vonal.csaladId"
      >
        <title>{{ csaladFelirat(vonal.csaladId) }}</title>
        <!-- láthatatlan, széles vonal: így a vékony vonal fölé is könnyű az egérrel rámutatni -->
        <path class="talalati" :d="talalatiUtvonal(vonal)" />
        <path v-if="vonal.leszarmazas" class="leszarmazas" :d="vonal.leszarmazas" />
        <path v-if="vonal.hazassag" class="hazassag" :d="vonal.hazassag" />
      </g>
    </g>
    <SzemelyKartya
      v-for="hely in elrendezes.szemelyek"
      :key="hely.id"
      :hely="hely"
      :szemely="szemelyek.get(hely.id)"
      :szelesseg="beallitasok.kartyaSzelesseg"
      :magassag="beallitasok.kartyaMagassag"
      :profilkep="profilkepek.get(hely.id)"
      :kivalasztott="hely.id === kivalasztottId"
      :halvany="kiemeltSzemelyek != null && !kiemeltSzemelyek.has(hely.id)"
    />
  </g>
</template>
