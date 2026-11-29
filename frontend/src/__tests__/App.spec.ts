import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.vue'
import { fetchHelyettesites, GRAF, mutato } from '../components/__tests__/tesztAdatok'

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
})
