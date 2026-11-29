import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import type { EgyezesListaDto } from '../../api/tipusok'
import ErtesitesekMenu from '../ErtesitesekMenu.vue'
import { szemely } from './tesztAdatok'

const lista: EgyezesListaDto = {
  olvasatlanDb: 1,
  egyezesek: [
    {
      id: 50,
      letrehozva: '2026-11-20T10:00:00',
      olvasott: false,
      sajatSzemely: szemely(1, 'Williams', 'Robert Eugene', 'M', 1822),
      sajatFaId: 0,
      sajatFaNev: 'Demo',
      masikSzemely: szemely(41, 'WILLIAMS', 'Robert Eugene', 'M', 1822),
      masikFaId: 6,
      masikFaNev: 'Williams-ág',
      masikTulajdonos: 'bela',
    },
    {
      id: 51,
      letrehozva: '2026-11-20T10:00:00',
      olvasott: true,
      sajatSzemely: szemely(3, 'Williams', 'Joe', 'M', 1861),
      sajatFaId: 0,
      sajatFaNev: 'Demo',
      masikSzemely: szemely(43, 'Williams', 'Joe', 'M', 1861),
      masikFaId: 6,
      masikFaNev: 'Williams-ág',
      masikTulajdonos: 'bela',
    },
  ],
}

describe('ErtesitesekMenu', () => {
  it('a jelvény az olvasatlan értesítések számát mutatja', () => {
    const w = mount(ErtesitesekMenu, { props: { lista } })
    expect(w.find('.jelveny').text()).toBe('1')
    expect(w.find('.ertesites-gomb').attributes('aria-label')).toBe('Értesítések, 1 olvasatlan')
    expect(w.find('.ertesites-panel').exists()).toBe(false)
  })

  it('megnyitva listázza az egyezéseket, az olvasatlant kiemelve', async () => {
    const w = mount(ErtesitesekMenu, { props: { lista } })
    await w.find('.ertesites-gomb').trigger('click')
    expect(w.emitted('megnyilt')).toHaveLength(1)
    const tetelek = w.findAll('.ertesites-lista li')
    expect(tetelek).toHaveLength(2)
    expect(tetelek[0].classes()).toContain('olvasatlan')
    expect(tetelek[0].text()).toContain('Williams Robert Eugene (1822)')
    expect(tetelek[0].text()).toContain('bela')
  })

  it('egy olvasatlan értesítésre kattintva olvasottnak jelöli, és megnyitja a saját személyt', async () => {
    const w = mount(ErtesitesekMenu, { props: { lista } })
    await w.find('.ertesites-gomb').trigger('click')
    await w.find('.ertesites-tetel').trigger('click')
    expect(w.emitted('olvasott')).toEqual([[50]])
    expect(w.emitted('megnyitas')).toEqual([[0, 1]])
    expect(w.find('.ertesites-panel').exists()).toBe(false)
  })

  it('a "Másik fa" a másik felhasználó fáját nyitja meg; olvasottnál nem jelöl újra', async () => {
    const w = mount(ErtesitesekMenu, { props: { lista } })
    await w.find('.ertesites-gomb').trigger('click')
    await w.findAll('.ertesites-lista li')[1].find('.gomb').trigger('click')
    expect(w.emitted('olvasott')).toBeUndefined()
    expect(w.emitted('megnyitas')).toEqual([[6, 43]])
  })

  it('"Mind olvasott"', async () => {
    const w = mount(ErtesitesekMenu, { props: { lista } })
    await w.find('.ertesites-gomb').trigger('click')
    await w.find('.ertesites-fejlec .gomb').trigger('click')
    expect(w.emitted('mindOlvasott')).toHaveLength(1)
  })

  it('üres lista: nincs jelvény, magyarázó szöveg', async () => {
    const w = mount(ErtesitesekMenu, { props: { lista: { olvasatlanDb: 0, egyezesek: [] } } })
    expect(w.find('.jelveny').exists()).toBe(false)
    await w.find('.ertesites-gomb').trigger('click')
    expect(w.find('.ertesites-panel').text()).toContain('Nincs értesítés')
  })
})
