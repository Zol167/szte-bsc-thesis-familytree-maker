import { describe, expect, it } from 'vitest'
import type { CsaladDto } from '../../api/tipusok'
import { leszarmazottak, osok, osszekotoCsaladok, rokonsag } from '../rokonsag'

const cs = (id: number, szuloIdk: number[], gyermekIdk: number[], hazassagDatum: string | null = null): CsaladDto => ({
  id,
  gedcomId: null,
  hazassagDatum,
  szuloIdk,
  gyermekIdk,
})

// 1+2 → 3, 4;  3+5 → 6;  3+7 → 8 (második házasság);  4+9 → 10;  6+10 → 11 (unokatestvérek)
const csaladok = [
  cs(100, [1, 2], [3, 4]),
  cs(101, [3, 5], [6], '1920'),
  cs(102, [3, 7], [8], '1930'),
  cs(103, [4, 9], [10]),
  cs(104, [6, 10], [11]),
]

describe('rokonság', () => {
  it('szülők, házastársak (házasságonként), gyermekek, testvérek', () => {
    const r = rokonsag(csaladok, 3)
    expect(r.szulok).toEqual([1, 2])
    expect(r.hazastarsak).toEqual([
      { id: 5, csaladId: 101, hazassagDatum: '1920' },
      { id: 7, csaladId: 102, hazassagDatum: '1930' },
    ])
    expect(r.gyermekek).toEqual([6, 8])
    expect(r.testverek).toEqual([4])
  })

  it('féltestvérek is testvérek', () => {
    expect(rokonsag(csaladok, 6).testverek).toEqual([8])
  })

  it('ősök: ősvesztésnél a közös ős egyszer szerepel', () => {
    expect(osok(csaladok, 11)).toEqual(new Set([6, 10, 3, 5, 4, 9, 1, 2]))
  })

  it('leszármazottak', () => {
    expect(leszarmazottak(csaladok, 1)).toEqual(new Set([3, 4, 6, 8, 10, 11]))
  })

  it('körkörös adatnál sem akad el', () => {
    const kor = [cs(1, [1], [2]), cs(2, [2], [1])]
    expect(osok(kor, 1)).toEqual(new Set([2]))
  })

  it('a kiemelt személyeket összekötő családok', () => {
    const kiemelt = new Set([11, ...osok(csaladok, 11)])
    expect(osszekotoCsaladok(csaladok, kiemelt)).toEqual(new Set([100, 101, 103, 104]))
  })
})
