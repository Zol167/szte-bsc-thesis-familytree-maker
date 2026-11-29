import { vi } from 'vitest'
import type { CsaladDto, CsaladfaGrafDto, KepDto, SzemelyDto } from '../../api/tipusok'

// A backend helyettesítése a komponensteszteknél: "METÓDUS útvonal" → válasz.
// A válasz lehet érték (JSON), null (204 No Content), { statusz, torzs } (hiba), vagy függvény.
type Valasz = unknown
export function fetchHelyettesites(utvonalak: Record<string, Valasz | ((init?: RequestInit) => Valasz)>) {
  const hivasok: Array<{ kulcs: string; init?: RequestInit }> = []
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const kulcs = `${init?.method ?? 'GET'} ${url}`
    hivasok.push({ kulcs, init })
    const bejegyzes = utvonalak[kulcs]
    if (bejegyzes === undefined) {
      return new Response(JSON.stringify({ hiba: `Nem várt kérés: ${kulcs}` }), { status: 404 })
    }
    const valasz = typeof bejegyzes === 'function' ? (bejegyzes as (i?: RequestInit) => Valasz)(init) : bejegyzes
    if (valasz === null) return new Response(null, { status: 204 })
    if (typeof valasz === 'object' && valasz !== null && 'statusz' in valasz) {
      const { statusz, torzs } = valasz as { statusz: number; torzs: unknown }
      return new Response(JSON.stringify(torzs), { status: statusz })
    }
    return new Response(JSON.stringify(valasz), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fn)
  return { fn, hivasok }
}

export const szemely = (
  id: number,
  vezeteknev: string,
  keresztnev: string,
  nem: string,
  ev: number,
  halal: string | null = null,
): SzemelyDto => ({
  id,
  gedcomId: `@I${id}@`,
  keresztnev,
  vezeteknev,
  nem,
  szuletesiDatum: String(ev),
  szuletesiEv: ev,
  halalozasiDatum: halal,
})

// Kovács István ∞ Szabó Erzsébet → Kovács János ∞ Tóth Katalin → Kovács Ferenc
export const SZEMELYEK: SzemelyDto[] = [
  szemely(1, 'Kovács', 'István', 'M', 1842, '1910'),
  szemely(2, 'Szabó', 'Erzsébet', 'F', 1846, '1915'),
  szemely(3, 'Kovács', 'János', 'M', 1868),
  szemely(4, 'Tóth', 'Katalin', 'F', 1870),
  szemely(5, 'Kovács', 'Ferenc', 'M', 1892),
]

export const CSALADOK: CsaladDto[] = [
  { id: 10, gedcomId: '@F1@', hazassagDatum: '1866', szuloIdk: [1, 2], gyermekIdk: [3] },
  { id: 11, gedcomId: '@F2@', hazassagDatum: '1891', szuloIdk: [3, 4], gyermekIdk: [5] },
]

export const GRAF: CsaladfaGrafDto = {
  id: 1,
  nev: 'Kovács család',
  tulajdonos: 'demo',
  szemelyek: SZEMELYEK,
  csaladok: CSALADOK,
  profilkepek: [
    { szemelyId: 1, kepId: 7, url: '/api/kepek/7/fajl', x: 0.25, y: 0.1, szelesseg: 0.5, magassag: 0.4, kepSzelesseg: 800, kepMagassag: 600 },
  ],
}

export const KEP: KepDto = {
  id: 7,
  csaladfaId: 1,
  eredetiNev: 'csalad.jpg',
  mimeTipus: 'image/jpeg',
  szelesseg: 800,
  magassag: 600,
  leiras: 'Családi fotó',
  feltoltIdo: '2026-11-20T10:00:00',
  url: '/api/kepek/7/fajl',
  cimkek: [
    { szemelyId: 1, keresztnev: 'István', vezeteknev: 'Kovács', x: 0.25, y: 0.1, szelesseg: 0.5, magassag: 0.4, profilkep: true },
    { szemelyId: 2, keresztnev: 'Erzsébet', vezeteknev: 'Szabó', x: 0.6, y: 0.2, szelesseg: 0.2, magassag: 0.3, profilkep: false },
  ],
}

// Mutató (pointer) esemény küldése: a jsdom-ban nincs PointerEvent, és a test-utils nem tudja
// utólag beállítani az egérgomb tulajdonságot, ezért MouseEvent-ként, a konstruktorban adjuk át
export async function mutato(elem: Element, tipus: string, clientX = 0, clientY = 0) {
  elem.dispatchEvent(new MouseEvent(tipus, { bubbles: true, cancelable: true, clientX, clientY, button: 0 }))
  await Promise.resolve()
}
