# Technikai jegyzetek a szakdolgozathoz

A 7. sprint (2026. december 1–14.) végén rendszerezett jegyzetek a tavaszi félévben megírandó
dolgozathoz. Mindegyik fájl egy-egy leendő fejezet nyersanyaga: tények, döntések az indoklásukkal,
mérések, és hogy a kódban hol található a megvalósítás.

| Fájl | Tartalom | Javasolt fejezet |
|---|---|---|
| [01-architektura.md](01-architektura.md) | rétegek, technológiák és verziók, adatfolyamok | Rendszerterv |
| [02-adatmodell.md](02-adatmodell.md) | a Neo4j gráfmodell, invariánsok, indexek | Adatmodell |
| [03-gedcom-import.md](03-gedcom-import.md) | parser, karakterkódolások, hiányos fájlok, kötegelt mentés, export | Megvalósítás: import |
| [04-backend.md](04-backend.md) | REST API, szerkesztés (CRUD), jogosultság, ütközés-detektálás, fotók | Megvalósítás: backend |
| [05-frontend.md](05-frontend.md) | felület, szerkesztő párbeszédablakok, elrendezés, teljesítmény | Megvalósítás: frontend |
| [06-teszteles.md](06-teszteles.md) | tesztstratégia, stresszteszt valós fájlokkal, talált hibák, mérések | Tesztelés |
| [07-dontesek-es-korlatok.md](07-dontesek-es-korlatok.md) | döntések, korlátok, továbbfejlesztési lehetőségek | Összegzés |

Az elrendező algoritmus részletes leírása, mérései és irodalma külön dokumentumban van:
[../frontend/ELRENDEZES.md](../frontend/ELRENDEZES.md).

## A fejlesztés menete (az ütemterv sprintjei)

| Sprint | Fő eredmény |
|---|---|
| 1–3. | GEDCOM-parser, a gráf felépítése és mentése Neo4j-be, REST API, GEDCOM-export |
| 4. | fotók és fotó-taggelés adatbázis-szinten, pontos egyezésen alapuló ütközés-detektálás és értesítések, Testcontainers-alapú integrációs tesztek, az 1 MB-os feltöltési korlát javítása |
| 5. | Vue 3 + TypeScript frontend, saját elrendező algoritmus (Sugiyama-féle rétegezés) |
| 6. | a felület finomhangolása: nagyítás, panelek, keresés, fotó-címkézés a felületen, a családi vonalak színezése (konzulensi javaslat) |
| 7. | a családfa szerkesztése (CRUD) tulajdonosi jogosultsággal, stresszteszt valós GEDCOM fájlokkal és az így talált hibák javítása, teljesítményjavítások, ez a dokumentáció |

## Mérések környezete

Minden idő fejlesztői gépen mért érték (Linux, JDK 25, Node 24, Neo4j 5.26 Dockerben); a pontos
számok gépenként eltérnek, az arányok a lényegesek. Ahol több futásból számoltunk, a medián szerepel.
