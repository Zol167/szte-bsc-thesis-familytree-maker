import { describe, expect, it } from 'vitest'
import type { ProfilkepDto } from '../../api/tipusok'
import { keretHuzasbol, keretStilus, profilkepKivagas } from '../keret'

describe('címkekeret húzásból', () => {
  it('a kép méretéhez viszonyított keretet ad, bármelyik irányú húzásnál', () => {
    expect(keretHuzasbol(100, 50, 300, 250, 400, 500)).toEqual({ x: 0.25, y: 0.1, szelesseg: 0.5, magassag: 0.4 })
    expect(keretHuzasbol(300, 250, 100, 50, 400, 500)).toEqual({ x: 0.25, y: 0.1, szelesseg: 0.5, magassag: 0.4 })
  })

  it('a képen kívülre húzott keretet a kép széléhez szorítja', () => {
    expect(keretHuzasbol(-50, -10, 600, 120, 400, 200)).toEqual({ x: 0, y: 0, szelesseg: 1, magassag: 0.6 })
  })

  it('túl kicsi húzásnál (pl. kattintás) nincs keret', () => {
    expect(keretHuzasbol(100, 100, 102, 101, 400, 400)).toBeNull()
  })

  it('CSS pozíció százalékban', () => {
    expect(keretStilus({ x: 0.25, y: 0.1, szelesseg: 0.5, magassag: 0.4 })).toEqual({
      left: '25.000%',
      top: '10.000%',
      width: '50.000%',
      height: '40.000%',
    })
  })
})

describe('profilkép kivágása', () => {
  const alap: ProfilkepDto = { szemelyId: 1, kepId: 2, url: '/api/kepek/2/fajl', x: 0.25, y: 0.1, szelesseg: 0.5, magassag: 0.4, kepSzelesseg: 800, kepMagassag: 600 }

  it('ismert képméretnél pixelben adja a kivágást (torzításmentesen)', () => {
    expect(profilkepKivagas(alap)).toEqual({ viewBox: '200 60 400 240', kepSzelesseg: 800, kepMagassag: 600 })
  })

  it('ismeretlen méretnél egységnégyzetben', () => {
    expect(profilkepKivagas({ ...alap, kepSzelesseg: null, kepMagassag: null }).viewBox).toBe('0.25 0.1 0.5 0.4')
  })
})
