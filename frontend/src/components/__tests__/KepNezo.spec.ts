import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import KepNezo from '../KepNezo.vue'
import { fetchHelyettesites, KEP, mutato, SZEMELYEK } from './tesztAdatok'

afterEach(() => vi.unstubAllGlobals())

// alapból a fa tulajdonosa nézi (szerkeszthető); a csak olvasható nézetnek külön teszt van
function nezo(szerkesztheto = true) {
  return mount(KepNezo, { props: { kep: KEP, szemelyek: SZEMELYEK, szerkesztheto } })
}

// jsdom nem számol elrendezést: a kép méretét és helyét megadjuk
function kepMeret(w: ReturnType<typeof nezo>, szelesseg: number, magassag: number) {
  const img = w.find('img').element
  Object.defineProperty(img, 'clientWidth', { value: szelesseg })
  Object.defineProperty(img, 'clientHeight', { value: magassag })
  img.getBoundingClientRect = () => ({ left: 0, top: 0, width: szelesseg, height: magassag }) as DOMRect
}

describe('KepNezo', () => {
  it('a címkekereteket a backend adatai szerint, százalékosan rajzolja ki', () => {
    const w = nezo()
    const keretek = w.findAll('.cimke-keret')
    expect(keretek).toHaveLength(2)
    expect(keretek[0].attributes('style')).toContain('left: 25%')
    expect(keretek[0].attributes('style')).toContain('width: 50%')
    expect(keretek[0].text()).toBe('Kovács István')
    expect(keretek[0].classes()).toContain('profil')
    expect(w.findAll('.cimke-lista li').map((li) => li.find('.rokon-nev').text())).toEqual(['Kovács István', 'Szabó Erzsébet'])
  })

  it('új címke: keret húzása, személy kiválasztása, mentés', async () => {
    const frissitett = { ...KEP, cimkek: [...KEP.cimkek] }
    const { hivasok } = fetchHelyettesites({ 'PUT /api/kepek/7/cimkek/3': frissitett })
    const w = nezo()
    kepMeret(w, 400, 300)
    await w.find('.gomb.elsodleges').trigger('click') // Új címke
    const tarolo = w.find('.kep-tarolo')
    await mutato(tarolo.element, 'pointerdown', 100, 60)
    await mutato(tarolo.element, 'pointermove', 300, 240)
    await mutato(tarolo.element, 'pointerup', 300, 240)
    await flushPromises()

    // a már megjelölt személyek nem választhatók újra
    const opciok = w.findAll('.uj-cimke option').map((o) => o.text())
    expect(opciok.some((o) => o.startsWith('Kovács István'))).toBe(false)
    await w.find('.uj-cimke select').setValue(3)
    await w.find('.uj-cimke').trigger('submit')
    await flushPromises()

    expect(hivasok[0].kulcs).toBe('PUT /api/kepek/7/cimkek/3')
    const keret = JSON.parse(hivasok[0].init!.body as string)
    const vart = { x: 0.25, y: 0.2, szelesseg: 0.5, magassag: 0.6 } // (100,60)–(300,240) egy 400×300-as képen
    for (const [kulcs, ertek] of Object.entries(vart)) expect(keret[kulcs]).toBeCloseTo(ertek, 9)
    expect(w.emitted('valtozott')).toEqual([[frissitett]])
  })

  it('címke törlése', async () => {
    const { hivasok } = fetchHelyettesites({ 'DELETE /api/kepek/7/cimkek/2': null })
    const w = nezo()
    await w.findAll('.cimke-lista .rokon')[1].trigger('click')
    const torles = w.findAll('.cimke-muveletek .gomb').find((g) => g.text() === 'Címke törlése')!
    await torles.trigger('click')
    await flushPromises()
    expect(hivasok[0].kulcs).toBe('DELETE /api/kepek/7/cimkek/2')
    const [[ujKep]] = w.emitted('valtozott') as [[typeof KEP]]
    expect(ujKep.cimkek.map((c) => c.szemelyId)).toEqual([1])
    expect(w.emitted('profilkepValtozott')).toHaveLength(1)
  })

  it('profilképpé tétel', async () => {
    const { hivasok } = fetchHelyettesites({ 'PUT /api/szemelyek/2/profilkep': null })
    const w = nezo()
    await w.findAll('.cimke-keret')[1].trigger('click')
    await w.findAll('.cimke-muveletek .gomb').find((g) => g.text() === 'Legyen ez a profilképe')!.trigger('click')
    await flushPromises()
    expect(JSON.parse(hivasok[0].init!.body as string)).toEqual({ kepId: 7 })
    expect(w.emitted('profilkepValtozott')).toHaveLength(1)
  })

  it('fotó törlése megerősítés után', async () => {
    fetchHelyettesites({ 'DELETE /api/kepek/7': null })
    const w = nezo()
    await w.find('.kep-nezo-lab .gomb').trigger('click')
    expect(w.find('.kep-nezo-lab').text()).toContain('Biztosan törlöd')
    await w.find('.kep-nezo-lab .gomb.veszelyes').trigger('click')
    await flushPromises()
    expect(w.emitted('torolve')).toEqual([[7]])
  })

  it('más felhasználó fáján csak nézni lehet: nincs címkézés és törlés', async () => {
    const w = nezo(false)
    expect(w.findAll('.cimke-keret')).toHaveLength(2)
    expect(w.text()).not.toContain('Új címke')
    expect(w.find('.kep-nezo-lab').exists()).toBe(false)
    await w.find('.cimke-lista .rokon').trigger('click')
    const gombok = w.findAll('.cimke-muveletek .gomb').map((g) => g.text())
    expect(gombok).toEqual(['Megnyitás a fán'])
  })
})
