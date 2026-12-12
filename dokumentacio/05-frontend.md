# Frontend

Vue 3 (Composition API, `<script setup>`) és TypeScript, külső komponenskönyvtár és elrendező modul
nélkül; a fa natív SVG-vel rajzolódik.

## Szerkezet (`frontend/src/`)

| Hely | Tartalom |
|---|---|
| `App.vue` | az alkalmazás állapota (fák, kiválasztott fa és személy, lap, felhasználó, értesítések, nyitott párbeszédablakok), a nézet szinkronizálása az URL-lel |
| `api/kliens.ts`, `api/tipusok.ts` | a REST-hívások (`fetch` + egységes `ApiHiba`), a backend DTO-inak típusai, az `X-Felhasznalo` fejléc |
| `elrendezes/` | a saját elrendező algoritmus és a vonalszínezés (keretrendszertől független, tiszta TypeScript) |
| `components/` | a nézetek és párbeszédablakok |
| `utils/` | tiszta függvények: formázás, keresés, nagyítás, rokonság, címkekeretek, kapcsolat-felvételi szabályok, személyűrlap |

Fő komponensek:

| Komponens | Szerep |
|---|---|
| `CsaladfaNezet` / `CsaladfaRajz` / `SzemelyKartya` | a fa nézete (nagyítás, mozgatás, kiemelés, középre hozás) és rajza |
| `SzemelyPanel` | a kiválasztott személy részletei, rokonai, fotói, egyezései; a saját fán a szerkesztés belépési pontja |
| `SzemelyUrlap` + `SzemelyMezok` | új személy és a személy adatainak szerkesztése |
| `KapcsolatParbeszed` + `SzemelyValaszto` | szülő, házastárs vagy gyermek felvétele, új vagy meglévő személyként |
| `CsaladUrlap` | egy család tagjainak és házasságkötési dátumának szerkesztése, a család törlése |
| `UjFaParbeszed`, `GedcomFeltoltes` | új, üres fa; GEDCOM-import (a felismert kódolással és a figyelmeztetésekkel) |
| `KepekNezet` / `KepNezo` | fotók, címkék húzással rajzolt kerettel, profilkép |
| `SzemelyKereso`, `ErtesitesekMenu` | ékezetfüggetlen névkeresés; az ütközés-detektálás értesítései |

A nézet állapota az URL-ben van (`?fa=…&szemely=…&lap=fotok&kep=…`), így egy fa, személy vagy fotó
linkelhető, és frissítés után ugyanott folytatódik.

## Szerkesztés a felületen (7. sprint)

- **Ki szerkeszthet:** `szerkesztheto = graf.tulajdonos === felhasznalo`. A saját fán megjelennek a
  szerkesztő gombok, más fáján egy „Csak olvasható: X fája” jelzés; a fotók lapon a feltöltés és a
  címkézés is csak a saját fán érhető el. A backend ettől függetlenül ellenőriz (403), a felület
  csak nem kínál fel olyat, ami úgyis elutasításra kerülne.
- **Belépési pontok:** az eszköztár („Új személy”, „Átnevezés”, „Fa törlése”), a fejléc („Új fa”), az
  üres fa állapota („Az első személy felvétele”), és a személy panelje („Adatok szerkesztése”,
  „Személy törlése”, „+ Szülő / + Házastárs / + Gyermek”, a családjai „Szerkesztés” gombbal).
- **Kapcsolat felvétele** (`utils/kapcsolatMuveletek.ts`, tiszta függvények, egységtesztekkel):
  egy új rokon mindig egyetlen családművelet: új család, vagy egy meglévő bővítése.
  - `celCsaladok`: melyik családba kerülhet. Szülő: a hiányos (egyszülős) szülői családba, a meglévő
    szülő párjaként, különben új szülői családba. Házastárs: alapból új házasság, vagy egy egyszülős
    saját család gyermekeinek másik szülőjeként. Gyermek: a személy bármelyik saját családjába (a
    párbeszédablak felsorolja: „Kovács János és Tóth Katalin gyermekeként”), vagy új egyszülős családba.
  - `kizartSzemelyek`: aki nem választható (önmaga, a meglévő ilyen rokon, és aki körkörös rokonságot
    okozna: a leszármazott nem lehet szülő, az ős nem lehet gyermek).
  - `kapcsolatFelvetele`: a backendnek küldendő kérés; a meglévő család minden tagját megtartja.
- **Kényelmi alapértékek:** a házastárs és a második szülő neme a meglévőével ellentétes, az új
  gyermek az apa vezetéknevét kapja.
- **Visszavonás hiba esetén:** ha új személyt vettünk fel, de a kapcsolat nem jött létre (pl. a
  backend elutasította), a párbeszédablak az új személyt törli, így nem marad kapcsolat nélküli
  személy a fában.
- **A családűrlap** ugyanazokat a szabályokat ellenőrzi mentés előtt, mint a backend
  (`csaladKeresHiba`); egy tagúvá váló családnál a mentés helyett a törlést ajánlja.
- **Módosítás után** a gráf újratöltődik; a nézet (nagyítás, eltolás) és a kiválasztás megmarad, az
  új személy kiválasztódik és a nézet közepére kerül; a fák listája (létszám) és az értesítések is
  frissülnek.
- **Ékezetes felhasználónév:** a kliens a fejlécet URL-kódolva küldi (`encodeURIComponent`), mert a
  böngésző a nem Latin-1 karaktert tartalmazó fejlécet elutasítja.

## Elrendezés és színezés

Részletesen: [../frontend/ELRENDEZES.md](../frontend/ELRENDEZES.md). Röviden:
- Sugiyama-féle rétegezett rajzolás: generációk (leghosszabb út relaxációval, ellentmondások előzetes
  felderítésével), házastársi egységek, keresztezés-csökkentés (baricentrum + szomszédos csere),
  vízszintes koordináták (sorrendtartó legkisebb négyzetes elhelyezés, PAVA), vonalak sávkiosztással.
- A családi vonalak színezése (a 6. sprintben konzulensi javaslatra): az egymást keresztező vagy
  egymás mellett futó családok különböző színt kapnak (DSATUR-alapú gráfszínezés egy 7 színű,
  a háttéren legalább 3:1 kontrasztú palettával).

## Teljesítmény

- **Elrendezés valós fájlokon** (7. sprint után): pres.ged 2145 fő: 0,2 s; royal92.ged 3010 fő: 0,4 s
  (előtte 1,9 s). A javítások leírása az ELRENDEZES.md-ben.
- **Rámutatás:** a fa a rámutatott személy vagy család alapján kiemel. Korábban minden egérmozgás új
  objektumot írt az állapotba, ami a kiemelést és az egész rajzot újraszámoltatta, akkor is, ha az
  egér ugyanazon a kártyán maradt; most csak az elem váltásakor változik.
- Az elrendezés a fő szálon fut, így egy 3000 fős fánál betöltéskor és szerkesztés után kb. fél
  másodpercig nem reagál a felület (továbbfejlesztés: Web Worker).

## Akadálymentesség

- A fa billentyűzettel is kezelhető: `+`/`-`/`0` nagyítás, nyilak a mozgatáshoz, Enter vagy szóköz
  a kártyán a kiválasztáshoz, Escape a kiválasztás megszüntetéséhez.
- A párbeszédablakok `role="dialog"` és `aria-modal` jelöléssel nyílnak, az első mező kapja a fókuszt,
  Escape-re bezárulnak; a hibaüzenetek `role="alert"`.
- Látható fókuszkeret, a csökkentett mozgás beállítás tiszteletben tartása, a vonalszínek
  kontrasztja legalább 3:1.
