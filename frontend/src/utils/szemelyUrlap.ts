import type { SzemelyDto, SzemelyKeres } from '../api/tipusok'

// A személyűrlap állapota: a beviteli mezők miatt minden érték szöveg (az üres mező üres szöveg)
export interface SzemelyUrlapAdat {
  vezeteknev: string
  keresztnev: string
  nem: 'M' | 'F' | 'U'
  szuletesiDatum: string
  halalozasiDatum: string
}

export function uresUrlap(alap: Partial<SzemelyUrlapAdat> = {}): SzemelyUrlapAdat {
  return { vezeteknev: '', keresztnev: '', nem: 'U', szuletesiDatum: '', halalozasiDatum: '', ...alap }
}

export function urlapSzemelybol(sz: SzemelyDto): SzemelyUrlapAdat {
  return {
    vezeteknev: sz.vezeteknev ?? '',
    keresztnev: sz.keresztnev ?? '',
    nem: sz.nem === 'M' || sz.nem === 'F' ? sz.nem : 'U',
    szuletesiDatum: sz.szuletesiDatum ?? '',
    halalozasiDatum: sz.halalozasiDatum ?? '',
  }
}

// A backend felé: a felesleges szóközök nélkül, az üres mező null (módosításkor ez törli a régi értéket)
export function keresUrlapbol(u: SzemelyUrlapAdat): SzemelyKeres {
  const ertek = (s: string) => s.trim().replace(/\s+/g, ' ') || null
  return {
    vezeteknev: ertek(u.vezeteknev),
    keresztnev: ertek(u.keresztnev),
    nem: u.nem,
    szuletesiDatum: ertek(u.szuletesiDatum),
    halalozasiDatum: ertek(u.halalozasiDatum),
  }
}

// Ugyanaz a szabály, mint a backend SzemelyKeres.normalizalt() metódusában (a backend is ellenőriz)
export function urlapHiba(u: SzemelyUrlapAdat): string | null {
  if (!u.vezeteknev.trim() && !u.keresztnev.trim()) return 'Legalább a vezeték- vagy a keresztnevet meg kell adni'
  return null
}
