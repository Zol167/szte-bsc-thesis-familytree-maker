import { describe, expect, it } from 'vitest'
import { eltolas, illesztes, kozepre, MAX_SKALA, MIN_SKALA, nagyitasPontKorul } from '../nagyitas'

describe('nézet: nagyítás és eltolás', () => {
  it('a mutató alatti rajzpont nagyítás után is a mutató alatt marad', () => {
    const n = { skala: 0.8, x: 30, y: -20 }
    const [px, py] = [400, 250]
    const rajzX = (px - n.x) / n.skala
    const rajzY = (py - n.y) / n.skala
    const uj = nagyitasPontKorul(n, 1.25, px, py)
    expect(uj.skala).toBeCloseTo(1, 9)
    expect(rajzX * uj.skala + uj.x).toBeCloseTo(px, 9)
    expect(rajzY * uj.skala + uj.y).toBeCloseTo(py, 9)
  })

  it('a nagyítás a megengedett tartományban marad', () => {
    expect(nagyitasPontKorul({ skala: 2.5, x: 0, y: 0 }, 10, 0, 0).skala).toBe(MAX_SKALA)
    expect(nagyitasPontKorul({ skala: 0.2, x: 0, y: 0 }, 0.01, 0, 0).skala).toBe(MIN_SKALA)
  })

  it('a beillesztés az egész rajzot a nézetbe teszi, vízszintesen középre', () => {
    const n = illesztes(2000, 900, 1000, 600, 20)
    expect(n.skala).toBeCloseTo(0.48, 9) // (1000 − 40) / 2000
    expect(2000 * n.skala + 2 * n.x).toBeCloseTo(1000, 9)
    expect(900 * n.skala + n.y).toBeLessThanOrEqual(600)
  })

  it('a kis rajzot nem nagyítja a természetes méret fölé', () => {
    expect(illesztes(300, 200, 1600, 900).skala).toBe(1)
  })

  it('egy rajzpontot a nézet közepére visz', () => {
    const n = kozepre({ skala: 0.5, x: 0, y: 0 }, 1000, 400, 800, 600)
    expect(1000 * n.skala + n.x).toBe(400)
    expect(400 * n.skala + n.y).toBe(300)
  })

  it('eltolás', () => {
    expect(eltolas({ skala: 1, x: 10, y: 20 }, 5, -5)).toEqual({ skala: 1, x: 15, y: 15 })
  })
})
