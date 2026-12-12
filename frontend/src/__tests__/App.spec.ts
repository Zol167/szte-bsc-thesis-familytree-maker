import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.vue'
import { fetchHelyettesites, GRAF, mutato, szemely } from '../components/__tests__/tesztAdatok'

const FAK = [{ id: 1, nev: 'Kovács család', tulajdonos: 'demo', importIdo: '2026-11-20T10:00:00', szemelyDb: 5, csaladDb: 2, egyezesDb: 0 }]

beforeEach(() => {
  localStorage.setItem('csaladfa.felhasznalo', 'demo')
  window.history.replaceState(null, '', '/')
  fetchHelyettesites({
    'GET /api/csaladfak': FAK,
    'GET /api/csaladfak/1/graf': GRAF,
    'GET /api/csaladfak/1/kepek': [],
    'GET /api/szemelyek/3/kepek': [],
    'GET /api/egyezesek?tulajdonos=demo': { olvasatlanDb: 0, egyezesek: [] },
  })
})

afterEach(() => vi.unstubAllGlobals())

describe('App (a backend helyettesítésével)', () => {
  it('betölti az első fát, kirajzolja, és a kártyára kattintva megnyitja a részleteket', async () => {
    const w = mount(App, { attachTo: document.body })
    await flushPromises()
    expect(w.findAll('g.szemely-kartya')).toHaveLength(5)
    expect(w.find('.statisztika').text()).toContain('Generációk3')
    expect(w.findAll('g.csalad-vonal')[0].classes().some((c) => c.startsWith('csalad-szin-'))).toBe(true)

    await mutato(w.find('[data-szemely-id="3"]').element, 'pointerdown', 5, 5)
    await mutato(w.find('.csaladfa-nezet').element, 'pointerup', 5, 5)
    await flushPromises()
    expect(w.find('.szemely-panel h2').text()).toBe('Kovács János')
    expect(window.location.search).toContain('szemely=3')
    w.unmount()
  })

  it('a színes vonalak kikapcsolhatók', async () => {
    const w = mount(App)
    await flushPromises()
    await w.find('.kapcsolo input').setValue(false)
    expect(w.findAll('g.csalad-vonal').every((g) => g.classes().includes('egyszinu'))).toBe(true)
    w.unmount()
  })

  it('a Fotók lapra vált, és az URL-ben is megjelenik', async () => {
    const w = mount(App)
    await flushPromises()
    await w.findAll('.lapok button')[1].trigger('click')
    await flushPromises()
    expect(w.find('.kepek-nezet').exists()).toBe(true)
    expect(window.location.search).toContain('lap=fotok')
    w.unmount()
  })

  it('a saját fán szerkesztő eszköztár, más felhasználó fáján csak olvasható jelzés', async () => {
    const sajat = mount(App)
    await flushPromises()
    expect(sajat.find('.fa-muveletek').text()).toContain('Új személy')
    expect(sajat.find('.fa-muveletek').text()).toContain('Átnevezés')
    sajat.unmount()

    localStorage.setItem('csaladfa.felhasznalo', 'bela')
    const masik = mount(App)
    await flushPromises()
    expect(masik.find('.csak-olvashato').text()).toBe('Csak olvasható: demo fája')
    expect(masik.text()).not.toContain('Új személy')
    masik.unmount()
  })

  it('új személy felvétele: a fa frissül, és az új személy lesz kiválasztva', async () => {
    const uj = szemely(6, 'Kovács', 'Ödön', 'M', 1901)
    let graf = GRAF
    const { hivasok } = fetchHelyettesites({
      'GET /api/csaladfak': FAK,
      'GET /api/csaladfak/1/graf': () => graf,
      'GET /api/egyezesek?tulajdonos=demo': { olvasatlanDb: 0, egyezesek: [] },
      'GET /api/szemelyek/6/kepek': [],
      'POST /api/csaladfak/1/szemelyek': () => {
        graf = { ...GRAF, szemelyek: [...GRAF.szemelyek, uj] }
        return uj
      },
    })
    const w = mount(App, { attachTo: document.body })
    await flushPromises()
    await w.findAll('.fa-muveletek button').find((b) => b.text() === 'Új személy')!.trigger('click')
    const mezok = w.findAll('.parbeszed input[type="text"]')
    await mezok[0].setValue('Kovács')
    await mezok[1].setValue('Ödön')
    await w.find('form.parbeszed').trigger('submit')
    await flushPromises()

    const keres = hivasok.find((h) => h.kulcs === 'POST /api/csaladfak/1/szemelyek')!
    expect(new Headers(keres.init?.headers).get('X-Felhasznalo')).toBe('demo')
    expect(w.find('.parbeszed').exists()).toBe(false)
    expect(w.findAll('g.szemely-kartya')).toHaveLength(6)
    expect(w.find('.szemely-panel h2').text()).toBe('Kovács Ödön')
    w.unmount()
  })

  it('üres fa: a tulajdonost az első személy felvételére hívja', async () => {
    fetchHelyettesites({
      'GET /api/csaladfak': FAK,
      'GET /api/csaladfak/1/graf': { ...GRAF, szemelyek: [], csaladok: [], profilkepek: [] },
      'GET /api/egyezesek?tulajdonos=demo': { olvasatlanDb: 0, egyezesek: [] },
    })
    const w = mount(App)
    await flushPromises()
    expect(w.find('.ures-allapot').text()).toContain('„Kovács család” családfa még üres')
    await w.find('.ures-allapot button').trigger('click')
    expect(w.find('.parbeszed h2').text()).toBe('Új személy')
    w.unmount()
  })

  it('a fa átnevezése', async () => {
    const { hivasok } = fetchHelyettesites({
      'GET /api/csaladfak': FAK,
      'GET /api/csaladfak/1/graf': GRAF,
      'GET /api/egyezesek?tulajdonos=demo': { olvasatlanDb: 0, egyezesek: [] },
      'PATCH /api/csaladfak/1': null,
    })
    const w = mount(App)
    await flushPromises()
    await w.findAll('.fa-muveletek button').find((b) => b.text() === 'Átnevezés')!.trigger('click')
    await w.find('.atnevezes input').setValue('Kovácsok')
    await w.find('.atnevezes').trigger('submit')
    await flushPromises()
    const keres = hivasok.find((h) => h.kulcs === 'PATCH /api/csaladfak/1')!
    expect(JSON.parse(keres.init!.body as string)).toEqual({ nev: 'Kovácsok' })
    expect(w.find('.atnevezes').exists()).toBe(false)
    w.unmount()
  })
})
