import type { CsaladDto } from '../api/tipusok'

export interface Hazastars {
  id: number
  csaladId: number
  hazassagDatum: string | null
}

export interface Rokonsag {
  szulok: number[]
  hazastarsak: Hazastars[]
  gyermekek: number[]
  testverek: number[] // féltestvérekkel együtt
}

// Egy személy közvetlen rokonai a gráf családjaiból
export function rokonsag(csaladok: CsaladDto[], id: number): Rokonsag {
  const egyedi = (idk: number[]) => [...new Set(idk)].filter((x) => x !== id)
  const szuloCsaladok = csaladok.filter((cs) => cs.gyermekIdk.includes(id))
  const sajatCsaladok = csaladok.filter((cs) => cs.szuloIdk.includes(id))
  const szulok = egyedi(szuloCsaladok.flatMap((cs) => cs.szuloIdk))
  return {
    szulok,
    hazastarsak: sajatCsaladok.flatMap((cs) =>
      cs.szuloIdk.filter((p) => p !== id).map((p) => ({ id: p, csaladId: cs.id, hazassagDatum: cs.hazassagDatum })),
    ),
    gyermekek: egyedi(sajatCsaladok.flatMap((cs) => cs.gyermekIdk)),
    // bármelyik szülő bármelyik családjának gyermekei (így a féltestvérek is)
    testverek: egyedi(
      csaladok.filter((cs) => cs.szuloIdk.some((p) => szulok.includes(p))).flatMap((cs) => cs.gyermekIdk),
    ),
  }
}

// Az összes ős (felfelé) vagy leszármazott (lefelé) szélességi bejárással; a személy maga nincs benne.
// Ősvesztésnél egy ős csak egyszer szerepel, körkörös adatnál sem akad el.
export function osok(csaladok: CsaladDto[], id: number): Set<number> {
  return bejaras(id, (szemely) =>
    csaladok.filter((cs) => cs.gyermekIdk.includes(szemely)).flatMap((cs) => cs.szuloIdk),
  )
}

export function leszarmazottak(csaladok: CsaladDto[], id: number): Set<number> {
  return bejaras(id, (szemely) =>
    csaladok.filter((cs) => cs.szuloIdk.includes(szemely)).flatMap((cs) => cs.gyermekIdk),
  )
}

function bejaras(kezdo: number, kovetkezok: (id: number) => number[]): Set<number> {
  const talalt = new Set<number>()
  const sor = [kezdo]
  while (sor.length > 0) {
    for (const k of kovetkezok(sor.shift()!)) {
      if (k !== kezdo && !talalt.has(k)) {
        talalt.add(k)
        sor.push(k)
      }
    }
  }
  return talalt
}

// A kiemelt személyeket összekötő családok: van szülőjük és gyermekük is a halmazban
export function osszekotoCsaladok(csaladok: CsaladDto[], szemelyek: Set<number>): Set<number> {
  return new Set(
    csaladok
      .filter((cs) => cs.szuloIdk.some((p) => szemelyek.has(p)) && cs.gyermekIdk.some((gy) => szemelyek.has(gy)))
      .map((cs) => cs.id),
  )
}
