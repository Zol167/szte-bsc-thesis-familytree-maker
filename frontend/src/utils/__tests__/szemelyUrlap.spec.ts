import { describe, expect, it } from 'vitest'
import { szemely } from '../../components/__tests__/tesztAdatok'
import { keresUrlapbol, uresUrlap, urlapHiba, urlapSzemelybol } from '../szemelyUrlap'

describe('szemelyUrlap', () => {
  it('a mezőkből kérés: szóközök nélkül, az üres mező null', () => {
    const urlap = uresUrlap({ vezeteknev: '  Kovács ', keresztnev: 'Ödön   Béla', nem: 'M', szuletesiDatum: ' 12 MAR  1842 ' })
    expect(keresUrlapbol(urlap)).toEqual({
      vezeteknev: 'Kovács',
      keresztnev: 'Ödön Béla',
      nem: 'M',
      szuletesiDatum: '12 MAR 1842',
      halalozasiDatum: null,
    })
  })

  it('egy személy adataiból kitöltött űrlap; az ismeretlen nem "U"', () => {
    expect(urlapSzemelybol(szemely(1, 'Kovács', 'István', 'M', 1842, '1910'))).toEqual({
      vezeteknev: 'Kovács',
      keresztnev: 'István',
      nem: 'M',
      szuletesiDatum: '1842',
      halalozasiDatum: '1910',
    })
    expect(urlapSzemelybol({ ...szemely(2, 'X', 'Y', 'M', 1900), nem: null, vezeteknev: null }).nem).toBe('U')
  })

  it('legalább az egyik nevet meg kell adni', () => {
    expect(urlapHiba(uresUrlap())).toContain('Legalább a vezeték- vagy a keresztnevet')
    expect(urlapHiba(uresUrlap({ keresztnev: '  ' }))).not.toBeNull()
    expect(urlapHiba(uresUrlap({ keresztnev: 'Anna' }))).toBeNull()
  })
})
