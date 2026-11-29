import { describe, expect, it } from 'vitest'
import type { SzemelyDto } from '../../api/tipusok'
import { egyszerusit, szemelyKereses } from '../kereses'

const sz = (id: number, vezeteknev: string, keresztnev: string, szuletesiEv: number | null = null): SzemelyDto => ({
  id,
  gedcomId: null,
  keresztnev,
  vezeteknev,
  nem: null,
  szuletesiDatum: null,
  szuletesiEv,
  halalozasiDatum: null,
})

const szemelyek = [
  sz(1, 'Kovács', 'István', 1842),
  sz(2, 'Horváth', 'Ödön', 1921),
  sz(3, 'Kovács', 'Éva', 1923),
  sz(4, 'Szűts', 'Ágnes', 1924),
  sz(5, 'Tóth', 'Katalin Kovács'),
]

describe('névkeresés', () => {
  it('ékezet- és kisbetűfüggetlen', () => {
    expect(egyszerusit('Horváth Ödön')).toBe('horvath odon')
    expect(szemelyKereses(szemelyek, 'odon').map((s) => s.id)).toEqual([2])
    expect(szemelyKereses(szemelyek, 'SZUTS').map((s) => s.id)).toEqual([4])
  })

  it('minden szónak szerepelnie kell, bármilyen sorrendben', () => {
    expect(szemelyKereses(szemelyek, 'éva kovács').map((s) => s.id)).toEqual([3])
  })

  it('előre kerülnek, akiknek a neve a keresett szöveggel kezdődik', () => {
    expect(szemelyKereses(szemelyek, 'kovacs').map((s) => s.id)).toEqual([3, 1, 5])
  })

  it('üres keresésre nincs találat, és legfeljebb max találatot ad', () => {
    expect(szemelyKereses(szemelyek, '   ')).toEqual([])
    expect(szemelyKereses(szemelyek, 'a', 2)).toHaveLength(2)
  })
})
