# Döntések, korlátok, továbbfejlesztés

## Tervezési döntések

| Döntés | Indoklás | Elvetett alternatíva |
|---|---|---|
| Gráfadatbázis (Neo4j) | a rokonság gráf; az ősök, leszármazottak, körkörösség változó hosszúságú úttal egy lekérdezés | relációs adatbázis rekurzív lekérdezésekkel |
| A család külön csúcs | a GEDCOM `FAM` modellje; a szülőpár egysége, többszörös házasság, házassági adatok, egyszülős család (lásd [02-adatmodell.md](02-adatmodell.md)) | közvetlen szülő–gyermek élek |
| Saját elrendező algoritmus | a családfa sajátosságai (házaspárok egy egységben, generációk, színezés) és a dolgozat algoritmikus része | általános gráfrajzoló könyvtár |
| Az elrendezés a böngészőben fut | megjelenítési feladat, a backend lapos, újrahasznosítható adatot ad | szerveroldali koordináták |
| Pontos egyezés indexelt kulccsal | determinisztikus, gyors (személyenként egy indexkeresés), magyarázható | hasonlóság-alapú (fuzzy) keresés |
| Relatív (0–1) címkekoordináták a kapcsolaton | független a megjelenítési mérettől; egy személy–kép párhoz egy keret | pixelkoordináták, külön címke-csúcs |
| Profilkép = egy címke jelzése | nincs külön kép a profilképhez, a fotóból vágjuk ki | külön feltöltött profilkép |
| Tulajdonosi jogosultság fejlécből, bejelentkezés nélkül | a konzulens kérése a saját fa szerkesztése volt, adminisztrátor nélkül; a hitelesítés a dolgozat keretein kívül esik, az ellenőrzés egy helyen cserélhető | teljes hitelesítés (Spring Security) |
| URL-kódolt felhasználónév a fejlécben | a HTTP-fejléc csak Latin-1, a magyar ő/ű nem fér bele | lekérdezési paraméter (a naplókban és a linkekben megjelenne) |
| A család módosítása a tagok teljes listájával | egy kérés, egy tranzakció, egyértelmű végállapot, egyszerű ellenőrzés | tagonkénti hozzáadás/eltávolítás végpontok |
| Körkörös rokonság elutasítása, a „mostohaszülő házastársa” elfogadása | az első adathiba, a második valós (royal92.ged); az elrendezés kezeli | mindkettő elutasítása |
| Kötegelt Cypher-mentés importkor | 15–17-szer gyorsabb, mint az SDN kaszkádolt mentése | SDN `save()` |
| Közvetlen Cypher a módosításoknál | az SDN egy részlegesen betöltött entitás mentésekor a többi kapcsolatát törölheti | SDN `save()` |

## Korlátok

- **Nincs hitelesítés:** bárki bárminek a nevében küldhet kérést; a jogosultság csak a szándékos
  hibák ellen véd, nem a rosszindulatú kliens ellen.
- **Pontos egyezés:** eltérő névírás (Mary / Mary Ann, Kovács / Kovacs), becenév vagy egy év eltérés
  esetén nincs értesítés; az egyezést elfogadni vagy a két személyt összevonni nem lehet.
- **GEDCOM-részhalmaz:** a jegyzetek, források, helyek, multimédia-hivatkozások nem kerülnek
  feldolgozásra; az export mindig UTF-8 (ANSEL-be nem exportál).
- **Egyidejű szerkesztés:** nincs zárolás vagy verziókezelés, az utolsó módosítás érvényes; a
  felület a saját módosításai után tölti újra a fát, más felhasználóét nem látja azonnal.
- **Nincs visszavonás és változásnapló** a szerkesztésekhez.
- **Belső azonosítók:** az API a Neo4j `id()` értékét használja, amely a Neo4j 5-ben elavult
  (`elementId()` az utódja); a figyelmeztetéseket a naplóban elnyomjuk.
- **Nagy fák a felületen:** az elrendezés a fő szálon fut (3000 főnél kb. 0,4 s); a rajz minden
  kártyát kirajzol (nincs nézetre vágás).
- **Elrendezés:** a hosszú, több generációt átívelő élek nincsenek köztes pontokra bontva; ellentmondó
  generációknál komponensenként csak az első ellentmondás érintettjeit nevezi meg.
- **Fotók:** a backend gépének lemezén vannak (nincs objektumtároló), EXIF-forgatás nincs.

## Továbbfejlesztési lehetőségek

1. Hitelesítés (Spring Security, munkamenet vagy token); megosztás más felhasználókkal (olvasási vagy
   szerkesztési joggal).
2. Hasonlóság-alapú egyezéskeresés (ékezet nélküli összevetés, becenevek, ±1–2 év, a szülők és a
   házastárs egyezése mint további bizonyíték), az egyezés elfogadása és a fák összekapcsolása.
3. Az elrendezés Web Workerbe helyezése; nagy fánál nézetre vágott rajzolás.
4. Bővebb GEDCOM-támogatás (helyek, források, jegyzetek), export ANSEL-ben is.
5. Változásnapló és visszavonás; optimista zárolás egyidejű szerkesztéshez.
6. `elementId()`-alapú azonosítók.
