# A családfa-elrendező algoritmus

A frontend saját fejlesztésű elrendező algoritmusa (`src/elrendezes/`) a backend gráfjából
(`GET /api/csaladfak/{id}/graf`: személyek és családok) kiszámítja minden személy kártyájának
X, Y koordinátáját és a rokoni vonalakat. Külső elrendező modult nem használ. A rajzolás natív SVG elemekkel történik (`<rect>`, `<text>`, `<path>`), a Vue sablonból.

## Bemenet és kimenet

- **Bemenet:** személyek (`id`, születési év, nem; a figyelmeztetések szövegéhez opcionálisan név és GEDCOM-azonosító) és családok (`szuloIdk`, `gyermekIdk`). A család a GEDCOM `FAM` rekordja, így a gráf páros: személy – család – személy.
- **Kimenet:**
  - minden személyhez a kártya bal felső sarka és a generációja
  - minden családhoz két SVG útvonal (házastársi összekötő, leszármazási „fésű”)
  - a rajz mérete
  - a megmaradt keresztezések száma
  - figyelmeztetések (pl. ellentmondó generációk, az érintettek nevével)

## A lépések

### 0. Előkészítés és komponensek (`graf.ts`)

- **Tisztítás:** az ismeretlen személyre mutató és az ismétlődő hivatkozások kimaradnak, és aki egy családban szülő, az ugyanott nem lehet gyermek.
- **Komponensek:** az egymással rokonságban nem álló ágakat unió–keresés (union–find) adatszerkezet választja szét. Az ágak külön rendeződnek, majd egymás mellé kerülnek; a kapcsolat nélküli személyek szorosabban.

### 1. Generációk (`generaciok.ts`)

A generáció a sor, amelybe a személy kerül (0 = legfelső). Feltételek:
- egy család két szülője (a házastársak) azonos generációban van,
- minden gyermek legalább eggyel a szülei alatt van,
- szülő nélküli családban a testvérek egy generációba kerülnek.

A házastársi egyenlőség 0 súlyú (kétirányú), a leszármazás 1 súlyú él a feltételgráfban. A feltételek
pontosan akkor teljesíthetők, ha ebben nincs pozitív kör.

0. **Ellentmondások felderítése** (7. sprint). Pozitív kört nem csak az „önmaga őse” adathiba okozhat:
   ha valaki a mostohaszülője házastársa lett, a mostohaszülő és a mostohagyermek a házastársi
   láncon át egy sorba kerülne, holott az egyik a másik szülője. Valós példa a royal92.ged mintafájlban:
   Judith előbb Æthelwulf király, majd a fia, Æthelbald felesége volt.
   - A házastársi (és a szülő nélküli testvéri) kapcsolattal összekötött személyek egy csoportba
     kerülnek (unió–keresés). Ha egy szülő és a gyermeke egy csoportba esik, ez a szülő–gyermek feltétel
     nem teljesíthető.
   - A csoportok között a leszármazási éleknek körmentes gráfot kell alkotniuk; a mélységi bejárás
     visszaélei a valódi köröket (valaki a saját őse) szakítják meg.
   - Ezeket a szülő–gyermek feltételeket a sorok kiosztása kihagyja, és a figyelmeztetés megnevezi az
     első ellentmondás érintettjeit (pl. „Ethelwulf (@I1966@), Ethelbald (@I1969@), Judith (@I1970@)”).
     Az ellentmondó kapcsolatnál a gyermek nem a szülője alatti sorba kerül; a fa többi része helyes.
   - Korábban ilyenkor a relaxáció a biztonsági korlátig (*n* körön át) futott: a royal92.ged 2939 fős
     ágán ez 1,4 másodperc volt, és mivel közben a sorok torzultak, sok gyermek a szülője mellé vagy
     fölé került (63 sor a szükséges 83 helyett, 4409 keresztezés a mostani 2160 helyett).
1. **Leghosszabb út relaxációval** (Bellman–Ford-szerűen). Az értékek csak nőnek, így az ellentmondások
   kiszűrése után legfeljebb *n* körben beáll a fixpont (a gyakorlatban a generációk számával arányos
   kör alatt). A korlát csak biztonsági háló.
2. **Gyökerek leengedése.** Akinek a szülei nincsenek a fában (pl. egy beházasodott házastárs
   szülei), az 1. lépés után a legfelső sorban állna. Helyette közvetlenül a legfelső gyermeke fölé kerül.
   - A mozgatás házastársi csoportonként történik, és csak lefelé, a gyermekekig, így egyik
     feltétel sem sérül.
   - Ha a csoport nem-gyökér házastárshoz kötődik, a helye rögzített.
3. **Tömörítés:** a használt generációszámok folytonos újraszámozása (üres sorok nélkül).

### 2. Házastársi egységek (`egysegek.ts`)

Egy egység az egy sorban egymás mellett álló házastársak lánca. Az elrendezés során egyben mozog,
így a házastársak mindig szomszédosak.

- **Házaspár:** alapértelmezésben a férj balra áll.
- **Lánc** (pl. két házasság): a középső személy két házastársa két oldalra kerül:
  [1. feleség, férj, 2. feleség].
- **Csillag** (3+ házasság): a középső személy körül felváltva balra és jobbra.

### 3. Sorrend a generációkon belül (`sorrend.ts`)

A cél a vonalkeresztezések számának csökkentése. Ez általában NP-nehéz feladat, ezért heurisztikák
oldják meg a Sugiyama-féle rétegezett gráfrajzolás mintájára.

1. **Kezdő sorrend mélységi bejárással** a családi szálak mentén: egy egység után rögtön a
   gyermekei következnek, születési sorrendben. Így minden leszármazotti ág kezdetben egy tömbben van.
2. **Baricentrum-módszer**, váltakozó söprésekkel:
   - lefelé minden egység a szülei átlagos pozíciójához,
   - felfelé a gyermekei átlagos pozíciójához rendeződik (stabil rendezéssel).
3. **Az egység tükrözése:** melyik házastárs álljon a saját szülei felé. A tükrözés csak az egység
   saját élei közötti keresztezéseket változtatja meg, így elsősorban ezek száma, döntetlennél a
   távolság dönt.
4. **Szomszédos csere** (transzpozíció, mint a Graphviz `dot` algoritmusában): két szomszédos egység
   helyet cserél, ha ettől csökken a keresztezések száma.
   - A csere csak a két egység saját éleinek egymáshoz viszonyított keresztezéseit változtatja meg,
     ezért a nyereség csak az ő éleikből számolható.
   - Csak javító csere történik, így az eljárás véges.
   - Gyorsítások (7. sprint, CPU-profil alapján: a royal92.ged-en ez volt a futásidő kétharmada).
     Az eredmény bájtra azonos, ezt a három valós fájl teljes kimenetének összevetése ellenőrizte.
     - Egy sor egységeinek élvégei a szomszédos sorokban vannak, így a soron belüli cserék nem
       változtatják őket: soronként egyszer számolódnak, és az egységekkel együtt cserélődnek.
     - Az egységek állandó kapcsolatai (szülőcsaládok, gyermekek) elrendezésenként egyszer
       számolódnak.
     - Csere után csak a két egység tagjainak pozíciója frissül.
     - A következő körben csak azokat a sorokat kell újra vizsgálni, amelyek vagy amelyek szomszédja
       változott.
5. **Keresztezések számlálása:** két szomszédos generáció között egy él a család „horgonya” (a
   szülők átlagos pozíciója) és egy gyermek. Két él akkor keresztezi egymást, ha a végeik sorrendje
   ellentétes, ami inverziószámlálás: összefésülő rendezéssel O(E log E).
6. **A legkevesebb keresztezést adó sorrend marad meg** (legfeljebb 8 iteráció; nulla
   keresztezésnél azonnal megáll).

### 4. Vízszintes koordináták (`koordinatak.ts`)

A sorrend rögzített; minden sort ugyanaz az optimalizálási feladat helyez el:

> minimalizálni Σ sᵢ·(xᵢ − cᵢ)² összeget úgy, hogy x₍ᵢ₊₁₎ − xᵢ ≥ dᵢ,

ahol cᵢ az egység kívánt helye, sᵢ a súlya (a kapcsolatainak száma), dᵢ pedig a minimális távolság.
A dᵢ testvérek között kisebb, nem rokon egységek között nagyobb.

Az yᵢ = xᵢ − (d₀ + … + dᵢ₋₁) helyettesítéssel ez **súlyozott izotonikus regresszió** (y nem
csökkenő). Ezt a *Pool Adjacent Violators* algoritmus pontosan és O(n) időben megoldja: a sorrendet
sértő szomszédos blokkokat összevonja, és a blokk értéke a súlyozott átlag lesz. Ebből következik,
hogy az azonos célú testvérek a cél körül szimmetrikusan nyílnak szét.

A kívánt helyek váltakozó söprésekből jönnek (12 kör, a végén még egy lefelé):

- **lefelé:** minden személy a szülőcsaládja horgonya alá,
- **felfelé:** minden család horgonya a gyermekei által elfoglalt sáv közepe fölé.

### 5. Vonalak (`vonalak.ts`)

- **Házastársi vonal:** vízszintes vonal a két kártya között, félmagasságban; középen van a család
  horgonya. Ha a házastársak között más is áll (3+ házasság), U alakú összekötő fut a kártyák alatt.
  Egyszülős családnál a horgony a szülő kártyájának alja.
- **Leszármazási „fésű”:** a horgonytól függőlegesen le a gyűjtővonalig, a gyűjtővonal vízszintesen
  a gyermekek fölött, onnan függőlegesen le minden gyermekhez.
- **Sávkiosztás:** az egymást átfedő gyűjtővonalak külön magasságba (sávba) kerülnek.
  - A sávok kiosztása mohó intervallumgráf-színezés; kezdőpont szerint rendezve a lehető legkevesebb
    sávot adja.
  - A sávok egymás alatti sorrendjét teljes kereséssel választjuk ki, legfeljebb 5 sávig
    (5! = 120 eset): azt, amelyiknél a legkevesebb függőleges vonal metsz gyűjtővonalat.

### 6. A családi vonalak színezése (`szinezes.ts`)

A konzulens javaslatára minden család vonalai saját színt kapnak, így a kereszteződő vagy egymás
mellett futó vonalak szemmel is követhetők.

- **Paletta:** 7 kategorikus szín. Mindegyik legalább 3:1 kontrasztú a háttéren (#f4f1ea;
  mért értékek 3,85–5,12), hogy a 2–3 képpontos vonalak is jól látsszanak. A kiinduló paletta négy
  túl világos színét (narancs, türkiz, sárga, rózsaszín) ugyanazon színárnyalat sötétebb fokára
  cseréltük. A pirosat elhagytuk, mert a narancstól normál látással is alig különbözik (ΔE 5,5).
- **Mérés:** a színek páronkénti távolságát (OKLab ΔE×100) normál látással és szimulált
  színtévesztéssel (protan, deutan) is kiszámoltuk; a kettő közül a kisebbet használjuk.
- **Miért nem elég a sorrend:** a mérés szerint 7 színből nem lehet mindegyik pár
  megkülönböztethető (színtévesztéssel már 4 színnél sem). Ezért nem rögzített sorrendben
  osztjuk ki a színeket, hanem úgy, hogy az egymás mellett álló családok a lehető legtávolabbi
  színeket kapják.
- **Ütközés:** két család ütközik, ha a vonalaik befoglaló téglalapjai átfedik egymást (ilyenkor a
  vonalaik keresztezhetik egymást vagy egymás mellett futnak), vagy ha közös személyük van (pl.
  egy személy két házassága, illetve a szülőcsaládja és a saját családja).
- **Kiosztás DSATUR-sorrendben:** mindig az a család kap színt, amelynek a szomszédai a legtöbbféle
  színt használják. A választott szín az, amelyiknek a szomszédok színeitől mért legkisebb
  távolsága a legnagyobb (max–min távolság).
- **Második jelzés:** a szín nem egyedüli jelzés. Egy család vonalai fölé (vagy egy személyre)
  mutatva a család vonalai megvastagodnak, a többi elem elhalványul; ugyanez történik az ősök vagy
  leszármazottak kiemelésénél. A vonalak felirata megnevezi a házaspárt, és a színezés ki is
  kapcsolható.
- **Mérés:** a Kovács családban (16 család) 4 színnel minden ütköző családpár különböző színű
  (`szinezes.spec.ts`).

## Speciális esetek

| Eset | Kezelés |
|---|---|
| Többszörös házasság | Láncként vagy csillagként egy egység; a gyermekek a saját házasságuk horgonya alá kerülnek. |
| Ősvesztés (pl. unokatestvérek házassága) | A közös ősök egyszer szerepelnek. A házaspár a két szülőcsalád közé kerül, mindkét házastárs a saját szülei felé. |
| Generációütközés (pl. nagybácsi–unokahúg) | A házastársi egyenlőség és a „gyermek a szülő alatt” feltétel együtt teljesül, legfeljebb hosszabb vonallal. |
| Örökbefogadás (két szülőcsalád) | A gyermek a két horgony közé kerül, mindkét családtól vezet hozzá vonal. |
| Beházasodott fél ismert szülei | A gyökerek leengedése miatt közvetlenül a házastárs fölé kerülnek. |
| Körkörös (hibás) adat: valaki a saját őse | Az ellentmondó szülő–gyermek feltétel kimarad a sorok kiosztásából; a figyelmeztetés megnevezi az érintetteket. |
| Házasság a mostohaszülő házastársával (royal92: Judith, Æthelwulf és Æthelbald) | Ugyanígy: a feltételek egyszerre nem teljesíthetők, az ütköző szülő–gyermek feltétel kimarad, a fa többi része helyes. |

## Helyesség

A tesztek (`src/elrendezes/__tests__/`) minden esetben ellenőrzik a „strukturálisan helyes
családfa” feltételeit:

1. minden személy pontosan egyszer szerepel,
2. minden gyermek a szülei alatt van,
3. a házastársak egy sorban vannak,
4. egy soron belül nincs átfedés,
5. minden a rajz méretén belül van, és minden családnak van vonala.

A tesztek egyes esetekben a pontos elhelyezést is ellenőrzik: az egyke gyermek a szülők közepe
alatt van, a testvérek születési sorrendben állnak, a keresztezések száma 0. Az egyik teszt
(`kovacsCsalad.spec.ts`) a valódi backend által előállított gráfon fut.

## Mérések

Node 24, fejlesztői gép. A szintetikus fák álvéletlen, de érvényes családfák (`szintetikusFa`; a
3002 fős a 3-as maggal). Az idő medián (a Kovács családnál 21, a többinél 7 futásból); a 7. sprint
gyorsítása a keresztezések számát nem változtatta.

| Bemenet | Személyek | Keresztezés szomszédos csere nélkül | Keresztezés a végleges algoritmussal | Idő (6. sprint) | Idő (7. sprint) |
|---|---|---|---|---|---|
| Kovács család (`demo-adatok/kovacs-csalad.ged`) | 39 | 7 | 5 | 3 ms | 5 ms |
| Szintetikus fa | 300 | 60 | 31 | 40 ms | 23 ms |
| Szintetikus fa | 1500 | 2305 | 1478 | 196 ms | 147 ms |
| Szintetikus fa | 3002 | 2232 | 1797 | 334 ms | 280 ms |

### Valós GEDCOM fájlok (7. sprint)

Nyilvános mintafájlok a backend importja és `/graf` végpontja után (a fájlok nem részei a repónak).
Az elrendezés ideje medián 7 futásból; a színezés egyszeri futás.

| Fájl | Személyek | Családok | Sorok | Keresztezés (előtte → utána) | Elrendezés (előtte → utána) | Színezés |
|---|---|---|---|---|---|---|
| shakespeare.ged | 31 | 11 | 5 | 0 → 0 | 2 → 3 ms | 1 ms |
| pres.ged (amerikai elnökök) | 2145 | 1042 | 34 | 89 → 89 | 297 → 206 ms | 95 ms |
| royal92.ged (európai uralkodóházak) | 3010 | 1422 | 63 → 83 | 4409 → 2160 | 1907 → 422 ms | 188 ms |

A royal92.ged-en két dolog változott: az ellentmondás előzetes felderítése (a generációk kiosztása
1427 → 114 ms, és a sorok száma a helyes 83 lett: a fájl a legendás Sceaf-tól indul, a leghosszabb
tisztán leszármazási lánca 80 generáció), és a szomszédos csere gyorsítása.

## Korlátok, továbbfejlesztés

- **Ellentmondó generációk:** a figyelmeztetés komponensenként csak az első ellentmondás
  érintettjeit nevezi meg; a kihagyandó szülő–gyermek feltételek kiválasztása (mélységi bejárás
  visszaélei) nem feltétlenül a legkevesebb kihagyott feltételt adja.
- **Nagy fák:** az elrendezés a böngésző fő szálán fut; egy 3000 fős fánál ez kb. fél másodperc
  minden betöltéskor és szerkesztés után. Egy Web Worker ezt a felület akadása nélkül végezhetné.
- **Hosszú élek:** a több generációt átívelő éleket (generációütközésnél) nem bontjuk fel köztes
  „ál-csúcsokra”, így ritkán egy vonal áthaladhat egy közbülső sor kártyáján.
- **A keresztezés-csökkentés heurisztika:** a megtalált sorrend nem feltétlenül optimális.
- **Színtévesztők:** sűrű helyeken (sok egymást átfedő család) előfordulhat, hogy két szomszédos
  család színe színtévesztéssel hasonló; ilyenkor a kiemelés (rámutatás) segít.

## Irodalom

- K. Sugiyama, S. Tagawa, M. Toda: *Methods for Visual Understanding of Hierarchical System
  Structures.* IEEE Transactions on Systems, Man, and Cybernetics 11(2), 109–125, 1981.
- E. R. Gansner, E. Koutsofios, S. C. North, K.-P. Vo: *A Technique for Drawing Directed Graphs.*
  IEEE Transactions on Software Engineering 19(3), 214–230, 1993.
- W. Barth, M. Jünger, P. Mutzel: *Simple and Efficient Bilayer Cross Counting.* Journal of Graph
  Algorithms and Applications 8(2), 179–194, 2004.
- M. Ayer, H. D. Brunk, G. M. Ewing, W. T. Reid, E. Silverman: *An Empirical Distribution Function
  for Sampling with Incomplete Information.* Annals of Mathematical Statistics 26(4), 641–647, 1955.
- R. E. Barlow, D. J. Bartholomew, J. M. Bremner, H. D. Brunk: *Statistical Inference under Order
  Restrictions.* Wiley, 1972.
- R. Bellman: *On a Routing Problem.* Quarterly of Applied Mathematics 16, 87–90, 1958.
