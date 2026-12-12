# GEDCOM import és export

## A formátum röviden

A GEDCOM sororientált szöveges formátum: `szint [@azonosító@] címke [érték]`. A 0. szintű rekordok
közül a személy (`INDI`) és a család (`FAM`) érdekes. A rokonság kétszer van leírva: a családban
(`HUSB`, `WIFE`, `CHIL`) és a személynél (`FAMC`: gyermekként, `FAMS`: szülőként).

```
0 @I1@ INDI
1 NAME István /Kovács/
1 SEX M
1 BIRT
2 DATE 12 MAR 1842
1 FAMS @F1@
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
1 MARR
2 DATE 1866
```

A feldolgozott részhalmaz: `NAME` (`GIVN`, `SURN` alrekordokkal), `SEX`, `BIRT`/`DEAT` dátuma,
`HUSB`, `WIFE`, `CHIL`, `FAMC`, `FAMS`, `MARR` dátuma. A többi címkét (pl. `NOTE`, `SOUR`, `PLAC`)
a parser átugorja.

## Karakterkódolás (`GedcomKodolas`, `AnselDekodolo`)

A valós fájlok jelentős része nem UTF-8: régi programok ANSEL, IBM PC (CP437) vagy Windows-kódolással
írták őket. A felismerés sorrendje:

1. **Bájtsorrend-jel (BOM):** UTF-8, UTF-16BE, UTF-16LE.
2. **Jel nélküli UTF-16:** a fájl `0 HEAD` sorral kezdődik, így minden második bájt 0.
3. **Csak ASCII tartalom:** bármelyik ASCII-kompatibilis kódolás ugyanazt adja (a felület ezt
   jelzi: „ANSEL (ASCII tartalom)”).
4. **Érvényes UTF-8:** sok program UTF-8-at ír akkor is, ha a fejlécben mást deklarál; ilyenkor az
   UTF-8 győz („UTF-8 (deklarálva: ANSEL)”). Véletlen egyezés gyakorlatilag kizárt: a nem ASCII
   bájtok csak szigorú mintázatban alkotnak érvényes UTF-8-at.
5. **A fejléc `1 CHAR` sora szerint:**

| Deklaráció | Dekódolás |
|---|---|
| `ANSEL` | saját dekóder (lásd lent) |
| `IBMPC`, `IBM-PC`, `IBM437`, `CP437` | IBM437 |
| `ANSI`, `WINDOWS-1252`, `CP1252`, `ASCII` | Windows-1252; ha a fejlécben `LANG Hungarian`: Windows-1250 (ő, ű) |
| `WINDOWS-1250`, `CP1250` | Windows-1250 |
| `ISO-8859-2`, `LATIN2` / `ISO-8859-1`, `LATIN1` | a megfelelő ISO-kódolás |
| `MACINTOSH`, `MACROMAN` | Mac Roman |
| ismeretlen vagy hiányzó | Windows-1252 (minden bájtot el tud olvasni), a felirat jelzi |

**ANSEL** (ANSI/NISO Z39.47, a GEDCOM 5.5 alapértelmezett kódolása): az egybájtos különleges betűk
(pl. 0xA1 = Ł, 0xA2 = Ø, 0xCF = ß) mellett az ékezetek **kombináló jelek, amelyek megelőzik az alapbetűt**
(a Unicode-ban követik). A dekóder a jeleket a következő alapbetűig visszatartja, utána írja ki, végül
NFC-normalizál, így az eredmény egy kompozit karakter. Példa: `K o v 0xE2 a c s` → „Kovács” (0xE2: éles
ékezet). A magyar ő és ű a 0xEE kettős éles ékezettel (U+030B) készül. A sorvég előtt álló, alapbetű
nélküli jelek a sorvég elé kerülnek, az ismeretlen bájt helyén U+FFFD áll.

A felismert kódolás az import válaszában (`karakterkeszlet`) és a felületen is megjelenik.

## Tűrés és javítások (`GedcomParserService`)

| Eltérés | Kezelés |
|---|---|
| sorvég: CRLF, LF vagy CR (régi Mac) | mindhárom sorhatár |
| több szóköz, tabulátor, behúzás | a sor szóközök mentén bomlik |
| kisbetűs nem (`1 SEX m`) | nagybetűre |
| perjel nélküli név (`1 NAME Kovács István` + `GIVN`/`SURN`) | a vezetéknév a `SURN` alapján válik le |
| több `NAME` | az első érvényes |
| kapcsolat csak a személynél (`FAMC`/`FAMS`, a családban nem) | a családhoz is hozzáadja (a szülőt a neme szerint `HUSB`/`WIFE` helyre) |
| hivatkozott, de hiányzó `FAM` rekord | a hivatkozásokból létrehozza |
| kettőnél több szülő | a többletet kihagyja |
| nem létező személyre mutató hivatkozás | kihagyja |
| ismétlődő azonosító | az utolsó rekord érvényes |

Minden javítás figyelmeztetést ad (legfeljebb öt példával), ezeket a válasz `figyelmeztetesek` listája
és a felület importablakja is mutatja:
- „N kapcsolat csak a személy rekordjában szerepelt (FAMC/FAMS), a családhoz hozzáadtuk”
- „N családnak nem volt FAM rekordja, a hivatkozásokból hoztuk létre: …”
- „N családban kettőnél több szülő szerepelt, a többletet kihagytuk: …”
- „N hivatkozás nem létező személyre mutat, kihagytuk: …”
- „N azonosító többször szerepel, az utolsó rekord érvényes: …”

**Hibák** (400, semmi sem mentődik, mert az import egy tranzakció):
- ha az első nem üres sor sem `szint címke` alakú: „A fájl nem GEDCOM formátumú: az első sor nem
  „szint címke” alakú” (pl. véletlenül feltöltött CSV);
- egyébként a hibás sor számával: „Hiányos GEDCOM sor: '…'”, „Érvénytelen szintszám: '…'”.

## Mentés: kötegelt Cypher (`GrafEpitoService`)

Az első változat az SDN kaszkádolt mentését használta (`save(csaladfa)`), ami minden csúcsot és élt
külön utasítással írt. A 7. sprint stressztesztjén ez 2–3 ezer személynél 14–18 másodperc volt. A
mostani mentés néhány `UNWIND`-os utasítás:

```cypher
// csúcsok címkénként (Szemely, Csalad): a tulajdonságtérképek listájából egy utasítással
MATCH (f:Csaladfa) WHERE id(f) = $faId
UNWIND range(0, size($adatok) - 1) AS i
CREATE (f)-[:TARTALMAZ]->(n:Szemely)
SET n = $adatok[i]
RETURN i, id(n) AS id ORDER BY i

// élek: [szülő azonosító, család azonosító] párok listájából
UNWIND $elek AS el
MATCH (sz:Szemely) WHERE id(sz) = el[0]
MATCH (cs:Csalad) WHERE id(cs) = el[1]
CREATE (sz)-[:SZULO_A]->(cs)
```

Mérés a futó alkalmazáson (HTTP-kérés ideje, az első a JVM bemelegítése):

| Fájl | Személy / család | SDN-mentéssel | Kötegelt mentéssel |
|---|---|---|---|
| shakespeare.ged | 31 / 11 | 5,65 s (bemelegítés) | 1,09 s (bemelegítés) |
| pres.ged | 2145 / 1042 | 18,27 s | 1,20 s |
| royal92.ged | 3010 / 1422 | 14,23 s | 0,84 s |

A két mentési mód ugyanazt a gráfot adja: a három fájl `/graf` válasza GEDCOM-azonosítók szerint
összevetve minden személyre és családra azonos volt.

## Export (`GedcomExportService`)

`GET /api/csaladfak/{id}/export`: GEDCOM 5.5.1, mindig UTF-8 (`1 CHAR UTF-8`), ugyanazzal a
címkekészlettel, amelyet a parser feldolgoz. Így az import → export → import oda-vissza alakítás
tesztelhető: a stresszteszt minden valós fájlnál ellenőrzi, hogy a visszaolvasott személyek és
családok megegyeznek. A kézzel épített fák is exportálhatók (integrációs teszt: `SzerkesztesIT`).
