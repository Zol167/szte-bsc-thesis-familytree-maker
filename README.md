# szte-bsc-thesis-familytree-maker
My BSc Thesis on a Family Tree Maker web application

## Futtatás

```bash
docker compose up -d                 # Neo4j 5.26 (Browser: http://localhost:7474, neo4j / SzakdogaJelszo123)
cd backend
mvn spring-boot:run                  # első indításkor a dummy.ged betöltődik "Demo" fának (tulajdonos: demo)
```

A demó import kikapcsolható: `familytree.demo-import=false` (`application.properties`).
A feltöltött fotók a `backend/feltoltesek/` könyvtárba kerülnek (`familytree.kep-konyvtar`), a feltöltési korlát 50 MB.

### Frontend (Vue 3 + TypeScript, Node.js 24 LTS)

```bash
cd frontend
npm install
npm run dev                          # http://localhost:5173 – a /api kéréseket a Vite a backendhez (8080) továbbítja
```

A rajz a saját elrendező algoritmussal készül (külső elrendező modul nélkül, natív SVG-vel).
Az algoritmus és a vonalszínezés leírása, mérései és irodalma: [frontend/ELRENDEZES.md](frontend/ELRENDEZES.md).
A tavaszi szakdolgozat-íráshoz rendszerezett technikai jegyzetek: [dokumentacio/](dokumentacio/README.md).

A felület funkciói:
- **Családfa nézet:**
  - nagyítás görgővel, gombokkal és a `+` / `-` / `0` billentyűkkel
  - mozgatás húzással vagy a nyilakkal
  - egy személyre kattintva (vagy Enterrel) megnyílik a részletek panel
- **Családi vonalak:** minden család saját színt kap, az egymást keresztező vagy egymás mellett futó
  családok különbözőt. Egy személy vagy egy család vonalai fölé mutatva a család kiemelődik, a
  többi elhalványul. A színezés kikapcsolható.
- **Részletek panel:**
  - adatok, profilkép
  - szülők, házastársak, gyermekek, testvérek (kattintásra odaugrik)
  - az ősök vagy leszármazottak kiemelése a fán
  - a személy fotói, a profilkép beállítása
  - lehetséges egyezések más felhasználók fáival
- **Szerkesztés (CRUD), csak a saját fán:**
  - új, üres családfa; a fa átnevezése és törlése
  - személy felvétele, adatainak szerkesztése, törlése (a kapcsolataival és a fotócímkéivel együtt)
  - szülő, házastárs vagy gyermek felvétele új vagy a fában már meglévő személyként; ha több család
    is szóba jön (pl. melyik házasságból született a gyermek), választani lehet
  - egy család szerkesztése (szülők, gyermekek, házasságkötés dátuma) vagy törlése
  - a körkörös rokonságot (valaki a saját őse) a backend elutasítja
  - más felhasználó fája csak olvasható: a szerkesztő gombok nem jelennek meg, és a backend is
    elutasítja a módosítást (403)
- **Keresés:** név szerint, ékezet nélkül is; a találat a fán középre kerül.
- **Fotók lap:**
  - feltöltés (csak a saját fán)
  - a fotókon a címkekeretek és a nevek
  - új címke keret húzásával, a keret újrarajzolása, profilkép beállítása, címke és fotó törlése
    (csak a saját fán)
- **GEDCOM importálása** párbeszédablakban (fájlválasztással vagy behúzással); az eredmény a
  talált egyezések számát, a felismert karakterkódolást, és a fájl hiányos vagy ellentmondásos
  részeinek kezelését is mutatja.
- **Felhasználó és értesítések:** a fejlécben választható az aktuális felhasználó (bejelentkezés
  nincs, ez a dolgozat keretein kívül esik; a szerkesztési jogot a backend a felhasználónév alapján
  ellenőrzi). A harang az ütközés-detektálás értesítéseit mutatja: olvasottnak jelölés, a saját vagy a
  másik felhasználó fájának megnyitása a megfelelő személynél. Az értesítések percenként
  frissülnek.

A nézet az URL-ben is megjelenik, így linkelhető:
- `?fa=<id>`: egy családfa
- `&szemely=<id>`: egy kiválasztott személy
- `&lap=fotok&kep=<id>`: egy fotó

### Demó adatok

A `demo-adatok/kovacs-csalad.ged` egy hat generációs, 39 fős magyar családfa. Szándékosan tartalmazza
az elrendezés nehéz eseteit:
- többszörös házasság (Kovács Péter)
- unokatestvérek házassága, azaz ősvesztés (Horváth Béla és Kovács Margit)
- beházasodott házastárs ismert szülőkkel (Fekete Rózsa)
- egyszülős család

Importálása: a `backend/demo.http` 19. kérése, vagy:

```bash
curl -F fajl=@demo-adatok/kovacs-csalad.ged -F nev="Kovács család" -F tulajdonos=demo localhost:8080/api/csaladfak
```

## Tesztek

```bash
cd backend
mvn test     # egységtesztek (parser, export, egyezési kulcs, képtárolás) – Docker nélkül
mvn verify   # + integrációs tesztek valódi Neo4j-jel (Testcontainers, neo4j:5.26-community)

cd frontend
npm test                    # az elrendező algoritmus és a komponensek tesztjei (Vitest)
npm run tipusellenorzes     # TypeScript típusellenőrzés (vue-tsc)
npm run build               # éles build a dist/ könyvtárba
```

A `mvn verify`-hez a felhasználónak sudo nélkül kell elérnie a Dockert (`docker` csoport tagsága).

Stresszteszt valódi, webes forrásból származó GEDCOM fájlokkal (külön kell kérni; a fájlok nem részei
a repónak). Minden fájlt beolvas, felépíti a gráfot, exportálja és újra beolvassa, és Markdown-táblázatot
ír a statisztikákról (személyek, családok, névtelen rekordok, hibás karakterek, ismeretlen hivatkozások,
figyelmeztetések, oda-vissza alakítás, idő):

```bash
cd backend
mvn test -Dtest=GedcomStresszTeszt -Dgedcom.mintak=/út/a/ged/fájlokhoz -Dgedcom.jelentes=/tmp/stressz.md
```

Az eredmények és a talált hibák: [dokumentacio/06-teszteles.md](dokumentacio/06-teszteles.md).

## Gráfmodell

```
(:Csaladfa {nev, tulajdonos, importIdo})-[:TARTALMAZ]->(:Szemely | :Csalad | :Kep)
(:Szemely)-[:SZULO_A]->(:Csalad {gedcomId, hazassagDatum})-[:GYERMEKE]->(:Szemely)
(:Szemely)-[:SZEREPEL_RAJTA {xPozicio, yPozicio, szelesseg, magassag, profilkep}]->(:Kep)
(:Szemely {egyezesKulcs})-[:LEHETSEGES_EGYEZES {letrehozva, lattak}]-(:Szemely)
```

- **Fotó-taggelés:** a keret a kapcsolaton van, a kép méretéhez viszonyított 0–1 koordinátákkal. Személyenként egy keret képenként. A profilkép a személy egyik `profilkep: true` jelzésű kerete (a frontend ezt vágja ki a fotóból).
- **Ütközés-detektálás:** két személy lehetséges egyezés, ha különböző tulajdonosok fáiban vannak, és a normalizált vezetéknév, keresztnév és születési év pontosan egyezik. A normalizálás: Unicode NFC, szóközök, kisbetűk; az ékezetek megmaradnak. Az `egyezesKulcs` (`"vezeteknev|keresztnev|ev"`) indexelt, így a keresés személyenként egy indexkeresés. A `lattak` azoknak a tulajdonosoknak a listája, akik az értesítést már olvasták.

## GEDCOM-import

A parser a valós, webes forrásból származó fájlok gyakori eltéréseit is kezeli:
- **karakterkódolás:** BOM, BOM nélküli UTF-16, a `1 CHAR` fejléc (ANSEL saját dekóderrel, IBMPC/CP437,
  ANSI → Windows-1252, magyar nyelvű fájlnál Windows-1250, Macintosh, ISO Latin); érvényes UTF-8 tartalom
  esetén az UTF-8 győz a hibás deklarációval szemben
- **sorvégek és szóközök:** CR, LF, CRLF; több szóköz, tabulátor, kisbetűs címkék
- **aszimmetrikus hivatkozások:** ha egy kapcsolat csak a személy rekordjában szerepel (`FAMC`/`FAMS`), a
  családhoz is hozzáadja; a hiányzó `FAM` rekordot létrehozza; a nem létező személyre mutató
  hivatkozást kihagyja
- **nevek:** a `GIVN`/`SURN` alrekordokból pótolja a perjel nélküli nevet
- minden ilyen javítást figyelmeztetésként visszaad (az import válaszában és a felületen is)

Részletesen: [dokumentacio/03-gedcom-import.md](dokumentacio/03-gedcom-import.md).

## REST API

A módosító kérések (a GEDCOM-import kivételével) az `X-Felhasznalo` fejlécben adják meg a felhasználót,
URL-kódolva (a HTTP-fejléc csak Latin-1 karaktert vihet, így pl. az „Ödön” `%C3%96d%C3%B6n`). Egy fát csak
a tulajdonosa módosíthat: fejléc nélkül vagy más felhasználóként a válasz 403.

| Metódus | Végpont | Leírás |
|---|---|---|
| POST | `/api/csaladfak` | GEDCOM import (multipart: `fajl`, `nev`, `tulajdonos`); a válasz az importkor talált egyezések számát (`egyezesDb`), a felismert kódolást (`karakterkeszlet`) és a `figyelmeztetesek` listáját is tartalmazza |
| POST | `/api/csaladfak` | Új, üres fa (JSON: `{nev}`); a tulajdonos a fejlécben megadott felhasználó |
| GET | `/api/csaladfak` | Családfák listája (személyek, családok, egyezések száma) |
| PATCH | `/api/csaladfak/{id}` | Átnevezés (`{nev}`) |
| GET | `/api/csaladfak/{id}/graf` | Lapos `{szemelyek, csaladok, profilkepek}` gráf a frontendnek |
| GET | `/api/csaladfak/{id}/export` | GEDCOM export |
| DELETE | `/api/csaladfak/{id}` | A fa törlése a fotóival és egyezéseivel együtt |
| POST | `/api/csaladfak/{faId}/szemelyek` | Új személy (`{vezeteknev, keresztnev, nem, szuletesiDatum, halalozasiDatum}`; legalább az egyik név kötelező, a nem `M`, `F` vagy `U`); a GEDCOM-azonosítót és a születési évet a backend adja |
| GET / PUT / DELETE | `/api/szemelyek/{id}` | Egy személy lekérése / teljes módosítása (az üres mező törli az értéket) / törlése (a kapcsolataival; az egy tagúvá váló családok megszűnnek) |
| POST | `/api/csaladfak/{faId}/csaladok` | Új család (`{szuloIdk, gyermekIdk, hazassagDatum}`; legfeljebb két szülő, legalább két tag, ugyanabból a fából, körkörös rokonság nélkül) |
| GET / PUT / DELETE | `/api/csaladok/{id}` | Egy család lekérése / a tagok teljes listájának cseréje / törlése (a tagjai megmaradnak) |
| POST | `/api/csaladfak/{id}/kepek` | Fotó feltöltése (multipart: `fajl`, opcionális `leiras`; JPEG, PNG, GIF, WebP) |
| GET | `/api/csaladfak/{id}/kepek` | A fa fotói a címkéikkel |
| GET | `/api/kepek/{id}` | Egy fotó a címkéivel |
| GET | `/api/kepek/{id}/fajl` | Maga a képfájl |
| DELETE | `/api/kepek/{id}` | Fotó törlése (a fájllal együtt) |
| PUT | `/api/kepek/{kepId}/cimkek/{szemelyId}` | Személy megjelölése / keret áthelyezése (`{x, y, szelesseg, magassag}`, 0–1) |
| DELETE | `/api/kepek/{kepId}/cimkek/{szemelyId}` | Címke törlése |
| GET | `/api/szemelyek/search?nev=` | Keresés kereszt- vagy vezetéknévre |
| GET | `/api/szemelyek/{id}/osok` | Összes ős (változó hosszúságú Cypher út) |
| GET | `/api/szemelyek/{id}/leszarmazottak` | Összes leszármazott |
| GET | `/api/szemelyek/{id}/kepek` | Fotók, amelyeken a személy szerepel |
| PUT / DELETE | `/api/szemelyek/{id}/profilkep` | Profilkép beállítása (`{kepId}`: a személy kerete azon a fotón) / törlése |
| GET | `/api/egyezesek?tulajdonos=` | Egy felhasználó értesítései (`olvasatlanDb` + lista) |
| PATCH | `/api/egyezesek/{id}/olvasott?tulajdonos=` | Egy értesítés olvasottnak jelölése |
| PATCH | `/api/egyezesek/olvasott?tulajdonos=` | Az összes olvasottnak jelölése |
| POST | `/api/egyezesek/ujrakereses` | Teljes újrakeresés minden fa között (idempotens) |

Hiba esetén a válasz törzse: `{"hiba": "..."}` (400 hibás kérés / GEDCOM, 403 nem a fa tulajdonosa, 404 nem található, 413 túl nagy fájl, 415 nem támogatott képformátum).

## Konzultációs demó

A `backend/demo.http` fájl a konzultációk forgatókönyve (VS Code **REST Client** bővítmény). Előtte tegyél egy saját családi fotót ide: `backend/demo-kep.jpg`.
A fájl a következőket mutatja be:
- egy második felhasználó (`bela`) fájának importja a `dummy2.ged`-ből
- az ütközés-értesítések mindkét felhasználónál
- egy fotó feltöltése és címkézése
- profilkép beállítása
- takarítás
- (5. sprint) a Kovács család importja az elrendező algoritmushoz
- (7. sprint) egy fa felépítése kézzel: új fa, személyek, család, módosítás, a jogosultság (403), a
  körkörös rokonság elutasítása, export, törlések, ékezetes felhasználónév

A `dummy2.ged` szándékos esetei:
- `Robert Eugene /WILLIAMS/` (1822) egyezik: a nagybetűs írás nem számít
- `Joe /Williams/` (1861) egyezik
- `Mary /Wilson/` (1828) **nem** egyezik a `Mary Ann /Wilson/` személlyel: ez a pontos egyezés korlátja, a hasonlóság-alapú keresés későbbi továbbfejlesztés

## Hasznos Cypher lekérdezések (Neo4j Browser)

```cypher
// A teljes gráf
MATCH (n)-[r]->(m) RETURN n, r, m

// Fotó-taggelés: ki szerepel melyik képen (a keret a kapcsolat tulajdonsága)
MATCH p=(:Szemely)-[:SZEREPEL_RAJTA]->(:Kep) RETURN p

// Ütközések a különböző felhasználók fái között
MATCH p=(:Csaladfa)-[:TARTALMAZ]->(:Szemely)-[:LEHETSEGES_EGYEZES]-(:Szemely)<-[:TARTALMAZ]-(:Csaladfa) RETURN p

// Duplikált élek ellenőrzése (üres eredmény = rendben)
MATCH (a)-[r]->(b) WITH a, b, type(r) AS t, count(*) AS c WHERE c > 1 RETURN a, b, t, c
```

Az indexelt egyezési kulcs és a naiv összehasonlítás végrehajtási terve (a szakdolgozathoz; nagy fánál látványos a különbség):

```cypher
// Naiv: minden személypárt összehasonlít (CartesianProduct), a toLower() miatt index nélkül
PROFILE MATCH (a:Szemely), (b:Szemely)
WHERE id(a) < id(b) AND toLower(a.vezeteknev) = toLower(b.vezeteknev)
  AND toLower(a.keresztnev) = toLower(b.keresztnev) AND a.szuletesiEv = b.szuletesiEv
RETURN count(*)

// Kulccsal: személyenként egy indexkeresés (NodeIndexSeek)
PROFILE MATCH (a:Szemely) WHERE a.egyezesKulcs IS NOT NULL
MATCH (b:Szemely {egyezesKulcs: a.egyezesKulcs}) WHERE id(a) < id(b)
RETURN count(*)
```
