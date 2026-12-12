# Tesztelés

## Tesztszintek

| Szint | Eszköz | Darab | Futtatás |
|---|---|---|---|
| Backend egységtesztek | JUnit 5 | 53 | `cd backend && mvn test` (Docker nélkül) |
| Backend integrációs tesztek | Spring MockMvc + Testcontainers (`neo4j:5.26-community`) | 32 | `mvn verify` (Docker kell) |
| Frontend egység- és komponenstesztek | Vitest, @vue/test-utils, jsdom | 159 (23 fájl) | `cd frontend && npm test` |
| Típusellenőrzés | vue-tsc | – | `npm run tipusellenorzes` |
| Stresszteszt valós fájlokkal | `GedcomStresszTeszt` (JUnit, csak külön kérésre) | 11 fájl | lásd lent |
| Végponttól végpontig | a frontend API-kliense a futó backenddel; a `demo.http` kérései curl-lel | 1 + 19 lépés | kézzel, a 7. sprintben |

Mindegyik zöld a 7. sprint végén.

### Backend

| Tesztosztály | Darab | Mit ellenőriz |
|---|---|---|
| `GedcomParserServiceTest` | 18 | sorformátum, nevek, dátumok, hibák; hiányos és aszimmetrikus fájlok javítása és a figyelmeztetések |
| `GedcomKodolasTest` | 8 | UTF-16 BOM-mal és nélküle, UTF-8 BOM, ANSEL („Kovács Ődon über Łodz Straße”), IBMPC, ANSI magyar és nyugati, hibás deklaráció, csak ASCII |
| `KepTaroloServiceTest` | 8 | képtárolás, méret, típusellenőrzés, útvonal-manipuláció |
| `EgyezesKulcsTest` | 6 | normalizálás (kis- és nagybetű, szóközök, NFC = NFD), az ékezetek megmaradnak, hiányzó rész |
| `CimkeKeresTest` | 6 | címkekeret határai, NaN, nulla méret |
| `HibaKezeloTest` | 4 | a hibák HTTP-kódjai és az egységes törzs |
| `GedcomRoundTripTest` | 3 | import → export → import |
| `CsaladfaImportIT` | 9 | a gráf szerkezete valódi Neo4j-ben, nincs duplikált él, export, ősök/leszármazottak, törlés, hibás fájlnál semmi sem mentődik, az import válaszában a kódolás és a figyelmeztetések |
| `SzerkesztesIT` | 8 | üres fa, átnevezés, 403 más felhasználóval és fejléc nélkül, ékezetes felhasználónév, személy- és család-CRUD, érvénytelen családok, körkörös rokonság visszagörgetéssel, az egyezések frissülése szerkesztéskor, a kézi fa exportja |
| `UtkozesDetektalasIT` | 7 | egyezések különböző tulajdonosok között, olvasottság tulajdonosonként, idempotens újrakeresés, fa törlése, index |
| `KepCimkezesIT` | 6 | feltöltés, címkézés, profilkép, törlések (fájlokkal együtt) |
| `FeltoltesiLimitIT`, `TulNagyFeltoltesIT` | 1 + 1 | 2 MB-os GEDCOM elfogadása valódi Tomcaton (az 1 MB-os hiba regressziós tesztje), túl nagy fájlra 413 |

Az integrációs tesztek egy közös, egyszer induló Neo4j-konténert használnak (`Neo4jIntegracioTeszt`),
minden teszt előtt üres adatbázissal. A módosító kéréseket a teszt kifejezetten egy felhasználó
nevében küldi (`.header("X-Felhasznalo", "anna")`), így látszik, ki cselekszik.

### Frontend

| Terület | Fájlok (tesztek) |
|---|---|
| Elrendező algoritmus | `elrendezes` (18), `generaciok` (9), `vonalak` (10), `kovacsCsalad` (7, a valódi backend gráfján), `koordinatak` (6), `szinezes` (6), `sorrend` (5) |
| Komponensek | `Szerkesztes` (12: a négy szerkesztő párbeszédablak), `SzemelyPanel` (8), `CsaladfaRajz` (7), `App` (7), `CsaladfaNezet` (6), `ErtesitesekMenu` (6), `KepNezo` (6), `GedcomFeltoltes` (4) |
| Tiszta függvények | `kapcsolatMuveletek` (10), `rokonsag` (6), `keret` (6), `nagyitas` (6), `formazas` (4), `kereses` (4), `szemelyUrlap` (3) |
| API-kliens | `kliens` (3: a felhasználó URL-kódolt fejlécben, csak módosító kérésnél) |

A komponenstesztek a `fetch` függvényt helyettesítik (`fetchHelyettesites`: „METÓDUS útvonal” →
válasz), így azt is ellenőrzik, milyen kérést küld a felület (metódus, útvonal, törzs, fejléc).

## Stresszteszt valós GEDCOM fájlokkal

**Módszer** (`GedcomStresszTeszt`): minden fájlt beolvas, felépíti a gráfot, összesíti a minőségi
jellemzőket (személyek, családok, névtelen rekordok, hibás karakterek, születési év aránya, ismeretlen
hivatkozások, figyelmeztetések), majd exportálja és újra beolvassa, és összeveti (oda-vissza). Ha
bármelyik fájl kivételt dob, a teszt elbukik. Az eredmény Markdown-táblázat.

```bash
cd backend
mvn test -Dtest=GedcomStresszTeszt -Dgedcom.mintak=/út/a/fájlokhoz -Dgedcom.jelentes=/tmp/stressz.md
```

**Források** (nyilvános mintafájlok; a licencük miatt nem kerülnek a repóba):

| Fájlok | Forrás | Mit tesztel |
|---|---|---|
| `555SAMPLE16BE.GED`, `555SAMPLE16LE.GED`, `MINIMAL555.GED`, `REMARR.GED`, `SSMARR.GED` | a GEDCOM 5.5.5 specifikáció mintái (gedcom.org/samples) | UTF-16 mindkét bájtsorrenddel, minimális fájl, újraházasodás, azonos nemű házasság |
| `TGC551.ged`, `TGC551LF.ged`, `TGC55C.ged` | GEDCOM 5.5 „torture test” fájlok (gedcom4j és rbur004/gedcom tárolók) | ANSEL, a szabvány minden címkéje, CR és CRLF sorvégek |
| `pres.ged`, `royal92.ged`, `shakespeare.ged` | klasszikus nyilvános mintafájlok (ligurio/gedcom tároló) | nagy méret (2–3 ezer személy), IBMPC kódolás, hiányos dátumok, történelmi különlegességek |

**Eredmény** (a 7. sprint parser-javításai előtt → után):

| Fájl | Kódolás (előtte → utána) | Személy | Család | Születési év | Oda-vissza |
|---|---|---|---|---|---|
| 555SAMPLE16BE.GED | **hiba** („Érvénytelen szintszám”) → UTF-16BE | 3 | 2 | 100% | rendben |
| 555SAMPLE16LE.GED | **hiba** → UTF-16LE | 3 | 2 | 100% | rendben |
| MINIMAL555.GED | UTF-8 | 0 | 0 | – | rendben |
| REMARR.GED | UTF-8 | 3 | 3 | 100% | rendben |
| SSMARR.GED | UTF-8 | 2 | 1 | 100% | rendben |
| TGC551.ged, TGC551LF.ged, TGC55C.ged | UTF-8-nak olvasva → ANSEL | 15 | 7 | 100% | rendben |
| pres.ged | UTF-8-nak olvasva → IBMPC (CP437) | 2145 | 1042 | 52% | rendben |
| royal92.ged | UTF-8-nak olvasva → ANSEL (ASCII tartalom) | 3010 | 1422 | 58% | rendben |
| shakespeare.ged | UTF-8 → UTF-8 (ASCII tartalom) | 31 | 11 | 71% | rendben |

A sorvégek kezelése nem volt hiba: a korábbi parser (`BufferedReader.readLine()`) is felismerte a CR, LF
és CRLF sorvéget. Mivel az új parser a teljes fájlt bájtként olvassa (a kódolásfelismerés miatt), ezt
egy regressziós teszt (`regiMacSorvegek`) őrzi.

Megfigyelések:
- A royal92.ged 4 személyrekordjának valóban nincs neve (nem parser-hiba); a születési évek hiánya
  a forrásadat sajátja.
- A nyilvános fájlokban a kapcsolatok szimmetrikusak (`FAMC`/`FAMS` és `HUSB`/`WIFE`/`CHIL` egyezik).
  Az aszimmetrikus és hiányos eseteket ezért szintetikus egységtesztek fedik le: csak a személy
  oldalán jelölt kapcsolat, `FAM` rekord nélküli család, nem létező személyre mutató hivatkozás,
  perjel nélküli név `GIVN`/`SURN`-nel, tabulátor és kisbetűs nem, régi Mac sorvégek, UTF-16, nem
  GEDCOM fájl.

## Mérések a futó alkalmazáson

Import (HTTP-kérés ideje) és a gráf betöltése, ugyanazokkal a fájlokkal:

| Fájl | Import: SDN-mentés | Import: kötegelt mentés | `/graf` első / ismételt |
|---|---|---|---|
| shakespeare.ged | 5,65 s (bemelegítés) | 1,09 s (bemelegítés) | 0,89 / 0,09 s |
| pres.ged | 18,27 s | 1,20 s | 0,84 / 0,43 s |
| royal92.ged | 14,23 s | 0,84 s | 0,47 / 0,37 s |

Az elrendezés ideje a böngészőben (medián 7 futásból): pres.ged 297 → 206 ms, royal92.ged 1907 →
422 ms (részletek: [../frontend/ELRENDEZES.md](../frontend/ELRENDEZES.md#mérések)).

## A 7. sprintben talált és javított hibák

| # | Tünet | Ok | Javítás | Ellenőrzés |
|---|---|---|---|---|
| 1 | UTF-16 fájl importja az 1. sorban elbukik | a bájtokat UTF-8-ként olvastuk | kódolásfelismerés (BOM, jel nélküli UTF-16) | `GedcomKodolasTest`, stresszteszt |
| 2 | ANSEL, IBMPC és ANSI kódolású fájl ékezetes betűi U+FFFD-ként vagy rossz betűként jelennek meg (a nyilvános mintafájlok neveiben épp nincs ékezetes betű, a hibát a szintetikus tesztek mutatják) | mindent UTF-8-nak olvastunk | dekódolás a fejléc szerint, saját ANSEL-dekóder | `GedcomKodolasTest`, `CsaladfaImportIT` |
| 3 | nem GEDCOM fájlra félrevezető hibaüzenet | az első sort is a szokásos sorhibával jeleztük | külön üzenet: „A fájl nem GEDCOM formátumú…” | `GedcomParserServiceTest` |
| 4 | aszimmetrikus fájlban elvesző kapcsolatok | csak a családoldali hivatkozásokat követtük | `FAMC`/`FAMS` egyeztetése, hiányzó `FAM` létrehozása, figyelmeztetések | `GedcomParserServiceTest` |
| 5 | perjel nélküli névnél (`1 NAME Kovács István` + `GIVN`/`SURN`) elvész a vezetéknév | a `GIVN`/`SURN` alrekordokat nem olvastuk | a vezetéknév a `SURN` alapján válik le | `GedcomParserServiceTest` |
| 6 | tabulátoros vagy többszörös szóközös sorok hibásak, a kisbetűs nem (`m`) ismeretlennek látszik | a sor egyetlen szóköz mentén bomlott, a nem értéke változatlan maradt | bontás bármennyi szóköz mentén, nagybetűsítés | `GedcomParserServiceTest` |
| 7 | 2–3 ezer fős fa importja 14–18 s | az SDN kaszkádolt mentése elemenként ír | kötegelt `UNWIND` mentés (0,8–1,2 s) | integrációs tesztek; a három fájl gráfja azonos a régivel |
| 8 | royal92.ged: elrendezés 1,9 s, torz sorok (63 a helyes 83 helyett), félrevezető „valaki a saját őse” figyelmeztetés | mostohaszülő házastársával kötött házasság (Judith, Æthelwulf és Æthelbald): a feltételek nem teljesíthetők, a relaxáció a korlátig futott | ellentmondások előzetes felderítése, az ütköző szülő–gyermek feltétel kihagyása, az érintettek megnevezése | `generaciok.spec.ts`, `elrendezes.spec.ts` |
| 9 | nagy fán lassú keresztezés-csökkentés | a szomszédos csere minden összevetésnél újraszámolt, minden kört minden sorra lefuttatott | élvégek soronként egyszer, csak a változott sorok újravizsgálata | a három valós fa teljes kimenete bájtra azonos a régivel |
| 10 | egérmozgatáskor az egész fa újrarajzolódik | minden egérmozgás új kiemelési állapotot írt | csak az elem váltásakor | – |
| 11 | bárki törölhette vagy módosíthatta más fáját, fotóit, címkéit | nem volt jogosultság-ellenőrzés | tulajdonosi ellenőrzés minden módosításnál (403) | `SzerkesztesIT`, a meglévő integrációs tesztek |

A jogosultság bevezetése után a konzultációs `demo.http` módosító kérései is megkapták a felhasználó
fejlécét (különben 403-at kapnának); a 7. sprint új kérései curl-lel, a futó alkalmazáson is
ellenőrizve lettek (201/204/200, a várt 403 és 400 válaszokkal).
