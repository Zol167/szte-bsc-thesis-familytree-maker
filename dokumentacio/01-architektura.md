# Architektúra

## Áttekintés

Háromrétegű webalkalmazás: böngészőben futó egyoldalas alkalmazás (SPA), REST API-t nyújtó Spring Boot
backend, és Neo4j gráfadatbázis. A fotók fájljai a backend gépének lemezére kerülnek, az adatbázisban
csak a leírójuk van.

```mermaid
flowchart LR
  B["Böngésző<br/>Vue 3 + TypeScript<br/>elrendezés és SVG-rajz"] -- "REST / JSON<br/>(X-Felhasznalo fejléc)" --> S["Spring Boot backend<br/>controller → service → Neo4jClient / SDN"]
  S -- "Bolt, Cypher" --> N[("Neo4j 5.26<br/>gráfadatbázis")]
  S -- "fájlműveletek" --> F[("feltoltesek/<br/>képfájlok")]
```

Fejlesztés közben a Vite fejlesztői szervere a `/api` kéréseket a backendhez továbbítja (proxy), így
nincs szükség CORS-beállításra; külön kiszolgált buildnél a `VITE_API_URL` adja meg a backend címét.

## Technológiák

| Réteg | Technológia | Verzió |
|---|---|---|
| Adatbázis | Neo4j Community (Docker Compose) | 5.26 |
| Backend | Java (fordítási szint 21, futtatás JDK 25-tel), Spring Boot, Spring Data Neo4j | Boot 3.3.0 |
| Backend tesztek | JUnit 5, Spring MockMvc, Testcontainers (`neo4j:5.26-community`) | Testcontainers 1.21.4 |
| Frontend | Vue (Composition API, `<script setup>`), TypeScript, Vite | Vue 3.5.44, TS 6.0.3, Vite 8.3.5 |
| Frontend tesztek | Vitest, @vue/test-utils, jsdom | Vitest 5.0.5 |
| Futtatókörnyezet | Node.js | 24 LTS |

Környezeti tanulságok (a dolgozatban a fejlesztői környezet leírásához):
- A Spring Boot 3.3.0 által kezelt Testcontainers 1.19.8 nem működik Docker 29-cel, ezért a verzió
  felül van írva 1.21.4-re (`pom.xml`).
- A Spring Boot 3.3.0 által kezelt Byte Buddy nem ismeri a JDK 25-öt, a Spring tesztkörnyezete pedig
  minden `@SpringBootTest`-ben inicializálja a Mockitót. Mivel a tesztek nem használnak mockot, a
  Mockito ki van zárva a `spring-boot-starter-test`-ből.
- A TypeScript a 6.0-s sorozatra van rögzítve: a 7-es főverzió a natív (Go nyelvű) fordító, a
  `vue-tsc` pedig a JavaScript-alapú fordító API-ját használja.

## A backend rétegei (`backend/src/main/java/hu/szte/familytree/`)

| Csomag | Felelősség | Példák |
|---|---|---|
| `controller` | HTTP-végpontok, a jogosultság-ellenőrzés meghívása, egységes hibaválasz | `CsaladfaController`, `SzerkesztesController`, `KepController`, `EgyezesController`, `HibaKezelo` |
| `service` | üzleti logika, Cypher-lekérdezések, tranzakciók | `GedcomParserService`, `GrafEpitoService`, `SzerkesztesService`, `JogosultsagService`, `UtkozesDetektaloService`, `KepService` |
| `model` | Spring Data Neo4j entitások és a parser eredménye | `Csaladfa`, `Szemely`, `Csalad`, `Kep`, `SzerepelRajta`, `GedcomAdatbazis` |
| `dto` | a REST API rekordjai (Java `record`), a kérések ellenőrzésével | `SzemelyKeres`, `CsaladKeres`, `CsaladfaGrafDto` |
| `repository` | SDN repositoryk (betöltés, egyszerű lekérdezések) | `SzemelyRepository` (ősök, leszármazottak) |
| `config` | indításkori indexlétrehozás | `IndexInicializalo` |

Az írási műveletek többsége közvetlen Cypher (`Neo4jClient`), nem az SDN `save()`. Ennek oka, hogy
az SDN egy részlegesen betöltött entitás mentésekor a be nem töltött kapcsolatait törölheti (pl. egy
személy fotócímkéit), és a kaszkádolt mentés nagy fáknál lassú (lásd [03-gedcom-import.md](03-gedcom-import.md)).

## Adatfolyamok

**GEDCOM import** (`POST /api/csaladfak`, multipart):
1. `GedcomParserService`: bájtok → karakterkódolás felismerése → sorok → személyek és családok
   (a hiányos fájlok javításával, figyelmeztetésekkel)
2. `GrafEpitoService.csaladfaEpitese`: a hivatkozások feloldása, az egyezési kulcsok kiszámítása
3. kötegelt mentés néhány `UNWIND`-os Cypher-utasítással
4. `UtkozesDetektaloService.keresesFaban`: egyezések más felhasználók fáival

Mindez egy tranzakcióban: hibás fájlból semmi sem kerül az adatbázisba.

**Megjelenítés** (`GET /api/csaladfak/{id}/graf`): a backend lapos szerkezetet ad (személyek, családok
a szülők és gyermekek azonosítóival, profilképek). Az elrendezést (koordináták, vonalak) a böngésző
számolja, mert az a megjelenítés része, és a nézet (kiemelés, nagyítás) interaktív.

**Szerkesztés** (pl. `PUT /api/szemelyek/{id}`): a kliens az `X-Felhasznalo` fejlécben küldi a
felhasználó nevét → `JogosultsagService` megkeresi az elem fáját és ellenőrzi a tulajdonost →
`SzerkesztesService` a változást egy tranzakcióban végzi el (ellenőrzésekkel, pl. körkörös rokonság) →
az érintett személy egyezései frissülnek → a frontend újratölti a gráfot, a nézet és a kiválasztás megmarad.
