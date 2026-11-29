import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { elrendezes } from '../../elrendezes'
import CsaladfaNezet from '../CsaladfaNezet.vue'
import { GRAF, mutato } from './tesztAdatok'

function nezet() {
  return mount(CsaladfaNezet, { props: { graf: GRAF, elrendezes: elrendezes(GRAF) } })
}

const reteg = (w: ReturnType<typeof nezet>) => w.find('.nezet-reteg').attributes('style')

describe('CsaladfaNezet', () => {
  it('kattintás egy kártyán kiválasztja a személyt', async () => {
    const w = nezet()
    await mutato(w.find('[data-szemely-id="3"]').element, 'pointerdown', 10, 10)
    await mutato(w.element, 'pointerup', 11, 10)
    expect(w.emitted('kivalaszt')).toEqual([[3]])
  })

  it('kattintás a háttéren törli a kiválasztást', async () => {
    const w = nezet()
    await mutato(w.find('svg').element, 'pointerdown', 10, 10)
    await mutato(w.element, 'pointerup', 10, 10)
    expect(w.emitted('kivalaszt')).toEqual([[null]])
  })

  it('húzás mozgatja a rajzot, és nem számít kattintásnak', async () => {
    const w = nezet()
    const elotte = reteg(w)
    await mutato(w.find('[data-szemely-id="3"]').element, 'pointerdown', 10, 10)
    await mutato(w.element, 'pointermove', 60, 40)
    await mutato(w.element, 'pointerup', 60, 40)
    expect(w.emitted('kivalaszt')).toBeUndefined()
    expect(reteg(w)).not.toBe(elotte)
    expect(reteg(w)).toContain('translate(50px, 30px)')
  })

  it('a nagyító gombok változtatják a nagyítást', async () => {
    const w = nezet()
    await w.find('button[aria-label="Nagyítás"]').trigger('click')
    expect(w.find('.nagyitas-merteke').text()).toBe('125%')
    await w.find('button[aria-label="Kicsinyítés"]').trigger('click')
    expect(w.find('.nagyitas-merteke').text()).toBe('100%')
  })

  it('billentyűzet: Enter a kártyán kiválaszt, a + nagyít', async () => {
    const w = nezet()
    await w.find('[data-szemely-id="5"]').trigger('keydown', { key: 'Enter' })
    expect(w.emitted('kivalaszt')).toEqual([[5]])
    await w.trigger('keydown', { key: '+' })
    expect(w.find('.nagyitas-merteke').text()).toBe('125%')
  })

  it('egy személy fölé víve kiemeli a családjait, a többi elhalványul', async () => {
    const w = nezet()
    await w.find('[data-szemely-id="1"] .hatter').trigger('pointermove')
    expect(w.find('[data-csalad-id="10"]').classes()).toContain('kiemelt')
    expect(w.find('[data-csalad-id="11"]').classes()).toContain('halvany')
    expect(w.find('[data-szemely-id="5"]').classes()).toContain('halvany')
    await w.trigger('pointerleave')
    expect(w.find('[data-szemely-id="5"]').classes()).not.toContain('halvany')
  })
})
