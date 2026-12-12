import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchHelyettesites } from '../../components/__tests__/tesztAdatok'
import { csaladfaGraf, csaladModositasa, felhasznaloBeallitasa, szemelyTorlese, uresFa } from '../kliens'

afterEach(() => {
  felhasznaloBeallitasa('')
  vi.unstubAllGlobals()
})

const fejlec = (init?: RequestInit) => new Headers(init?.headers).get('X-Felhasznalo')

describe('kliens: a felhasználó a módosító kérésekben', () => {
  it('URL-kódolva küldi (a HTTP-fejléc nem vihet ékezetes betűt), a lekérdezésekben nem', async () => {
    const { hivasok } = fetchHelyettesites({
      'DELETE /api/szemelyek/3': null,
      'GET /api/csaladfak/1/graf': { id: 1 },
      'PUT /api/csaladok/10': { id: 10 },
    })
    felhasznaloBeallitasa('  Kovács Ödön ')
    await szemelyTorlese(3)
    await csaladfaGraf(1)
    await csaladModositasa(10, { szuloIdk: [1, 2], gyermekIdk: [3], hazassagDatum: null })

    expect(fejlec(hivasok[0].init)).toBe('Kov%C3%A1cs%20%C3%96d%C3%B6n')
    expect(decodeURIComponent(fejlec(hivasok[0].init)!)).toBe('Kovács Ödön')
    expect(fejlec(hivasok[1].init)).toBeNull()
    expect(fejlec(hivasok[2].init)).toBe('Kov%C3%A1cs%20%C3%96d%C3%B6n')
    expect(new Headers(hivasok[2].init?.headers).get('Content-Type')).toBe('application/json')
    expect(JSON.parse(hivasok[2].init!.body as string)).toEqual({ szuloIdk: [1, 2], gyermekIdk: [3], hazassagDatum: null })
  })

  it('felhasználó nélkül nincs fejléc (a backend 403-mal elutasítja)', async () => {
    const { hivasok } = fetchHelyettesites({ 'DELETE /api/szemelyek/3': { statusz: 403, torzs: { hiba: 'A szerkesztéshez meg kell adni a felhasználót' } } })
    await expect(szemelyTorlese(3)).rejects.toMatchObject({ statusz: 403, message: 'A szerkesztéshez meg kell adni a felhasználót' })
    expect(fejlec(hivasok[0].init)).toBeNull()
  })

  it('az új fa a megadott tulajdonos nevében jön létre', async () => {
    const { hivasok } = fetchHelyettesites({ 'POST /api/csaladfak': { id: 5 } })
    felhasznaloBeallitasa('anna')
    await uresFa('Saját fa', 'Béla')
    expect(fejlec(hivasok[0].init)).toBe('B%C3%A9la')
    expect(JSON.parse(hivasok[0].init!.body as string)).toEqual({ nev: 'Saját fa' })
  })
})
