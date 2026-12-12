<script setup lang="ts">
import { computed, ref } from 'vue'
import { csaladModositasa, csaladTorlese } from '../api/kliens'
import type { CsaladDto, CsaladfaGrafDto } from '../api/tipusok'
import { eletEvek, teljesNev } from '../utils/formazas'
import { csaladKeresHiba } from '../utils/kapcsolatMuveletek'
import { escaperaBezar } from './escape'
import SzemelyValaszto from './SzemelyValaszto.vue'

// Egy család szerkesztése: szülők (legfeljebb kettő), gyermekek, házasságkötés, vagy a család törlése.
// A mentés a tagok teljes listáját küldi; a körkörös rokonságot a backend utasítja el.
const props = defineProps<{
  csalad: CsaladDto
  graf: CsaladfaGrafDto
}>()
const emit = defineEmits<{ bezar: []; mentve: []; torolve: [] }>()

type Szerep = 'szulo' | 'gyermek'

const szulok = ref([...props.csalad.szuloIdk])
const gyermekek = ref([...props.csalad.gyermekIdk])
const hazassagDatum = ref(props.csalad.hazassagDatum ?? '')
const felvetel = ref<Szerep | null>(null)
const felveendo = ref<number | null>(null)
const torlesMegerosites = ref(false)
const munka = ref(false)
const hiba = ref<string | null>(null)

const szemelyek = computed(() => new Map(props.graf.szemelyek.map((sz) => [sz.id, sz])))
const keres = computed(() => ({
  szuloIdk: szulok.value,
  gyermekIdk: gyermekek.value,
  hazassagDatum: hazassagDatum.value.trim() || null,
}))
const ellenorzes = computed(() => csaladKeresHiba(keres.value))
const tagok = computed(() => new Set([...szulok.value, ...gyermekek.value]))
const szakaszok = computed(() => [
  { szerep: 'szulo' as const, cim: 'Szülők', idk: szulok.value, bovitheto: szulok.value.length < 2 },
  { szerep: 'gyermek' as const, cim: 'Gyermekek', idk: gyermekek.value, bovitheto: true },
])

function nev(id: number): string {
  const sz = szemelyek.value.get(id)
  return sz ? teljesNev(sz) : 'Ismeretlen'
}

function evek(id: number): string {
  const sz = szemelyek.value.get(id)
  return sz ? eletEvek(sz) : ''
}

function lista(szerep: Szerep) {
  return szerep === 'szulo' ? szulok : gyermekek
}

function felvetelKezdete(szerep: Szerep) {
  felvetel.value = szerep
  felveendo.value = null
}

function tagFelvetele() {
  if (felvetel.value === null || felveendo.value === null) return
  const r = lista(felvetel.value)
  r.value = [...r.value, felveendo.value]
  felvetel.value = null
}

function eltavolitas(szerep: Szerep, id: number) {
  const r = lista(szerep)
  r.value = r.value.filter((x) => x !== id)
}

async function muvelet(fn: () => Promise<void>) {
  munka.value = true
  hiba.value = null
  try {
    await fn()
  } catch (e) {
    hiba.value = (e as Error).message
  } finally {
    munka.value = false
  }
}

function mentes() {
  if (ellenorzes.value) return
  return muvelet(async () => {
    await csaladModositasa(props.csalad.id, keres.value)
    emit('mentve')
  })
}

function torles() {
  return muvelet(async () => {
    await csaladTorlese(props.csalad.id)
    emit('torolve')
  })
}

escaperaBezar(() => emit('bezar'))
</script>

<template>
  <div class="modal-hatter" @click.self="emit('bezar')">
    <form class="parbeszed" role="dialog" aria-modal="true" aria-labelledby="csalad-cim" novalidate @submit.prevent="mentes">
      <header class="parbeszed-fejlec">
        <h2 id="csalad-cim">Család szerkesztése</h2>
        <button type="button" class="gomb ikon bezaro" aria-label="Bezárás" @click="emit('bezar')">×</button>
      </header>

      <section v-for="sz in szakaszok" :key="sz.szerep" class="csalad-tagok">
        <h3>{{ sz.cim }} <span class="darab">{{ sz.idk.length }}</span></h3>
        <p v-if="sz.idk.length === 0" class="halvany-szoveg">Nincs megadva</p>
        <ul class="tag-lista">
          <li v-for="id in sz.idk" :key="id">
            <span>
              <span class="rokon-nev">{{ nev(id) }}</span>
              <span class="halvany-szoveg"> {{ evek(id) }}</span>
            </span>
            <button type="button" class="gomb kicsi" :aria-label="`${nev(id)} eltávolítása: ${sz.cim.toLowerCase()}`" @click="eltavolitas(sz.szerep, id)">
              Eltávolítás
            </button>
          </li>
        </ul>
        <div v-if="felvetel === sz.szerep" class="tag-felvetel">
          <SzemelyValaszto v-model="felveendo" :szemelyek="graf.szemelyek" :kizartak="tagok" :cimke="sz.szerep === 'szulo' ? 'Új szülő' : 'Új gyermek'" />
          <div class="gombsor">
            <button type="button" class="gomb kicsi elsodleges" :disabled="felveendo === null" @click="tagFelvetele">Felvétel</button>
            <button type="button" class="gomb kicsi" @click="felvetel = null">Mégse</button>
          </div>
        </div>
        <button v-else-if="sz.bovitheto" type="button" class="gomb kicsi" @click="felvetelKezdete(sz.szerep)">
          + {{ sz.szerep === 'szulo' ? 'Szülő' : 'Gyermek' }}
        </button>
      </section>

      <label class="mezo">
        <span>A házasságkötés dátuma</span>
        <input v-model="hazassagDatum" type="text" maxlength="100" placeholder="pl. 1866" />
      </label>

      <p v-if="ellenorzes" class="hiba-szoveg">{{ ellenorzes }}. Ha nem marad két tagja, töröld a családot.</p>
      <p v-if="hiba" class="hiba-szoveg" role="alert">{{ hiba }}</p>

      <footer class="parbeszed-lab">
        <template v-if="!torlesMegerosites">
          <button type="button" class="gomb veszelyes" @click="torlesMegerosites = true">Család törlése</button>
          <span class="kitolto" />
          <button type="button" class="gomb" @click="emit('bezar')">Mégse</button>
          <button type="submit" class="gomb elsodleges" :disabled="munka || !!ellenorzes">Mentés</button>
        </template>
        <template v-else>
          <span>Törlöd a családot? A tagjai megmaradnak, csak a kapcsolatuk szűnik meg.</span>
          <button type="button" class="gomb veszelyes" :disabled="munka" @click="torles">Igen, törlöm</button>
          <button type="button" class="gomb" @click="torlesMegerosites = false">Nem</button>
        </template>
      </footer>
    </form>
  </div>
</template>
