import type { SzemelyDto } from '../api/tipusok'
import { teljesNev } from './formazas'

// Kis- és nagybetűtől, ékezettől független összehasonlításhoz: "Kovács Ödön" → "kovacs odon"
export function egyszerusit(szoveg: string): string {
  return szoveg.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

// Névkeresés a fa személyei között: minden beírt szónak szerepelnie kell a névben (bármilyen
// sorrendben). Előre kerülnek azok, akiknek a neve a keresett szöveggel kezdődik.
export function szemelyKereses(szemelyek: SzemelyDto[], kifejezes: string, max = 8): SzemelyDto[] {
  const szavak = egyszerusit(kifejezes).split(/\s+/).filter(Boolean)
  if (szavak.length === 0) return []
  const elso = szavak.join(' ')
  return szemelyek
    .map((sz) => ({ sz, nev: egyszerusit(teljesNev(sz)) }))
    .filter(({ nev }) => szavak.every((szo) => nev.includes(szo)))
    .sort(
      (a, b) =>
        Number(b.nev.startsWith(elso)) - Number(a.nev.startsWith(elso)) ||
        a.nev.localeCompare(b.nev, 'hu') ||
        (a.sz.szuletesiEv ?? 0) - (b.sz.szuletesiEv ?? 0),
    )
    .slice(0, max)
    .map(({ sz }) => sz)
}
