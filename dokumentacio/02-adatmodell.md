# Adatmodell

## A gráf

```
(:Csaladfa {nev, tulajdonos, importIdo})-[:TARTALMAZ]->(:Szemely | :Csalad | :Kep)
(:Szemely)-[:SZULO_A]->(:Csalad {gedcomId, hazassagDatum})-[:GYERMEKE]->(:Szemely)
(:Szemely)-[:SZEREPEL_RAJTA {xPozicio, yPozicio, szelesseg, magassag, profilkep}]->(:Kep)
(:Szemely {egyezesKulcs})-[:LEHETSEGES_EGYEZES {letrehozva, lattak}]-(:Szemely)
```

| Csúcs | Tulajdonságok |
|---|---|
| `Csaladfa` | `nev`, `tulajdonos` (felhasználónév), `importIdo` |
| `Szemely` | `gedcomId`, `keresztnev`, `vezeteknev`, `nem` (M/F/U), `szuletesiDatum`, `szuletesiEv` (származtatott), `halalozasiDatum`, `egyezesKulcs` (származtatott) |
| `Csalad` | `gedcomId`, `hazassagDatum` |
| `Kep` | `fajlNev` (generált UUID), `eredetiNev`, `mimeTipus`, `szelesseg`, `magassag` (pixel), `leiras`, `feltoltIdo` |

## Miért csúcs a család?

A GEDCOM is így modellez (`FAM` rekord), és ez a rokonsági adatok természetes egysége:
- **a szülőpár egysége:** egy gyermek szülei egy családként tartoznak össze; közvetlen szülő–gyermek
  élekkel nem lehetne megkülönböztetni, melyik két szülő közös gyermeke
- **többszörös házasság:** egy személy több családban lehet szülő, a gyermekek a saját házasságukhoz tartoznak
- **a házasság adatai** (dátum) a családon vannak, nem egy személyen
- **egyszülős család, örökbefogadás:** egy családnak lehet egy szülője; egy gyermek két családban is lehet gyermek

A gráf így páros: személy – család – személy. Az ősök lekérdezése változó hosszúságú úttal
(`SzemelyRepository`; egy generáció két él: `SZULO_A` + `GYERMEKE`, ezért legalább 2 hosszú):

```cypher
MATCH (os:Szemely)-[:SZULO_A|GYERMEKE*2..]->(sz:Szemely) WHERE id(sz) = $id RETURN DISTINCT os
```

## Tulajdon és jogosultság

Minden elem pontosan egy fához tartozik (`TARTALMAZ`), a fának egy tulajdonosa van. A jogosultság-
ellenőrzés így egy lépés: az elemtől a fájáig, és a fa `tulajdonos` mezőjének összevetése a kérés
felhasználójával (`JogosultsagService`).

## Azonosítók

- Az API a Neo4j belső azonosítóját (`id()`, Long) használja.
- A `gedcomId` (`@I12@`, `@F3@`) az importból megmarad: az exporthoz és a fájlbeli sorrend
  visszaállításához (az elrendezés determinisztikus a backend sorrendjétől függetlenül).
- Kézzel felvett elem a fán belüli legnagyobb sorszám + 1 azonosítót kapja (`@I1@` egy üres fában).

## Származtatott tulajdonságok

- `szuletesiEv`: a születési dátum első 3–4 jegyű száma (`"ABT 1905"`, `"14 Apr 1905"` → 1905). A
  frontend és a backend ugyanazt a szabályt használja.
- `egyezesKulcs`: `"vezeteknev|keresztnev|ev"`, normalizálva (Unicode NFC, szóközök összevonása,
  kisbetűk; az ékezetek megmaradnak). Ha bármelyik rész hiányzik, nincs kulcs. Importkor és minden
  személy-módosításkor újraszámolódik.

## Invariánsok (a backend tartja fenn)

1. egy családnak legfeljebb két szülője van, és legalább két tagja (két házastárs, vagy szülő és gyermek)
2. ugyanaz a személy nem lehet egyszerre szülő és gyermek ugyanabban a családban
3. egy család tagjai ugyanabból a fából valók
4. nincs körkörös rokonság (senki sem a saját őse)
5. személy törlésekor a kettőnél kevesebb tagúvá váló családok is törlődnek

Az 1–3. a kérés ellenőrzésében (`CsaladKeres.ellenorzott()`, `SzerkesztesService.tagokEllenorzese`),
a 4. a tranzakción belül, a módosítás után fut le:

```cypher
MATCH (szulo:Szemely)-[:SZULO_A]->(cs:Csalad)-[:GYERMEKE]->(gy:Szemely)
WHERE id(cs) = $id AND EXISTS { (gy)-[:SZULO_A|GYERMEKE*]->(szulo) }
RETURN count(*)
```

Ha az eredmény nem nulla (a gyermekből lefelé haladva elérhető a szülő), kivétel → a tranzakció
visszagörgetődik, a válasz 400.

Szándékosan **nem** invariáns, hogy a házastársak azonos generációban legyenek: a valóságban
előfordul, hogy valaki a mostohaszülője házastársa lesz (a royal92.ged mintafájlban Judith előbb
Æthelwulf király, majd a fia felesége volt). Ezt az adatot a backend elfogadja, az elrendezés kezeli
(lásd [../frontend/ELRENDEZES.md](../frontend/ELRENDEZES.md)).

## Indexek

`IndexInicializalo` indításkor (a demó-import előtt):

```cypher
CREATE INDEX szemely_egyezes_kulcs IF NOT EXISTS FOR (sz:Szemely) ON (sz.egyezesKulcs)
CREATE INDEX csaladfa_tulajdonos IF NOT EXISTS FOR (f:Csaladfa) ON (f.tulajdonos)
```

## Fotók és címkék

- A címke (ki szerepel a képen) a `SZEREPEL_RAJTA` kapcsolat, a keret a kapcsolat tulajdonsága,
  a kép méretéhez viszonyított 0–1 koordinátákkal (így független a megjelenítési mérettől).
- Személyenként egy keret képenként; újracímkézés a keretet helyezi át.
- A profilkép a személy egyik címkéje `profilkep: true` jelzéssel; a frontend ezt a keretet vágja ki.
- A fájl neve generált UUID; az eredeti fájlnév csak leíró adat (nincs útvonal-manipuláció).
