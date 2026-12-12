import type { Csalad, Graf, Komponens } from './graf'
import { UnioHalmaz } from './graf'

export interface GeneracioEredmeny {
  generacio: Map<number, number> // személy → generáció (0 = legfelső sor)
  korkoros: boolean // a feltételek egyszerre nem teljesíthetők (lásd ellentmondasok)
  utkozes: number[] // ellentmondásnál az első ellentmondás érintettjei, különben üres
}

// 1. lépés: generációk (sorok) kiosztása három fázisban. Előtte az ellentmondó szülő–gyermek
// feltételeket kiszűrjük, így a relaxáció mindig gyorsan beáll, és a komponens többi része helyes sorokat kap.
export function generaciokKiosztasa(komponens: Komponens, graf: Graf): GeneracioEredmeny {
  const { kihagyott, tanu } = ellentmondasok(komponens)
  const generacio = new Map<number, number>(komponens.szemelyIdk.map((id) => [id, 0]))
  const nemAllBe = leghosszabbUtRelaxacio(komponens, generacio, kihagyottGyermekek(komponens.csaladok, kihagyott))
  const korkoros = kihagyott.size > 0 || nemAllBe
  if (!nemAllBe) gyokerekLeengedese(komponens, graf, generacio)
  tomorites(generacio)
  return { generacio, korkoros, utkozes: tanu }
}

// a) Leghosszabb út felülről lefelé, Bellman–Ford-szerű relaxációval. Feltételek:
//    - egy család szülei (a házastársak) azonos generációban vannak,
//    - minden gyermek legalább eggyel a szülei alatt van (a kihagyott szülő–gyermek párok kivételével),
//    - szülő nélküli családban a testvérek egy generációba kerülnek.
//    Az értékek csak nőnek, ezért ellentmondásmentes feltételeknél legfeljebb n körben beáll a fixpont
//    (a házastársi egyenlőség nulla súlyú, a leszármazás egy súlyú él a feltételgráfban). A kihagyott
//    élek után ez mindig így van; a korlát csak biztonsági háló (true: nem állt be).
function leghosszabbUtRelaxacio(
  komponens: Komponens,
  gen: Map<number, number>,
  kihagyott: Map<Csalad, Set<number>>,
): boolean {
  const maxKor = komponens.szemelyIdk.length + 2
  for (let kor = 0; kor < maxKor; kor++) {
    let valtozott = false
    const emel = (id: number, ertek: number) => {
      if (gen.get(id)! < ertek) {
        gen.set(id, ertek)
        valtozott = true
      }
    }
    for (const cs of komponens.csaladok) {
      if (cs.szulok.length > 0) {
        const g = maximum(cs.szulok.map((id) => gen.get(id)!))
        cs.szulok.forEach((id) => emel(id, g))
        const kihagyando = kihagyott.get(cs)
        for (const gy of cs.gyermekek) if (!kihagyando?.has(gy)) emel(gy, g + 1)
      } else if (cs.gyermekek.length > 1) {
        const g = maximum(cs.gyermekek.map((id) => gen.get(id)!))
        cs.gyermekek.forEach((id) => emel(id, g))
      }
    }
    if (!valtozott) return false
  }
  return true
}

// Az egyszerre nem teljesíthető feltételek felderítése a relaxáció előtt. Nem csak az "önmaga őse"
// adathiba okozhat ilyet: a házastársaknak egy sorba kell kerülniük, ezért ha valaki a mostohaszülője
// házastársa lett, a mostohaszülő és a mostohagyermek egy sorba kerülne, holott az egyik a másik
// szülője. Valós példa a royal92.ged mintafájlban: Judith előbb Æthelwulf király, majd a fia,
// Æthelbald felesége volt. (Korábban ilyenkor a relaxáció a korlátig, n körön át futott: a 2939 fős
// komponensen ez 1,4 másodperc volt, és az ág sorai is torzultak.)
// A házastársi (és a szülő nélküli testvéri) kapcsolattal összekötött személyek egy csoportba kerülnek.
//  - Ha egy szülő és a gyermeke egy csoportba esik, ez a szülő–gyermek feltétel nem teljesíthető.
//  - A csoportok között a leszármazási élek körmentes gráfot kell alkossanak; a mélységi bejárás
//    visszaélei a köröket (pl. valaki a saját őse) szakítják meg.
// Ezeket a szülő–gyermek párokat a sorok kiosztása kihagyja (a gyermek nem a szülője alatt lesz);
// a tanú az első ellentmondás érintettjei a figyelmeztetéshez.
export function ellentmondasok(komponens: Komponens): { kihagyott: Set<string>; tanu: number[] } {
  const csoport = new UnioHalmaz(komponens.szemelyIdk)
  const egySorban = new Map<number, number[]>()
  for (const cs of komponens.csaladok) {
    const tagok = cs.szulok.length > 0 ? cs.szulok : cs.gyermekek.length > 1 ? cs.gyermekek : []
    for (const a of tagok) {
      csoport.egyesit(tagok[0], a)
      const lista = egySorban.get(a) ?? []
      lista.push(...tagok.filter((b) => b !== a))
      egySorban.set(a, lista)
    }
  }
  const kihagyott = new Set<string>()
  let tanu: number[] = []
  const kimeno = new Map<number, SzuloGyermekEl[]>()
  for (const cs of komponens.csaladok) {
    for (const p of cs.szulok) {
      for (const gy of cs.gyermekek) {
        const g = csoport.keres(p)
        if (g === csoport.keres(gy)) {
          kihagyott.add(elKulcs(p, gy))
          if (tanu.length === 0) tanu = [p, ...legrovidebbUt(gy, p, egySorban).slice(0, -1)]
        } else {
          const lista = kimeno.get(g)
          if (lista) lista.push([p, gy])
          else kimeno.set(g, [[p, gy]])
        }
      }
    }
  }

  // mélységi bejárás a csoportok gráfján, saját veremmel (1: a bejárás útján, 2: kész)
  const allapot = new Map<number, 1 | 2>()
  for (const id of komponens.szemelyIdk) {
    const kezdo = csoport.keres(id)
    if (allapot.has(kezdo)) continue
    allapot.set(kezdo, 1)
    const verem: Array<{ g: number; i: number; bejovo: SzuloGyermekEl | null }> = [{ g: kezdo, i: 0, bejovo: null }]
    while (verem.length > 0) {
      const keret = verem[verem.length - 1]
      const elek = kimeno.get(keret.g) ?? []
      if (keret.i >= elek.length) {
        allapot.set(keret.g, 2)
        verem.pop()
        continue
      }
      const el = elek[keret.i++]
      const h = csoport.keres(el[1])
      if (allapot.get(h) === 1) {
        kihagyott.add(elKulcs(el[0], el[1]))
        if (tanu.length === 0) {
          const kezdet = verem.findIndex((k) => k.g === h)
          tanu = [...new Set([...verem.slice(kezdet + 1).map((k) => k.bejovo!), el].flat())]
        }
      } else if (!allapot.has(h)) {
        allapot.set(h, 1)
        verem.push({ g: h, i: 0, bejovo: el })
      }
    }
  }
  return { kihagyott, tanu }
}

type SzuloGyermekEl = [szulo: number, gyermek: number]

function elKulcs(szulo: number, gyermek: number): string {
  return `${szulo}>${gyermek}`
}

// Családonként a gyermekek, akiknek egyik szülőjével sem érvényes a "szülő alatt" feltétel. (Egy család
// szülei egy csoportba esnek, ezért egy gyermeknél vagy mindkét szülő párja kimarad, vagy egyik sem.)
function kihagyottGyermekek(csaladok: Csalad[], kihagyott: Set<string>): Map<Csalad, Set<number>> {
  const eredmeny = new Map<Csalad, Set<number>>()
  if (kihagyott.size === 0) return eredmeny
  for (const cs of csaladok) {
    const gyermekek = cs.gyermekek.filter((gy) => cs.szulok.length > 0 && cs.szulok.every((p) => kihagyott.has(elKulcs(p, gy))))
    if (gyermekek.length > 0) eredmeny.set(cs, new Set(gyermekek))
  }
  return eredmeny
}

// Szélességi bejárás a házastársi kapcsolatokon: [honnan, ..., hova]
function legrovidebbUt(honnan: number, hova: number, szomszedok: Map<number, number[]>): number[] {
  const elozo = new Map<number, number | null>([[honnan, null]])
  const sor = [honnan]
  while (sor.length > 0 && !elozo.has(hova)) {
    const akt = sor.shift()!
    for (const kov of szomszedok.get(akt) ?? []) {
      if (!elozo.has(kov)) {
        elozo.set(kov, akt)
        sor.push(kov)
      }
    }
  }
  const ut: number[] = []
  for (let akt: number | null | undefined = hova; akt != null; akt = elozo.get(akt)) ut.unshift(akt)
  return ut
}

// b) Gyökerek leengedése. A "gyökér" az, akinek a szülei nincsenek a fában (pl. egy beházasodott
//    házastárs szülei). Az a) fázis után ők a legfelső sorban állnának, messze a gyermeküktől;
//    ehelyett közvetlenül a legfelső gyermekük fölé kerülnek. A gyökereket házastársi csoportonként
//    mozgatjuk (a csoport együtt marad); ha a csoport nem-gyökér házastárshoz kötődik, a helye rögzített.
//    Csak lefelé mozgatunk, és legfeljebb a gyermekek fölé, így egyik feltétel sem sérül.
function gyokerekLeengedese(komponens: Komponens, graf: Graf, gen: Map<number, number>): void {
  const gyermekek = new Set(komponens.csaladok.flatMap((cs) => cs.gyermekek))
  const gyokerek = komponens.szemelyIdk.filter((id) => !gyermekek.has(id))
  const csoportositas = new UnioHalmaz(gyokerek)
  const rogzitett = new Set<number>()
  for (const cs of komponens.csaladok) {
    const gyokerSzulok = cs.szulok.filter((id) => !gyermekek.has(id))
    for (let i = 1; i < gyokerSzulok.length; i++) csoportositas.egyesit(gyokerSzulok[0], gyokerSzulok[i])
    if (gyokerSzulok.length < cs.szulok.length) gyokerSzulok.forEach((id) => rogzitett.add(id))
  }

  const csoportok = new Map<number, number[]>()
  for (const id of gyokerek) {
    const kulcs = csoportositas.keres(id)
    if (!csoportok.has(kulcs)) csoportok.set(kulcs, [])
    csoportok.get(kulcs)!.push(id)
  }
  for (const tagok of csoportok.values()) {
    if (tagok.some((id) => rogzitett.has(id))) continue
    let felsoHatar = Infinity
    for (const id of tagok) {
      for (const cs of graf.sajatCsaladjai.get(id)!) {
        for (const gy of cs.gyermekek) felsoHatar = Math.min(felsoHatar, gen.get(gy)! - 1)
      }
    }
    if (Number.isFinite(felsoHatar) && felsoHatar > gen.get(tagok[0])!) {
      tagok.forEach((id) => gen.set(id, felsoHatar))
    }
  }
}

// c) Tömörítés: a használt generációszámok 0-tól folytonosan újraszámozva (üres sorok nélkül).
//    Monoton átszámozás, így a "gyermek a szülő alatt" és a házastársi egyenlőség megmarad.
function tomorites(gen: Map<number, number>): void {
  const hasznalt = [...new Set(gen.values())].sort((a, b) => a - b)
  const uj = new Map(hasznalt.map((g, i) => [g, i]))
  for (const [id, g] of gen) gen.set(id, uj.get(g)!)
}

function maximum(ertekek: number[]): number {
  let max = -Infinity
  for (const e of ertekek) if (e > max) max = e
  return max
}
