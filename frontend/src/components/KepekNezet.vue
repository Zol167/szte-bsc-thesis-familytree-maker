<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { faKepei, kepCim, kepFeltoltes } from '../api/kliens'
import type { CsaladfaGrafDto, KepDto } from '../api/tipusok'
import KepNezo from './KepNezo.vue'

// A családfa fotói: feltöltés, rácsos áttekintés, és a kiválasztott fotó a címkéivel (KepNezo)
const props = defineProps<{
  graf: CsaladfaGrafDto
  nyitandoKepId?: number | null // pl. a személy paneljéről megnyitott fotó
  szerkesztheto?: boolean // feltöltés és címkézés csak a fa tulajdonosának
}>()

const emit = defineEmits<{
  grafValtozott: [] // a profilképek megváltozhattak: a fát újra kell tölteni
  szemelyMegnyitas: [szemelyId: number]
  kepBezarva: []
}>()

const kepek = ref<KepDto[]>([])
const betoltes = ref(false)
const hiba = ref<string | null>(null)
const nyitottKepId = ref<number | null>(null)
const feltoltendo = ref<File | null>(null)
const leiras = ref('')
const feltoltes = ref(false)
const fajlValaszto = ref<HTMLInputElement>()

const nyitottKep = computed(() => kepek.value.find((k) => k.id === nyitottKepId.value) ?? null)

async function betolt() {
  betoltes.value = true
  hiba.value = null
  try {
    kepek.value = await faKepei(props.graf.id)
  } catch (e) {
    hiba.value = (e as Error).message
  } finally {
    betoltes.value = false
  }
}
watch(() => props.graf.id, betolt, { immediate: true })
watch(
  () => props.nyitandoKepId,
  (id) => {
    if (id != null) nyitottKepId.value = id
  },
  { immediate: true },
)

function fajlKivalasztva(e: Event) {
  feltoltendo.value = (e.target as HTMLInputElement).files?.[0] ?? null
}

async function feltolt() {
  if (!feltoltendo.value) return
  feltoltes.value = true
  hiba.value = null
  try {
    const uj = await kepFeltoltes(props.graf.id, feltoltendo.value, leiras.value)
    kepek.value = [...kepek.value, uj]
    feltoltendo.value = null
    leiras.value = ''
    if (fajlValaszto.value) fajlValaszto.value.value = ''
    nyitottKepId.value = uj.id // rögtön lehet címkézni
  } catch (e) {
    hiba.value = (e as Error).message
  } finally {
    feltoltes.value = false
  }
}

function kepValtozott(frissitett: KepDto) {
  kepek.value = kepek.value.map((k) => (k.id === frissitett.id ? frissitett : k))
}

function kepTorolve(kepId: number) {
  kepek.value = kepek.value.filter((k) => k.id !== kepId)
  bezar()
  emit('grafValtozott')
}

function bezar() {
  nyitottKepId.value = null
  emit('kepBezarva')
}
</script>

<template>
  <section class="kepek-nezet" aria-labelledby="kepek-cim">
    <header class="kepek-fejlec">
      <h2 id="kepek-cim">Fotók <span class="darab">{{ kepek.length }}</span></h2>
      <form v-if="szerkesztheto" class="feltoltes" @submit.prevent="feltolt">
        <input
          ref="fajlValaszto"
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          aria-label="Fotó kiválasztása"
          @change="fajlKivalasztva"
        />
        <input v-model="leiras" type="text" placeholder="Leírás (nem kötelező)" aria-label="A fotó leírása" />
        <button type="submit" class="gomb elsodleges" :disabled="!feltoltendo || feltoltes">
          {{ feltoltes ? 'Feltöltés…' : 'Feltöltés' }}
        </button>
      </form>
      <p v-else class="csak-olvashato">Csak olvasható: fotót {{ graf.tulajdonos }} tölthet fel és címkézhet</p>
    </header>

    <p v-if="hiba" class="hiba-szoveg" role="alert">{{ hiba }}</p>
    <p v-else-if="betoltes" class="halvany-szoveg">Betöltés…</p>
    <p v-else-if="kepek.length === 0" class="ures-allapot">
      Ehhez a családfához még nincs fotó.<template v-if="szerkesztheto"> Tölts fel egyet, és jelöld meg rajta a családtagokat.</template>
    </p>
    <ul v-else class="kep-racs">
      <li v-for="kep in kepek" :key="kep.id">
        <button type="button" class="kep-kartya" @click="nyitottKepId = kep.id">
          <img :src="kepCim(kep.url)" :alt="kep.leiras ?? kep.eredetiNev ?? 'Fotó'" loading="lazy" />
          <span class="kep-felirat">{{ kep.leiras || kep.eredetiNev || 'Fotó' }}</span>
          <span class="halvany-szoveg">{{ kep.cimkek.length }} megjelölt személy</span>
        </button>
      </li>
    </ul>

    <div v-if="nyitottKep" class="modal-hatter" role="dialog" aria-modal="true" :aria-label="nyitottKep.leiras ?? 'Fotó'" @click.self="bezar">
      <KepNezo
        :kep="nyitottKep"
        :szemelyek="graf.szemelyek"
        :szerkesztheto="szerkesztheto"
        @valtozott="kepValtozott"
        @torolve="kepTorolve"
        @bezar="bezar"
        @szemely-megnyitas="emit('szemelyMegnyitas', $event)"
        @profilkep-valtozott="emit('grafValtozott')"
      />
    </div>
  </section>
</template>
