import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SzemelyPanel from '../SzemelyPanel.vue'
import { fetchHelyettesites, GRAF, KEP, szemely, SZEMELYEK } from './tesztAdatok'

afterEach(() => vi.unstubAllGlobals())

function panel(props: Record<string, unknown> = {}) {
  return mount(SzemelyPanel, {
    props: { szemely: SZEMELYEK[2], graf: GRAF, egyezesek: [], kiemelesMod: null, ...props },
  })
}

describe('SzemelyPanel', () => {
  it('megmutatja az adatokat és a rokonságot', async () => {
    fetchHelyettesites({ 'GET /api/szemelyek/3/kepek': [] })
    const w = panel()
    await flushPromises()
    expect(w.find('h2').text()).toBe('Kovács János')
    const szakaszok = Object.fromEntries(
      w.findAll('.panel-szakasz').map((s) => [s.find('h3').text().replace(/\s*\d+$/, ''), s]),
    )
    expect(szakaszok['Szülők'].findAll('.rokon-nev').map((n) => n.text())).toEqual(['Kovács István', 'Szabó Erzsébet'])
    expect(szakaszok['Házastársak'].text()).toContain('Tóth Katalin')
    expect(szakaszok['Házastársak'].text()).toContain('házasság: 1891')
    expect(szakaszok['Gyermekek'].text()).toContain('Kovács Ferenc')
  })

  it('egy rokonra kattintva őt választja ki', async () => {
    fetchHelyettesites({ 'GET /api/szemelyek/3/kepek': [] })
    const w = panel()
    await w.find('.rokon').trigger('click')
    expect(w.emitted('kivalaszt')).toEqual([[1]])
  })

  it('az ősök és a leszármazottak kiemelése kapcsolható', async () => {
    fetchHelyettesites({ 'GET /api/szemelyek/3/kepek': [] })
    const w = panel({ kiemelesMod: 'osok' })
    const [osokGomb, leszarmazottakGomb] = w.findAll('.panel-szakasz .gombsor .gomb')
    expect(osokGomb.text()).toBe('Ősök (2)')
    expect(leszarmazottakGomb.text()).toBe('Leszármazottak (1)')
    await osokGomb.trigger('click') // a bekapcsolt kiemelés újabb kattintásra kikapcsol
    await leszarmazottakGomb.trigger('click')
    expect(w.emitted('kiemeles')).toEqual([[null], ['leszarmazottak']])
  })

  it('a személy fotói: megnyitás és profilképpé tétel', async () => {
    const { hivasok } = fetchHelyettesites({ 'GET /api/szemelyek/3/kepek': [KEP], 'PUT /api/szemelyek/3/profilkep': null })
    const w = panel({ szerkesztheto: true })
    await flushPromises()
    await w.find('.kep-elonezet').trigger('click')
    expect(w.emitted('kepMegnyitas')).toEqual([[7]])
    await w.find('.panel-kepek .gomb').trigger('click')
    await flushPromises()
    expect(hivasok.map((h) => h.kulcs)).toContain('PUT /api/szemelyek/3/profilkep')
    expect(w.emitted('profilkepValtozott')).toHaveLength(1)
  })

  it('lehetséges egyezés: a másik fa megnyitható', async () => {
    fetchHelyettesites({ 'GET /api/szemelyek/3/kepek': [] })
    const egyezes = {
      id: 50,
      letrehozva: '2026-11-20T10:00:00',
      olvasott: false,
      sajatSzemely: SZEMELYEK[2],
      sajatFaId: 1,
      sajatFaNev: 'Kovács család',
      masikSzemely: szemely(77, 'Kovács', 'János', 'M', 1868),
      masikFaId: 8,
      masikFaNev: 'Másik fa',
      masikTulajdonos: 'bela',
    }
    const w = panel({ egyezesek: [egyezes] })
    expect(w.text()).toContain('Szerepel bela „Másik fa” fájában is.')
    await w.find('.egyezes-lista .gomb').trigger('click')
    expect(w.emitted('faMegnyitas')).toEqual([[8, 77]])
  })

  it('más felhasználó fáján nincs szerkesztés és profilkép-beállítás', async () => {
    fetchHelyettesites({ 'GET /api/szemelyek/3/kepek': [KEP] })
    const w = panel()
    await flushPromises()
    expect(w.text()).not.toContain('Adatok szerkesztése')
    expect(w.text()).not.toContain('Kapcsolatok szerkesztése')
    expect(w.find('.panel-kepek .gomb').exists()).toBe(false)
  })

  it('a saját fán: adatok szerkesztése, új rokon, és a családok szerkesztése', async () => {
    fetchHelyettesites({ 'GET /api/szemelyek/3/kepek': [] })
    const w = panel({ szerkesztheto: true })
    const gomb = (felirat: string) => w.findAll('button').find((b) => b.text() === felirat)!
    await gomb('Adatok szerkesztése').trigger('click')
    expect(w.emitted('szerkesztes')).toHaveLength(1)
    await gomb('+ Házastárs').trigger('click')
    await gomb('+ Gyermek').trigger('click')
    expect(w.emitted('kapcsolatHozzaadas')).toEqual([['hazastars'], ['gyermek']])

    const csaladok = w.findAll('.csalad-lista li').map((li) => li.text())
    expect(csaladok[0]).toContain('Szülői család')
    expect(csaladok[0]).toContain('Kovács István és Szabó Erzsébet')
    expect(csaladok[1]).toContain('Házasság: Tóth Katalin')
    expect(csaladok[1]).toContain('1 gyermek · 1891')
    await w.findAll('.csalad-lista .gomb')[1].trigger('click')
    expect(w.emitted('csaladSzerkesztes')).toEqual([[11]])
  })

  it('személy törlése megerősítés után', async () => {
    const { hivasok } = fetchHelyettesites({ 'GET /api/szemelyek/3/kepek': [], 'DELETE /api/szemelyek/3': null })
    const w = panel({ szerkesztheto: true })
    await w.findAll('button').find((b) => b.text() === 'Személy törlése')!.trigger('click')
    expect(w.find('.torles-megerosites').text()).toContain('Biztosan törlöd Kovács János adatait?')
    await w.findAll('button').find((b) => b.text() === 'Igen, törlöm')!.trigger('click')
    await flushPromises()
    expect(hivasok.map((h) => h.kulcs)).toContain('DELETE /api/szemelyek/3')
    expect(w.emitted('torolve')).toHaveLength(1)
  })
})
