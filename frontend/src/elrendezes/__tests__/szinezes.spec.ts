import { describe, expect, it } from 'vitest'
import { CSALAD_SZINEK, csaladSzinezes, elrendezes } from '..'
import { SZIN_TAVOLSAG, utkozoCsaladok } from '../szinezes'
import type { CsaladVonal } from '../tipusok'
import kovacsGraf from './adatok/kovacs-graf.json'

const vonal = (csaladId: number, x1: number, x2: number, y1 = 0, y2 = 50): CsaladVonal => ({
  csaladId,
  hazassag: null,
  leszarmazas: 'M 0 0',
  doboz: { x1, y1, x2, y2 },
})

describe('a családi vonalak színezése', () => {
  it('a távolságmátrix szimmetrikus, és a palettával egyező méretű', () => {
    expect(SZIN_TAVOLSAG).toHaveLength(CSALAD_SZINEK.length)
    SZIN_TAVOLSAG.forEach((sor, i) => {
      expect(sor).toHaveLength(CSALAD_SZINEK.length)
      sor.forEach((d, j) => expect(d).toBe(SZIN_TAVOLSAG[j][i]))
      expect(sor[i]).toBe(0)
    })
  })

  it('egymást átfedő vonalú családok különböző színt kapnak', () => {
    const szin = csaladSzinezes([vonal(1, 0, 100), vonal(2, 50, 150)], [])
    expect(szin.get(1)).not.toBe(szin.get(2))
  })

  it('a kölcsönösen átfedő családok a lehető legtávolabbi színeket kapják', () => {
    const szin = csaladSzinezes([vonal(1, 0, 100), vonal(2, 20, 120), vonal(3, 40, 140)], [])
    const szinek = [1, 2, 3].map((id) => szin.get(id)!)
    expect(new Set(szinek).size).toBe(3)
    // a legrosszabb pár is jóval a hasonló színek (pl. narancs–okker: 1,7) fölött van
    let legkisebb = Infinity
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) legkisebb = Math.min(legkisebb, SZIN_TAVOLSAG[szinek[i]][szinek[j]])
    expect(legkisebb).toBeGreaterThanOrEqual(10)
  })

  it('a nem ütköző családok az első színt kapják', () => {
    const szin = csaladSzinezes([vonal(1, 0, 100), vonal(2, 500, 600)], [])
    expect(szin.get(1)).toBe(0)
    expect(szin.get(2)).toBe(0)
  })

  it('a közös személyű családok (pl. két házasság) is ütköznek', () => {
    const csaladok = [
      { id: 1, szuloIdk: [10, 11], gyermekIdk: [] },
      { id: 2, szuloIdk: [10, 12], gyermekIdk: [] },
    ]
    expect(utkozoCsaladok([vonal(1, 0, 10), vonal(2, 500, 510)], csaladok).get(1)).toEqual(new Set([2]))
  })

  it('a Kovács családban minden ütköző családpár különböző színű, és az eredmény determinisztikus', () => {
    const e = elrendezes(kovacsGraf)
    const szin = csaladSzinezes(e.vonalak, kovacsGraf.csaladok)
    for (const [id, szomszedok] of utkozoCsaladok(e.vonalak, kovacsGraf.csaladok)) {
      for (const sz of szomszedok) expect(szin.get(id)).not.toBe(szin.get(sz))
    }
    expect(csaladSzinezes(e.vonalak, kovacsGraf.csaladok)).toEqual(szin)
  })
})
