<script setup lang="ts">
import { computed } from 'vue'
import { kepCim } from '../api/kliens'
import type { ProfilkepDto, SzemelyDto } from '../api/tipusok'
import type { ElhelyezettSzemely } from '../elrendezes'
import { eletEvek, rovidites, teljesNev } from '../utils/formazas'
import { profilkepKivagas } from '../utils/keret'
import { AVATAR, SZOVEG_X } from './rajz'

const props = defineProps<{
  hely: ElhelyezettSzemely
  szemely?: SzemelyDto
  szelesseg: number
  magassag: number
  profilkep?: ProfilkepDto
  kivalasztott?: boolean
  halvany?: boolean // más elemek ki vannak emelve, ez nem
}>()

// kb. ennyi karakter fér el egy sorban az avatar melletti helyen
const sorHossz = computed(() => Math.floor((props.szelesseg - SZOVEG_X - 8) / 7.5))

const nemOsztaly = computed(() => {
  if (props.szemely?.nem === 'M') return 'ferfi'
  if (props.szemely?.nem === 'F') return 'no'
  return 'ismeretlen'
})
const nev = computed(() => (props.szemely ? teljesNev(props.szemely) : 'Ismeretlen'))
const vezeteknev = computed(() => rovidites(props.szemely?.vezeteknev ?? '', sorHossz.value))
const keresztnev = computed(() => rovidites(props.szemely?.keresztnev ?? '', sorHossz.value))
const evek = computed(() => (props.szemely ? eletEvek(props.szemely) : ''))
const monogram = computed(() =>
  [props.szemely?.vezeteknev, props.szemely?.keresztnev].map((r) => r?.trim()[0] ?? '').join('').toUpperCase() || '?',
)
const kivagas = computed(() => (props.profilkep ? profilkepKivagas(props.profilkep) : null))
const elonezet = computed(() => {
  if (!props.szemely) return ''
  const sorok = [nev.value]
  if (props.szemely.szuletesiDatum) sorok.push(`Született: ${props.szemely.szuletesiDatum}`)
  if (props.szemely.halalozasiDatum) sorok.push(`Elhunyt: ${props.szemely.halalozasiDatum}`)
  return sorok.join('\n')
})
</script>

<template>
  <g
    class="szemely-kartya"
    :class="[nemOsztaly, { kivalasztott, halvany }]"
    :data-szemely-id="hely.id"
    :transform="`translate(${hely.x} ${hely.y})`"
    tabindex="0"
    role="button"
    :aria-label="`${nev}${evek ? ', ' + evek : ''}`"
    :aria-pressed="kivalasztott ? 'true' : 'false'"
  >
    <title>{{ elonezet }}</title>
    <rect class="hatter" :width="szelesseg" :height="magassag" rx="8" />
    <rect class="nem-jelzo" width="6" :height="magassag" rx="3" />

    <!-- profilkép: a fotó kivágása (a viewBox választja ki a címke keretét), különben monogram -->
    <svg
      v-if="profilkep && kivagas"
      class="profilkep"
      :x="AVATAR.x"
      :y="AVATAR.y"
      :width="AVATAR.meret"
      :height="AVATAR.meret"
      :viewBox="kivagas.viewBox"
      preserveAspectRatio="xMidYMid slice"
    >
      <image
        :href="kepCim(profilkep.url)"
        :width="kivagas.kepSzelesseg"
        :height="kivagas.kepMagassag"
        preserveAspectRatio="none"
      />
    </svg>
    <g v-else class="monogram">
      <rect :x="AVATAR.x" :y="AVATAR.y" :width="AVATAR.meret" :height="AVATAR.meret" rx="6" />
      <text :x="AVATAR.x + AVATAR.meret / 2" :y="AVATAR.y + AVATAR.meret / 2 + 6" text-anchor="middle">
        {{ monogram }}
      </text>
    </g>
    <rect class="avatar-keret" :x="AVATAR.x" :y="AVATAR.y" :width="AVATAR.meret" :height="AVATAR.meret" rx="6" />

    <text class="vezeteknev" :x="SZOVEG_X" y="26">{{ vezeteknev }}</text>
    <text class="keresztnev" :x="SZOVEG_X" y="43">{{ keresztnev }}</text>
    <text class="evek" :x="SZOVEG_X" y="59">{{ evek }}</text>
  </g>
</template>
