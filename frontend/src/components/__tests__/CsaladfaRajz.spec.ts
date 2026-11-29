import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { elrendezes } from '../../elrendezes'
import CsaladfaRajz from '../CsaladfaRajz.vue'
import { CSALADOK, GRAF, SZEMELYEK } from './tesztAdatok'

const e = elrendezes({ szemelyek: SZEMELYEK, csaladok: CSALADOK })
const alapProps = {
  elrendezes: e,
  szemelyek: new Map(SZEMELYEK.map((sz) => [sz.id, sz])),
  csaladok: new Map(CSALADOK.map((cs) => [cs.id, cs])),
  profilkepek: new Map(GRAF.profilkepek.map((p) => [p.szemelyId, p])),
}

// A rajz egy <g> csoport; a valóságban a CsaladfaNezet <svg> eleme veszi körül
function rajzol(props: Record<string, unknown> = {}) {
  return mount(defineComponent({ render: () => h('svg', [h(CsaladfaRajz, { ...alapProps, ...props })]) }))
}

describe('CsaladfaRajz', () => {
  it('minden személyhez egy kártya és minden családhoz egy vonalcsoport, natív SVG elemekből', () => {
    const rajz = rajzol()
    expect(rajz.findAll('g.szemely-kartya')).toHaveLength(5)
    expect(rajz.findAll('g.csalad-vonal')).toHaveLength(2)
    expect(rajz.findAll('path.hazassag')).toHaveLength(2)
    expect(rajz.findAll('path.leszarmazas')).toHaveLength(2)
    expect(rajz.find('[data-szemely-id="3"]').exists()).toBe(true)
  })

  it('a kártyák a kiszámított koordinátákra kerülnek, a nevek magyar sorrendben', () => {
    const rajz = rajzol()
    const kartya = rajz.find('[data-szemely-id="2"]')
    const hely = e.szemelyek.find((h) => h.id === 2)!
    expect(kartya.attributes('transform')).toBe(`translate(${hely.x} ${hely.y})`)
    expect(kartya.find('.vezeteknev').text()).toBe('Szabó')
    expect(kartya.find('.keresztnev').text()).toBe('Erzsébet')
    expect(kartya.find('.evek').text()).toBe('1846–1915')
    expect(kartya.classes()).toContain('no')
  })

  it('a családi vonalak a színezés szerinti osztályt kapják, kikapcsolt színezésnél egyszínűek', () => {
    expect(rajzol({ szinek: new Map([[10, 2], [11, 5]]) }).find('[data-csalad-id="10"]').classes()).toContain('csalad-szin-2')
    expect(rajzol().find('[data-csalad-id="10"]').classes()).toContain('egyszinu')
  })

  it('a vonalcsoport felirata megnevezi a házaspárt és a házasság évét', () => {
    expect(rajzol().find('[data-csalad-id="10"] title').text()).toBe('Kovács István és Szabó Erzsébet családja (házasság: 1866)')
  })

  it('profilkép: a fotó kivágása (viewBox), egyébként monogram', () => {
    const rajz = rajzol()
    const profil = rajz.find('[data-szemely-id="1"] svg.profilkep')
    expect(profil.attributes('viewBox')).toBe('200 60 400 240')
    expect(profil.find('image').attributes('href')).toBe('/api/kepek/7/fajl')
    expect(rajz.find('[data-szemely-id="2"] .monogram text').text()).toBe('SE')
  })

  it('kiválasztás és kiemelés: a nem kiemelt elemek halványak', () => {
    const rajz = rajzol({ kivalasztottId: 3, kiemeltSzemelyek: new Set([1, 2, 3]), kiemeltCsaladok: new Set([10]) })
    expect(rajz.find('[data-szemely-id="3"]').classes()).toContain('kivalasztott')
    expect(rajz.findAll('.szemely-kartya.halvany').map((k) => k.attributes('data-szemely-id'))).toEqual(['4', '5'])
    expect(rajz.find('[data-csalad-id="10"]').classes()).toContain('kiemelt')
    expect(rajz.find('[data-csalad-id="11"]').classes()).toContain('halvany')
  })

  it('a kártyák billentyűzettel is elérhetők', () => {
    const kartya = rajzol().find('[data-szemely-id="1"]')
    expect(kartya.attributes('tabindex')).toBe('0')
    expect(kartya.attributes('aria-label')).toBe('Kovács István, 1842–1910')
  })
})
