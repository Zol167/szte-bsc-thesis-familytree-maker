import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CsaladfaGrafDto } from '../../api/tipusok'
import CsaladUrlap from '../CsaladUrlap.vue'
import KapcsolatParbeszed from '../KapcsolatParbeszed.vue'
import SzemelyUrlap from '../SzemelyUrlap.vue'
import UjFaParbeszed from '../UjFaParbeszed.vue'
import { CSALADOK, fetchHelyettesites, GRAF, szemely, SZEMELYEK } from './tesztAdatok'

// A szerkesztő párbeszédablakok a backend helyettesítésével: milyen kérést küldenek, és mit jeleznek

afterEach(() => vi.unstubAllGlobals())

const torzs = (init?: RequestInit) => JSON.parse(init!.body as string)

async function mezo(w: VueWrapper, felirat: string, ertek: string) {
  const label = w.findAll('label.mezo').find((l) => l.find('span').text() === felirat)
  if (!label) throw new Error(`Nincs ilyen mező: ${felirat}`)
  await label.find('input, select').setValue(ertek)
}

// Kovács család + egy rokon nélküli személy (Nagy Mária)
const MARIA = szemely(6, 'Nagy', 'Mária', 'F', 1850)
const BOVITETT: CsaladfaGrafDto = { ...GRAF, szemelyek: [...SZEMELYEK, MARIA] }

describe('SzemelyUrlap', () => {
  it('új személy: a kitöltött mezőket küldi, és a mentett személyt adja tovább', async () => {
    const uj = szemely(20, 'Kovács', 'Ödön', 'M', 1901)
    const { hivasok } = fetchHelyettesites({ 'POST /api/csaladfak/1/szemelyek': uj })
    const w = mount(SzemelyUrlap, { props: { faId: 1 } })
    await mezo(w, 'Vezetéknév', ' Kovács ')
    await mezo(w, 'Keresztnév', 'Ödön')
    await mezo(w, 'Nem', 'M')
    await mezo(w, 'Született', 'ABT 1901')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(torzs(hivasok[0].init)).toEqual({
      vezeteknev: 'Kovács',
      keresztnev: 'Ödön',
      nem: 'M',
      szuletesiDatum: 'ABT 1901',
      halalozasiDatum: null,
    })
    expect(w.emitted('mentve')).toEqual([[uj]])
  })

  it('név nélkül nem küld kérést', async () => {
    const { hivasok } = fetchHelyettesites({})
    const w = mount(SzemelyUrlap, { props: { faId: 1 } })
    await w.find('form').trigger('submit')
    expect(w.find('[role="alert"]').text()).toContain('Legalább a vezeték- vagy a keresztnevet')
    expect(hivasok).toHaveLength(0)
  })

  it('szerkesztés: a meglévő adatokkal indul; a törölt halálozási dátum null', async () => {
    const { hivasok } = fetchHelyettesites({ 'PUT /api/szemelyek/1': SZEMELYEK[0] })
    const w = mount(SzemelyUrlap, { props: { faId: 1, szemely: SZEMELYEK[0] } })
    expect(w.find('h2').text()).toBe('Kovács István adatai')
    await mezo(w, 'Elhunyt', '')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(hivasok[0].kulcs).toBe('PUT /api/szemelyek/1')
    expect(torzs(hivasok[0].init)).toMatchObject({ vezeteknev: 'Kovács', keresztnev: 'István', halalozasiDatum: null })
  })

  it('a backend hibaüzenetét megjeleníti', async () => {
    fetchHelyettesites({ 'PUT /api/szemelyek/1': { statusz: 403, torzs: { hiba: 'Ezt a családfát csak a tulajdonosa (demo) szerkesztheti' } } })
    const w = mount(SzemelyUrlap, { props: { faId: 1, szemely: SZEMELYEK[0] } })
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.find('[role="alert"]').text()).toBe('Ezt a családfát csak a tulajdonosa (demo) szerkesztheti')
    expect(w.emitted('mentve')).toBeUndefined()
  })
})

describe('KapcsolatParbeszed', () => {
  it('új gyermek: a meglévő családba kerül, az apa vezetéknevével', async () => {
    const uj = szemely(21, 'Kovács', 'Teréz', 'F', 1895)
    const { hivasok } = fetchHelyettesites({
      'POST /api/csaladfak/1/szemelyek': uj,
      'PUT /api/csaladok/11': { ...CSALADOK[1], gyermekIdk: [5, 21] },
    })
    const w = mount(KapcsolatParbeszed, { props: { tipus: 'gyermek', szemely: SZEMELYEK[2], graf: GRAF } })
    expect(w.find('h2').text()).toBe('Gyermek hozzáadása')
    expect((w.find('label.mezo input').element as HTMLInputElement).value).toBe('Kovács')
    // választható: János és Katalin közös családja (alapértelmezés), vagy új egyszülős család
    const celok = w.findAll('.mezo-csoport label').map((l) => l.text())
    expect(celok).toEqual(['Kovács János és Tóth Katalin gyermekeként', 'Új család (a másik szülő ismeretlen)'])

    await mezo(w, 'Keresztnév', 'Teréz')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(hivasok.map((h) => h.kulcs)).toEqual(['POST /api/csaladfak/1/szemelyek', 'PUT /api/csaladok/11'])
    expect(torzs(hivasok[1].init)).toEqual({ szuloIdk: [3, 4], gyermekIdk: [5, 21], hazassagDatum: '1891' })
    expect(w.emitted('mentve')).toEqual([[21]])
  })

  it('meglévő személy házastársként, új családban, házassági dátummal', async () => {
    const { hivasok } = fetchHelyettesites({ 'POST /api/csaladfak/1/csaladok': { id: 30 } })
    const w = mount(KapcsolatParbeszed, { props: { tipus: 'hazastars', szemely: SZEMELYEK[0], graf: BOVITETT } })
    await w.findAll('.valaszto-kapcsolo input')[1].setValue(true)
    // a jelenlegi házastárs (Szabó Erzsébet) és ő maga nem választható
    const lehetosegek = w.findAll('.szemely-valaszto option').map((o) => o.text())
    expect(lehetosegek).not.toContain('Szabó Erzsébet (1846–1915)')
    expect(lehetosegek).not.toContain('Kovács István (1842–1910)')
    await w.find('.szemely-valaszto select').setValue('6')
    await mezo(w, 'A házasságkötés dátuma (nem kötelező)', '1880')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(torzs(hivasok[0].init)).toEqual({ szuloIdk: [1, 6], gyermekIdk: [], hazassagDatum: '1880' })
    expect(w.emitted('mentve')).toEqual([[6]])
  })

  it('ha a kapcsolat nem jön létre, az imént felvett személyt visszavonja', async () => {
    const { hivasok } = fetchHelyettesites({
      'POST /api/csaladfak/1/szemelyek': szemely(22, 'X', 'Y', 'U', 1900),
      'POST /api/csaladfak/1/csaladok': { statusz: 400, torzs: { hiba: 'Körkörös rokonság: a gyermek nem lehet a saját szülőjének az őse' } },
      'DELETE /api/szemelyek/22': null,
    })
    const w = mount(KapcsolatParbeszed, { props: { tipus: 'szulo', szemely: SZEMELYEK[0], graf: GRAF } })
    await mezo(w, 'Keresztnév', 'Y')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(hivasok.map((h) => h.kulcs)).toEqual([
      'POST /api/csaladfak/1/szemelyek',
      'POST /api/csaladfak/1/csaladok',
      'DELETE /api/szemelyek/22',
    ])
    expect(w.find('[role="alert"]').text()).toContain('Körkörös rokonság')
    expect(w.emitted('mentve')).toBeUndefined()
  })

  it('meglévő személy választása nélkül nem küld', async () => {
    const { hivasok } = fetchHelyettesites({})
    const w = mount(KapcsolatParbeszed, { props: { tipus: 'szulo', szemely: SZEMELYEK[4], graf: GRAF } })
    await w.findAll('.valaszto-kapcsolo input')[1].setValue(true)
    // Ferenc leszármazottja nincs, a szülei (János, Katalin) és ő maga kimarad
    expect(w.findAll('.szemely-valaszto option').map((o) => o.text())).toEqual([
      'Kovács István (1842–1910)',
      'Szabó Erzsébet (1846–1915)',
    ])
    await w.find('form').trigger('submit')
    expect(w.find('[role="alert"]').text()).toBe('Válassz egy személyt a listából')
    expect(hivasok).toHaveLength(0)
  })
})

describe('CsaladUrlap', () => {
  it('gyermek eltávolítása és felvétele: a tagok teljes listáját küldi', async () => {
    const { hivasok } = fetchHelyettesites({ 'PUT /api/csaladok/10': { id: 10 } })
    const w = mount(CsaladUrlap, { props: { csalad: CSALADOK[0], graf: BOVITETT } })
    const szulok = w.findAll('.tag-lista')[0].findAll('.rokon-nev').map((n) => n.text())
    expect(szulok).toEqual(['Kovács István', 'Szabó Erzsébet'])
    expect(w.text()).not.toContain('+ Szülő') // két szülő már van

    await w.find('button[aria-label="Kovács János eltávolítása: gyermekek"]').trigger('click')
    await w.findAll('button').find((b) => b.text() === '+ Gyermek')!.trigger('click')
    // a család tagjai nem választhatók újra
    expect(w.findAll('.szemely-valaszto option').map((o) => o.text())).not.toContain('Kovács István (1842–1910)')
    await w.find('.szemely-valaszto select').setValue('6')
    await w.findAll('button').find((b) => b.text() === 'Felvétel')!.trigger('click')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(torzs(hivasok[0].init)).toEqual({ szuloIdk: [1, 2], gyermekIdk: [6], hazassagDatum: '1866' })
    expect(w.emitted('mentve')).toHaveLength(1)
  })

  it('egy tagú család nem menthető, csak törölhető', async () => {
    const { hivasok } = fetchHelyettesites({ 'DELETE /api/csaladok/11': null })
    const w = mount(CsaladUrlap, { props: { csalad: CSALADOK[1], graf: GRAF } })
    await w.find('button[aria-label="Tóth Katalin eltávolítása: szülők"]').trigger('click')
    await w.find('button[aria-label="Kovács Ferenc eltávolítása: gyermekek"]').trigger('click')
    expect(w.text()).toContain('Egy családnak legalább két tagja kell legyen')
    expect(w.find('button[type="submit"]').attributes('disabled')).toBeDefined()

    await w.findAll('button').find((b) => b.text() === 'Család törlése')!.trigger('click')
    expect(w.text()).toContain('A tagjai megmaradnak')
    await w.findAll('button').find((b) => b.text() === 'Igen, törlöm')!.trigger('click')
    await flushPromises()
    expect(hivasok.map((h) => h.kulcs)).toEqual(['DELETE /api/csaladok/11'])
    expect(w.emitted('torolve')).toHaveLength(1)
  })

  it('a körkörös rokonságot jelző hibát megjeleníti', async () => {
    fetchHelyettesites({
      'PUT /api/csaladok/11': { statusz: 400, torzs: { hiba: 'Körkörös rokonság: a gyermek nem lehet a saját szülőjének az őse' } },
    })
    const w = mount(CsaladUrlap, { props: { csalad: CSALADOK[1], graf: GRAF } })
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.find('[role="alert"]').text()).toContain('Körkörös rokonság')
    expect(w.emitted('mentve')).toBeUndefined()
  })
})

describe('UjFaParbeszed', () => {
  it('a nevet és a tulajdonost küldi, és visszaadja az új fát', async () => {
    const uj = { id: 9, nev: 'Saját fa', tulajdonos: 'Ödön', importIdo: '2026-12-12T10:00:00', szemelyDb: 0, csaladDb: 0, egyezesDb: 0, karakterkeszlet: null, figyelmeztetesek: [] }
    const { hivasok } = fetchHelyettesites({ 'POST /api/csaladfak': uj })
    const w = mount(UjFaParbeszed, { props: { alapTulajdonos: 'Ödön' } })
    expect(w.find('button[type="submit"]').attributes('disabled')).toBeDefined()
    await mezo(w, 'A családfa neve', 'Saját fa')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(new Headers(hivasok[0].init?.headers).get('X-Felhasznalo')).toBe('%C3%96d%C3%B6n')
    expect(w.emitted('letrehozva')).toEqual([[uj]])
  })
})
