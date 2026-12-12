# Backend: REST API, szerkesztés, jogosultság, ütközés-detektálás

A végpontok teljes listája a [README](../README.md#rest-api) táblázatában van; itt a működésük lényege.

## Hibakezelés (`HibaKezelo`)

Egységes válasz: `{"hiba": "magyar nyelvű üzenet"}`.

| Kód | Mikor |
|---|---|
| 400 | hibás GEDCOM, érvénytelen kérés (pl. három szülő, kilógó címkekeret), körkörös rokonság |
| 403 | nincs megadva felhasználó, vagy nem ő a fa tulajdonosa |
| 404 | nem létező fa, személy, család vagy fotó |
| 413 | túl nagy feltöltés (a korlát 50 MB; az 1 MB-os alapértéket a 4. sprintben javítottuk) |
| 415 | nem támogatott képformátum (csak JPEG, PNG, GIF, WebP) |

## Jogosultság (`JogosultsagService`)

A követelmény (konzulensi egyeztetés): a felhasználó a saját fáját szerkesztheti, adminisztrátor nincs.
Bejelentkezés nincs, ez a dolgozat keretein kívül esik; a felhasználó nevét a kliens küldi.

- **Fejléc:** `X-Felhasznalo`, URL-kódolva. A HTTP-fejléc értéke csak Latin-1 karakter lehet (a
  böngésző `fetch` függvénye a „ő” és „ű” betűt elutasítja), ezért „Kovács Ödön” →
  `Kov%C3%A1cs%20%C3%96d%C3%B6n`; a backend dekódolja és levágja a szóközöket.
- **Fa szintű művelet** (`faSzerkesztese`): átnevezés, törlés, új személy, új család, fotó feltöltése.
- **Elem szintű művelet** (`elemSzerkesztese`): az elemtől (személy, család, fotó) a fájáig egy
  lépés (`(f:Csaladfa)-[:TARTALMAZ]->(n)`), és a fa tulajdonosa dönt.
- Hiányzó vagy üres fejléc: 403 „A szerkesztéshez meg kell adni a felhasználót (X-Felhasznalo
  fejléc)”; más felhasználó: 403 „Ezt a családfát csak a tulajdonosa (X) szerkesztheti”.
- Kivétel a GEDCOM-import: ott a tulajdonos az űrlap mezője (így lehet egy másik felhasználó fáját is
  importálni, ami az ütközés-detektálás bemutatásához kell).
- Az ellenőrzés egy helyen van, így egy későbbi valódi hitelesítés (pl. Spring Security, munkamenet
  vagy token) csak a felhasználó meghatározását cseréli.

## Szerkesztés (`SzerkesztesService`, `SzerkesztesController`)

Minden módosítás egy tranzakció (`@Transactional`), közvetlen Cypherrel.

**Személy**
- *Létrehozás:* a kérés ellenőrzése (`SzemelyKeres.normalizalt()`: felesleges szóközök nélkül,
  legalább az egyik név, a nem M/F/U, mezőnként legfeljebb 100 karakter), új GEDCOM-azonosító
  (`@I{legnagyobb+1}@`), a születési év és az egyezési kulcs kiszámítása, majd az egyezések keresése.
- *Módosítás:* `SET sz += $adat`: a `null` érték törli a tulajdonságot, így az űrlapon kiürített mező
  törlődik. Utána az egyezések frissülnek: az elavult `LEHETSEGES_EGYEZES` élek törlődnek, az újak
  létrejönnek.
- *Törlés:* a személy és minden kapcsolata (`DETACH DELETE`: családtagság, fotócímkék, egyezések);
  utána az érintett családok közül a kettőnél kevesebb tagúak is törlődnek:

```cypher
MATCH (sz:Szemely) WHERE id(sz) = $id
OPTIONAL MATCH (sz)-[:SZULO_A]->(sajat:Csalad)
OPTIONAL MATCH (szulo:Csalad)-[:GYERMEKE]->(sz)
WITH sz, collect(DISTINCT sajat) + collect(DISTINCT szulo) AS csaladok
DETACH DELETE sz
WITH csaladok UNWIND csaladok AS cs WITH DISTINCT cs
WHERE COUNT { (:Szemely)-[:SZULO_A]->(cs) } + COUNT { (cs)-[:GYERMEKE]->(:Szemely) } < 2
DETACH DELETE cs
```

**Család**
- A kérés a tagok teljes listája: `{szuloIdk, gyermekIdk, hazassagDatum}`; módosításkor a régi
  tagság lecserélődik (egyszerűbb és egyértelműbb, mint a tagonkénti végpontok).
- Ellenőrzés: legfeljebb két szülő, legalább két tag, nincs átfedés (`CsaladKeres.ellenorzott()`), a
  tagok ugyanabban a fában vannak, és a mentés után nincs körkörös rokonság (a Cypher-ellenőrzés a
  [02-adatmodell.md](02-adatmodell.md#invariánsok-a-backend-tartja-fenn) fájlban). Körnél a kivétel
  visszagörgeti a tranzakciót, a család változatlan marad.
- *Törlés:* csak a család (és a tagsági élek); a tagok megmaradnak.

**Fa:** üres fa létrehozása (`POST /api/csaladfak` JSON törzzsel, a multipart importtal azonos
útvonalon, a `Content-Type` különbözteti meg), átnevezés (`PATCH`), törlés (a fotófájlokkal együtt).

## Ütközés-detektálás (`UtkozesDetektaloService`)

**Cél:** ha ugyanaz a személy több felhasználó fájában is szerepel, mindkét felhasználó értesítést kap.

- **Egyezés:** különböző tulajdonosok fái között az `egyezesKulcs` pontos egyezése (normalizált
  vezetéknév, keresztnév, születési év). A kis- és nagybetű, valamint a szóközök nem számítanak, az
  ékezetek igen (Kovács ≠ Kovacs).
- **Hatékonyság:** a kulcs indexelt, így új fánál személyenként egy indexkeresés:

```cypher
MATCH (uj:Csaladfa)-[:TARTALMAZ]->(a:Szemely) WHERE id(uj) = $faId AND a.egyezesKulcs IS NOT NULL
MATCH (masFa:Csaladfa)-[:TARTALMAZ]->(b:Szemely {egyezesKulcs: a.egyezesKulcs})
WHERE masFa.tulajdonos <> uj.tulajdonos
MERGE (a)-[e:LEHETSEGES_EGYEZES]-(b) ON CREATE SET e.letrehozva = $most, e.lattak = []
```

  A naiv megoldás (minden személypár összevetése `toLower()`-rel) a végrehajtási tervben
  Descartes-szorzat; a `PROFILE` összevetés a README-ben van.
- **Mikor fut:** importkor (az új fára), személy felvételekor és módosításakor (arra az egy
  személyre), és kérésre teljes újrakeresés (`POST /api/egyezesek/ujrakereses`). Az irányítatlan
  `MERGE` miatt idempotens.
- **Értesítés:** az él `lattak` listája azokat a tulajdonosokat tartalmazza, akik már olvasták; így
  egy él két felhasználó két külön olvasott/olvasatlan állapotát hordozza.
- **Szándékos korlát:** a pontos egyezés nem talál „Mary” és „Mary Ann”, vagy eltérő év esetén;
  ezt a `dummy2.ged` demóadat mutatja be. A hasonlóság-alapú keresés továbbfejlesztési lehetőség.

## Fotók (`KepTaroloService`, `KepService`)

- Tárolás: `familytree.kep-konyvtar` (alapból `feltoltesek/`), generált UUID fájlnévvel; a fájl
  betöltésekor útvonal-ellenőrzés (nem léphet ki a könyvtárból).
- Formátum: JPEG, PNG, GIF vagy WebP. A formátumot a fájl tartalmából ismerjük fel (nem a kliens által
  küldött típusból), a pixelméretet a képfejlécből olvassuk, a kép teljes dekódolása nélkül. Kivétel a
  WebP, amelyet a JDK nem tud olvasni: ezt a bejelentett típus alapján fogadjuk el, a mérete ismeretlen.
- Ha az adatbázis-művelet sikertelen, a már elmentett fájl törlődik; fotó vagy fa törlésekor a fájlok is.
- Címkézés Cypherrel (`MERGE` a kapcsolatra), nem SDN-mentéssel: egy részlegesen betöltött személy
  mentése a többi címkéjét törölné.
- A kiszolgált képfájl `X-Content-Type-Options: nosniff` fejlécet kap.
