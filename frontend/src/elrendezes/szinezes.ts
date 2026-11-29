import type { BemenetiCsalad, CsaladVonal, Doboz } from './tipusok'

// A családi vonalak színei (kategorikus paletta). Mind a 7 szín legalább 3:1 kontrasztú a háttéren
// (#f4f1ea), így a vékony vonalak is jól látszanak. A színlátás-szimulációval mért ΔE értékek
// alapján 7 színből nem lehet mindegyik pár megkülönböztethető; ezért nem a sorrend, hanem a
// távolságmátrix dönt: az ütköző családok a lehető legtávolabbi színeket kapják.
export const CSALAD_SZINEK = ['#2a78d6', '#c4501c', '#0f8a63', '#9c6b00', '#c24a7c', '#3f7f00', '#6250d6']

// Két szín észlelt távolsága: min(normál látás, legrosszabb protan/deutan színtévesztő szimuláció)
// OKLab ΔE×100 (a dataviz palettaellenőrzőjével számolva, a #f4f1ea háttérhez)
export const SZIN_TAVOLSAG: number[][] = [
  [0, 26.4, 19.3, 26.6, 14.5, 26.5, 4.5],
  [26.4, 0, 9.7, 1.7, 10.9, 5.6, 28.6],
  [19.3, 9.7, 0, 9.1, 3.4, 8.1, 22.0],
  [26.6, 1.7, 9.1, 0, 11.2, 2.2, 29.6],
  [14.5, 10.9, 3.4, 11.2, 0, 11.1, 15.7],
  [26.5, 5.6, 8.1, 2.2, 11.1, 0, 29.1],
  [4.5, 28.6, 22.0, 29.6, 15.7, 29.1, 0],
]

// Két család ütközik, ha a vonalaik befoglaló téglalapjai (kis ráhagyással) átfedik egymást
// – ilyenkor a vonalaik keresztezhetik egymást vagy egymás mellett futnak –, vagy ha közös személyük
// van (pl. egy személy két házassága, illetve a szülőcsaládja és a saját családja).
export function utkozoCsaladok(
  vonalak: CsaladVonal[],
  csaladok: BemenetiCsalad[],
  rahagyas = 4,
): Map<number, Set<number>> {
  const szomszedok = new Map<number, Set<number>>(vonalak.map((v) => [v.csaladId, new Set<number>()]))
  const osszekot = (a: number, b: number) => {
    if (a === b || !szomszedok.has(a) || !szomszedok.has(b)) return
    szomszedok.get(a)!.add(b)
    szomszedok.get(b)!.add(a)
  }
  const dobozos = vonalak.filter((v): v is CsaladVonal & { doboz: Doboz } => v.doboz !== null)
  for (let i = 0; i < dobozos.length; i++) {
    for (let j = i + 1; j < dobozos.length; j++) {
      const a = dobozos[i].doboz
      const b = dobozos[j].doboz
      if (a.x1 - rahagyas <= b.x2 && b.x1 - rahagyas <= a.x2 && a.y1 - rahagyas <= b.y2 && b.y1 - rahagyas <= a.y2) {
        osszekot(dobozos[i].csaladId, dobozos[j].csaladId)
      }
    }
  }
  const szemelyCsaladjai = new Map<number, number[]>()
  for (const cs of csaladok) {
    for (const id of [...cs.szuloIdk, ...cs.gyermekIdk]) {
      if (!szemelyCsaladjai.has(id)) szemelyCsaladjai.set(id, [])
      szemelyCsaladjai.get(id)!.push(cs.id)
    }
  }
  for (const idk of szemelyCsaladjai.values()) {
    for (let i = 0; i < idk.length; i++) for (let j = i + 1; j < idk.length; j++) osszekot(idk[i], idk[j])
  }
  return szomszedok
}

// Színezés DSATUR-sorrendben (mindig az a család jön, amelynek a szomszédai a legtöbbféle színt
// használják; döntetlennél a több szomszédú), és minden család azt a színt kapja, amelyik a
// szomszédai színeitől a legtávolabb van (a legkisebb távolság maximalizálása). Ütközés nélkül
// az első szín. Eredmény: családazonosító → színindex (CSALAD_SZINEK).
export function csaladSzinezes(vonalak: CsaladVonal[], csaladok: BemenetiCsalad[]): Map<number, number> {
  const szomszedok = utkozoCsaladok(vonalak, csaladok)
  const szin = new Map<number, number>()
  const szomszedSzinek = new Map<number, Set<number>>(vonalak.map((v) => [v.csaladId, new Set<number>()]))
  const sorrend = vonalak.map((v) => v.csaladId)

  for (let kesz = 0; kesz < sorrend.length; kesz++) {
    let valasztott = -1
    for (const id of sorrend) {
      if (szin.has(id)) continue
      if (
        valasztott === -1 ||
        szomszedSzinek.get(id)!.size > szomszedSzinek.get(valasztott)!.size ||
        (szomszedSzinek.get(id)!.size === szomszedSzinek.get(valasztott)!.size &&
          szomszedok.get(id)!.size > szomszedok.get(valasztott)!.size)
      ) {
        valasztott = id
      }
    }

    let legjobbSzin = 0
    let legjobbTav = -Infinity
    for (let c = 0; c < CSALAD_SZINEK.length; c++) {
      let legkisebb = Infinity
      for (const sz of szomszedok.get(valasztott)!) {
        const szomszedSzine = szin.get(sz)
        if (szomszedSzine !== undefined) legkisebb = Math.min(legkisebb, SZIN_TAVOLSAG[c][szomszedSzine])
      }
      if (legkisebb > legjobbTav + 1e-9) {
        legjobbSzin = c
        legjobbTav = legkisebb
      }
    }

    szin.set(valasztott, legjobbSzin)
    for (const sz of szomszedok.get(valasztott)!) szomszedSzinek.get(sz)!.add(legjobbSzin)
  }
  return szin
}
