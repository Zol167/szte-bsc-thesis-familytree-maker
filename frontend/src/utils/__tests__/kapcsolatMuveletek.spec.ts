import { describe, expect, it } from 'vitest'
import type { CsaladDto } from '../../api/tipusok'
import {
  celCsaladFelirat,
  celCsaladok,
  csaladKeresHiba,
  kapcsolatFelvetele,
  kizartSzemelyek,
  nevLista,
} from '../kapcsolatMuveletek'

// Kovács István (1) ∞ Szabó Erzsébet (2) → Kovács János (3) ∞ Tóth Katalin (4) → Kovács Ferenc (5)
const F1: CsaladDto = { id: 10, gedcomId: '@F1@', hazassagDatum: '1866', szuloIdk: [1, 2], gyermekIdk: [3] }
const F2: CsaladDto = { id: 11, gedcomId: '@F2@', hazassagDatum: '1891', szuloIdk: [3, 4], gyermekIdk: [5] }
// Ferenc (5) gyermekei: Anna (6) és Béla (7), a másik szülő ismeretlen
const F3: CsaladDto = { id: 12, gedcomId: '@F3@', hazassagDatum: null, szuloIdk: [5], gyermekIdk: [6, 7] }
const CSALADOK = [F1, F2, F3]
const NEVEK: Record<number, string> = { 1: 'István', 2: 'Erzsébet', 3: 'János', 4: 'Katalin', 5: 'Ferenc', 6: 'Anna', 7: 'Béla', 8: 'Cecil' }
const nev = (id: number) => NEVEK[id]

describe('celCsaladok', () => {
  it('szülő: a hiányos szülői családba kerül, különben új családba', () => {
    expect(celCsaladok('szulo', CSALADOK, 6)).toEqual([{ csalad: F3 }, { csalad: null }])
    expect(celCsaladok('szulo', CSALADOK, 3)).toEqual([{ csalad: null }]) // F1-ben már két szülő van
    expect(celCsaladok('szulo', CSALADOK, 1)).toEqual([{ csalad: null }])
  })

  it('házastárs: alapból új házasság, vagy egy egyszülős család másik szülője', () => {
    expect(celCsaladok('hazastars', CSALADOK, 5)).toEqual([{ csalad: null }, { csalad: F3 }])
    expect(celCsaladok('hazastars', CSALADOK, 3)).toEqual([{ csalad: null }])
  })

  it('gyermek: a saját családok; új egyszülős család csak, ha még nincs', () => {
    expect(celCsaladok('gyermek', CSALADOK, 3)).toEqual([{ csalad: F2 }, { csalad: null }])
    expect(celCsaladok('gyermek', CSALADOK, 5)).toEqual([{ csalad: F3 }])
    expect(celCsaladok('gyermek', CSALADOK, 7)).toEqual([{ csalad: null }])
  })
})

describe('kizartSzemelyek', () => {
  it('kizárja önmagát, a meglévő rokonokat és a kört okozókat', () => {
    expect(kizartSzemelyek('szulo', CSALADOK, 3)).toEqual(new Set([3, 1, 2, 5, 6, 7]))
    expect(kizartSzemelyek('gyermek', CSALADOK, 3)).toEqual(new Set([3, 5, 1, 2]))
    expect(kizartSzemelyek('hazastars', CSALADOK, 3)).toEqual(new Set([3, 4]))
    expect(kizartSzemelyek('hazastars', CSALADOK, 8)).toEqual(new Set([8]))
  })
})

describe('kapcsolatFelvetele', () => {
  it('új család a kapcsolat típusa szerint', () => {
    expect(kapcsolatFelvetele('szulo', 3, 8, null)).toEqual({
      tipus: 'letrehozas',
      keres: { szuloIdk: [8], gyermekIdk: [3], hazassagDatum: null },
    })
    expect(kapcsolatFelvetele('hazastars', 3, 8, null, '1900')).toEqual({
      tipus: 'letrehozas',
      keres: { szuloIdk: [3, 8], gyermekIdk: [], hazassagDatum: '1900' },
    })
    expect(kapcsolatFelvetele('gyermek', 3, 8, null)).toEqual({
      tipus: 'letrehozas',
      keres: { szuloIdk: [3], gyermekIdk: [8], hazassagDatum: null },
    })
  })

  it('meglévő család bővítése, a többi tag megmarad', () => {
    expect(kapcsolatFelvetele('szulo', 6, 8, F3)).toEqual({
      tipus: 'modositas',
      csaladId: 12,
      keres: { szuloIdk: [5, 8], gyermekIdk: [6, 7], hazassagDatum: null },
    })
    expect(kapcsolatFelvetele('hazastars', 5, 8, F3, '1920')).toMatchObject({ keres: { szuloIdk: [5, 8], hazassagDatum: '1920' } })
    expect(kapcsolatFelvetele('gyermek', 3, 8, F2)).toEqual({
      tipus: 'modositas',
      csaladId: 11,
      keres: { szuloIdk: [3, 4], gyermekIdk: [5, 8], hazassagDatum: '1891' },
    })
    // az eredeti család nem változik
    expect(F2.gyermekIdk).toEqual([5])
  })

  it('hibás kapcsolatot nem enged', () => {
    expect(() => kapcsolatFelvetele('szulo', 3, 8, F1)).toThrow('már két szülője van')
    expect(() => kapcsolatFelvetele('gyermek', 3, 3, null)).toThrow('saját rokona')
    expect(() => kapcsolatFelvetele('gyermek', 3, 4, F2)).toThrow('egyszerre szülő és gyermek')
  })
})

describe('csaladKeresHiba', () => {
  it('a backend szabályai', () => {
    expect(csaladKeresHiba({ szuloIdk: [1, 2], gyermekIdk: [3], hazassagDatum: null })).toBeNull()
    expect(csaladKeresHiba({ szuloIdk: [1, 2], gyermekIdk: [], hazassagDatum: null })).toBeNull()
    expect(csaladKeresHiba({ szuloIdk: [], gyermekIdk: [3, 4], hazassagDatum: null })).toBeNull()
    expect(csaladKeresHiba({ szuloIdk: [1, 2, 3], gyermekIdk: [], hazassagDatum: null })).toContain('legfeljebb két szülője')
    expect(csaladKeresHiba({ szuloIdk: [1], gyermekIdk: [1, 2], hazassagDatum: null })).toContain('egyszerre szülő és gyermek')
    expect(csaladKeresHiba({ szuloIdk: [1], gyermekIdk: [], hazassagDatum: null })).toContain('legalább két tagja')
  })
})

describe('feliratok', () => {
  it('nevLista', () => {
    expect(nevLista([6], nev)).toBe('Anna')
    expect(nevLista([6, 7], nev)).toBe('Anna és Béla')
    expect(nevLista([1, 2, 3, 4], nev)).toBe('István, Erzsébet és még 2 személy')
  })

  it('a választható családok leírása', () => {
    expect(celCsaladFelirat('szulo', { csalad: F3 }, 6, nev)).toBe('Ferenc párjaként (Béla szülője is lesz)')
    expect(celCsaladFelirat('szulo', { csalad: null }, 6, nev)).toBe('Új szülői család (a másik szülő ismeretlen)')
    expect(celCsaladFelirat('hazastars', { csalad: F3 }, 5, nev)).toBe('Anna és Béla másik szülőjeként')
    expect(celCsaladFelirat('hazastars', { csalad: null }, 5, nev)).toBe('Új házasság')
    expect(celCsaladFelirat('gyermek', { csalad: F2 }, 3, nev)).toBe('János és Katalin gyermekeként')
    expect(celCsaladFelirat('gyermek', { csalad: F3 }, 5, nev)).toBe('Csak Ferenc gyermekeként (a másik szülő ismeretlen)')
  })
})
