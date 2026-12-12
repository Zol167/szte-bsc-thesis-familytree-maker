import type { CsaladDto, CsaladKeres } from '../api/tipusok'
import { leszarmazottak, osok } from './rokonsag'

// Rokoni kapcsolatok felvétele a GEDCOM családmodelljében. A kapcsolat nem közvetlen él két személy
// között, hanem egy család (legfeljebb két szülő + gyermekek), ezért egy új szülő, házastárs vagy
// gyermek felvétele mindig egyetlen családművelet: egy új család létrehozása, vagy egy meglévő bővítése.

export type KapcsolatTipus = 'szulo' | 'hazastars' | 'gyermek'

export type CsaladMuvelet =
  | { tipus: 'letrehozas'; keres: CsaladKeres }
  | { tipus: 'modositas'; csaladId: number; keres: CsaladKeres }

// Egy család, amelybe az új rokon kerülhet (csalad === null: új család)
export interface CelCsalad {
  csalad: CsaladDto | null
}

// A választható családok; az első az alapértelmezés.
//  - szülő: a személy olyan szülői családja, amelyben még legfeljebb egy szülő van (az új szülő
//    a meglévő párja lesz), különben egy új szülői család (pl. örökbefogadó vagy mostohaszülő);
//  - házastárs: új házasság, vagy egy egyszülős saját család (az új házastárs a gyermekek másik szülője lesz);
//  - gyermek: a személy bármelyik saját családja; új, egyszülős család csak akkor, ha még nincs ilyen.
export function celCsaladok(tipus: KapcsolatTipus, csaladok: CsaladDto[], szemelyId: number): CelCsalad[] {
  const uj: CelCsalad = { csalad: null }
  const sajat = csaladok.filter((cs) => cs.szuloIdk.includes(szemelyId))
  const elem = (cs: CsaladDto): CelCsalad => ({ csalad: cs })
  switch (tipus) {
    case 'szulo':
      return [...csaladok.filter((cs) => cs.gyermekIdk.includes(szemelyId) && cs.szuloIdk.length < 2).map(elem), uj]
    case 'hazastars':
      return [uj, ...sajat.filter((cs) => cs.szuloIdk.length === 1 && cs.gyermekIdk.length > 0).map(elem)]
    case 'gyermek':
      return sajat.some((cs) => cs.szuloIdk.length === 1) ? sajat.map(elem) : [...sajat.map(elem), uj]
  }
}

// Akik nem választhatók: maga a személy, a már meglévő ilyen rokonai, és akik körkörös rokonságot
// okoznának (a leszármazottja nem lehet a szülője, az őse nem lehet a gyermeke). A backend is ellenőriz.
export function kizartSzemelyek(tipus: KapcsolatTipus, csaladok: CsaladDto[], szemelyId: number): Set<number> {
  const kizart = new Set([szemelyId])
  const felvesz = (idk: Iterable<number>) => {
    for (const id of idk) kizart.add(id)
  }
  if (tipus === 'szulo') {
    felvesz(csaladok.filter((cs) => cs.gyermekIdk.includes(szemelyId)).flatMap((cs) => cs.szuloIdk))
    felvesz(leszarmazottak(csaladok, szemelyId))
  } else if (tipus === 'gyermek') {
    felvesz(csaladok.filter((cs) => cs.szuloIdk.includes(szemelyId)).flatMap((cs) => cs.gyermekIdk))
    felvesz(osok(csaladok, szemelyId))
  } else {
    felvesz(csaladok.filter((cs) => cs.szuloIdk.includes(szemelyId)).flatMap((cs) => cs.szuloIdk))
  }
  return kizart
}

// A kapcsolat felvétele a választott családdal; a meglévő család minden tagját megtartja
export function kapcsolatFelvetele(
  tipus: KapcsolatTipus,
  szemelyId: number,
  rokonId: number,
  cel: CsaladDto | null,
  hazassagDatum: string | null = null,
): CsaladMuvelet {
  if (rokonId === szemelyId) throw new Error('Egy személy nem lehet a saját rokona')
  if (cel === null) {
    const keres: CsaladKeres =
      tipus === 'szulo'
        ? { szuloIdk: [rokonId], gyermekIdk: [szemelyId], hazassagDatum: null }
        : tipus === 'hazastars'
          ? { szuloIdk: [szemelyId, rokonId], gyermekIdk: [], hazassagDatum }
          : { szuloIdk: [szemelyId], gyermekIdk: [rokonId], hazassagDatum: null }
    return { tipus: 'letrehozas', keres }
  }
  const keres: CsaladKeres = {
    szuloIdk: [...cel.szuloIdk],
    gyermekIdk: [...cel.gyermekIdk],
    hazassagDatum: cel.hazassagDatum,
  }
  if (tipus === 'gyermek') {
    keres.gyermekIdk.push(rokonId)
  } else {
    if (cel.szuloIdk.length >= 2) throw new Error('Ennek a családnak már két szülője van')
    keres.szuloIdk.push(rokonId)
    if (tipus === 'hazastars' && hazassagDatum) keres.hazassagDatum = hazassagDatum
  }
  const hiba = csaladKeresHiba(keres)
  if (hiba) throw new Error(hiba)
  return { tipus: 'modositas', csaladId: cel.id, keres }
}

// A backend CsaladKeres.ellenorzott() szabályai, hogy az űrlap mentés előtt jelezhessen
export function csaladKeresHiba(k: CsaladKeres): string | null {
  if (k.szuloIdk.length > 2) return 'Egy családnak legfeljebb két szülője lehet'
  if (k.szuloIdk.some((id) => k.gyermekIdk.includes(id))) {
    return 'Ugyanaz a személy nem lehet egyszerre szülő és gyermek ugyanabban a családban'
  }
  if (new Set([...k.szuloIdk, ...k.gyermekIdk]).size < 2) {
    return 'Egy családnak legalább két tagja kell legyen (két házastárs, vagy szülő és gyermek)'
  }
  return null
}

// "A", "A és B", "A, B és még 3 személy"
export function nevLista(idk: number[], nev: (id: number) => string, max = 2): string {
  const nevek = idk.slice(0, max).map(nev)
  if (idk.length > max) return `${nevek.join(', ')} és még ${idk.length - max} személy`
  return nevek.length === 2 ? `${nevek[0]} és ${nevek[1]}` : nevek.join(', ')
}

// A választható család leírása a párbeszédablakban
export function celCsaladFelirat(
  tipus: KapcsolatTipus,
  cel: CelCsalad,
  szemelyId: number,
  nev: (id: number) => string,
): string {
  const cs = cel.csalad
  if (cs === null) {
    if (tipus === 'hazastars') return 'Új házasság'
    return tipus === 'szulo' ? 'Új szülői család (a másik szülő ismeretlen)' : 'Új család (a másik szülő ismeretlen)'
  }
  if (tipus === 'szulo') {
    const testverek = cs.gyermekIdk.filter((id) => id !== szemelyId)
    const alap = cs.szuloIdk.length === 1 ? `${nev(cs.szuloIdk[0])} párjaként` : 'A meglévő szülői családba'
    return testverek.length > 0 ? `${alap} (${nevLista(testverek, nev)} szülője is lesz)` : alap
  }
  if (tipus === 'hazastars') return `${nevLista(cs.gyermekIdk, nev)} másik szülőjeként`
  const tars = cs.szuloIdk.find((id) => id !== szemelyId)
  return tars === undefined
    ? `Csak ${nev(szemelyId)} gyermekeként (a másik szülő ismeretlen)`
    : `${nev(szemelyId)} és ${nev(tars)} gyermekeként`
}
