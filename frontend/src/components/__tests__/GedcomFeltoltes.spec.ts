import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import GedcomFeltoltes from '../GedcomFeltoltes.vue'
import { fetchHelyettesites } from './tesztAdatok'

const osszegzes = { id: 9, nev: 'kovacs-csalad', tulajdonos: 'anna', importIdo: '2026-11-20T10:00:00', szemelyDb: 39, csaladDb: 16, egyezesDb: 2 }

async function fajlKivalasztasa(w: ReturnType<typeof mount>, fajl: File) {
  const input = w.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: [fajl] })
  await input.trigger('change')
}

afterEach(() => vi.unstubAllGlobals())

describe('GedcomFeltoltes', () => {
  it('a fájlnévből javasol nevet, és multipart kérést küld a mezőkkel', async () => {
    const { hivasok } = fetchHelyettesites({ 'POST /api/csaladfak': osszegzes })
    const w = mount(GedcomFeltoltes, { props: { alapTulajdonos: 'anna' } })
    await fajlKivalasztasa(w, new File(['0 HEAD\n0 TRLR\n'], 'kovacs-csalad.ged'))
    expect((w.find('.mezo input').element as HTMLInputElement).value).toBe('kovacs-csalad')

    await w.find('form').trigger('submit')
    await flushPromises()
    const torzs = hivasok[0].init!.body as FormData
    expect(hivasok[0].kulcs).toBe('POST /api/csaladfak')
    expect(torzs.get('nev')).toBe('kovacs-csalad')
    expect(torzs.get('tulajdonos')).toBe('anna')
    expect((torzs.get('fajl') as File).name).toBe('kovacs-csalad.ged')

    expect(w.find('.eredmeny').text()).toContain('39 személy, 16 család')
    expect(w.find('.eredmeny').text()).toContain('2 lehetséges egyezést')
    await w.find('.gomb.elsodleges').trigger('click')
    expect(w.emitted('importalva')).toEqual([[osszegzes]])
  })

  it('a backend hibaüzenetét megjeleníti', async () => {
    fetchHelyettesites({ 'POST /api/csaladfak': { statusz: 400, torzs: { hiba: 'Érvénytelen szintszám: X (2. sor)' } } })
    const w = mount(GedcomFeltoltes, { props: { alapTulajdonos: 'anna' } })
    await fajlKivalasztasa(w, new File(['hibás'], 'hibas.ged'))
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.find('[role="alert"]').text()).toBe('Érvénytelen szintszám: X (2. sor)')
  })

  it('fájl nélkül nem küldhető', () => {
    const w = mount(GedcomFeltoltes, { props: { alapTulajdonos: 'anna' } })
    expect(w.find('button[type="submit"]').attributes('disabled')).toBeDefined()
  })

  it('az eredményben a felismert kódolás és a fájl hiányosságainak kezelése', async () => {
    fetchHelyettesites({
      'POST /api/csaladfak': {
        ...osszegzes,
        karakterkeszlet: 'ANSEL',
        figyelmeztetesek: ['1 hivatkozás nem létező személyre mutat, kihagytuk: @I404@'],
      },
    })
    const w = mount(GedcomFeltoltes, { props: { alapTulajdonos: 'anna' } })
    await fajlKivalasztasa(w, new File(['0 HEAD\n0 TRLR\n'], 'regi.ged'))
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.find('.eredmeny').text()).toContain('Karakterkódolás: ANSEL')
    expect(w.find('.import-figyelmeztetesek li').text()).toBe('1 hivatkozás nem létező személyre mutat, kihagytuk: @I404@')
  })
})
