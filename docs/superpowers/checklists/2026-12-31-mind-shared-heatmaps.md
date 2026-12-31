# Közös Mind heatmap és napi óralap

Forrás: a felhasználó jelenlegi kérése; minden Mérlegskin-presetre vonatkozik.
Kanonikus kód: `html-prototypes/fluvi-colour-and-design/HTML/Fluvi-budget-merleg.{html,css,js}`.

## Tulajdonos és adatút

- A meglévő `scores`, `mayHourlyCosts`, `mindDay`, `selectMindDay()` és
  `dayColor()` marad az adatok, napválasztás és heatmap-színezés tulajdonosa.
- A napi választó egy natív menü: óralap (alapnézet), oszlopok, heti pontok.
  A controller a menü értékéből választ renderert; nincs második napi
  alternatívaállapot vagy külön presetenkénti implementáció.
- Az óralap külön, állapotmentes SVG-renderer a kanonikus mappában.
  Előállított óracímkéket és színeket kap; nem számol pénzügyi adatot,
  nem tárol és nem végez I/O-t. A 24 cikkely ugyanazokat az óránkénti
  költéseket mutatja, mint a meglévő diagram.
- A színintenzitás relatív megjelenítési érték: a nagyobb óránkénti
  költés melegebb, a kisebb zöldebb; a költés nélküli órák semlegesek.
  Nem állítunk elő tényleges óránkénti Mind-pontszámot.
- A havi cellákban a dátum megmarad, a látható pontérték eltűnik;
  az akadálymentes címke továbbra is tartalmazza a pontértéket.
- Inline végrehajtás: egy közös controller és annak szorosan kapcsolódó
  rendererei változnak. A hosszú meglévő fájlba nem kerül új SVG-motor.

| ID | Forrás | Kódterület | Elfogadási feltétel | Ellenőrzés | Állapot |
| --- | --- | --- | --- | --- | --- |
| MIND-01 | Jelenlegi kérés: havi cellák | közös calendar renderer/CSS | Minden presetben csak napjelölés és szín látszik; pontérték nem | DOM, reprezentatív screenshot | DONE |
| MIND-02 | Jelenlegi kérés: új menü | közös HTML/controller | Napi Mindben három választható ábra, alapból óralap | Böngészős menüváltás | DONE |
| MIND-03 | Jelenlegi kérés: kör és cikkelyek | közös óralap-renderer | 24 óracikkely, órabeosztás, közös heatmap-színek; nincs presetenkénti másolat | DOM és screenshot | DONE |
| MIND-04 | Meglévő napi adatút | selectMindDay/renderView | Napléptetéskor az óraszínek és címkék az aktuális naphoz tartoznak; a többi nézet elérhető marad | Böngészős interakció, közvetlen kódolvasás | DONE |
| MIND-05 | Teljes Mérlegskin és mobil | minden regisztrált preset | A közös változás minden presetben megjelenik; keskeny képernyőn és összecsukáskor sem lóg ki | Böngészős geometria, screenshot | DONE |
| MIND-06 | Új kérés: havi Költési ritmus Y tengely | drawMindMonth / közös plot renderer | A havi ritmusgrafikon Y-összegfeliratai eltűnnek, a bal margó csökken; a többi diagram alapbeállítása marad | Kódolvasás és JS-szintaxisellenőrzés | DONE |

A MIND-06 izolált megjelenítési kapcsoló a meglévő közös grafikonépítőben;
csak a havi Mind renderer kapcsolja ki. Nincs új állapot vagy másolt grafikon.
A közös rajzolóban az alapértelmezés továbbra is feliratos; a havi Mind
`yAxisLabels:false` beállítást kap, és a bal margó 60-ról 8 SVG-egységre
csökken. Az X napjelölései és a csúcsérték maradnak. A célzott
`node --check` sikeres; ehhez a kis módosításhoz új böngészőkép nem készült.

A korábbi kérés szerint tesztfájlt nem írunk és tesztcsomagot nem futtatunk.

## Ellenőrzési eredmény

- Mind a nyolc regisztrált presetben 31 dátumjelölés és nulla látható
  pontértékelem van a havi cellákban. A pontérték az aria-címkében megmaradt.
- Mind a nyolc presetben az óralap az alapértelmezett napi nézet, 24 cikkellyel
  és pozitív ábramagassággal; egyik sem növeli a dokumentum szélességét.
- Az új menü minden állapotában a számított CSS-megjelenítés szerint pontosan
  a választott ábra látszik. Mindhárom végállapot screenshotját megtekintettem.
  SVG esetén a meglévő `hidden` attribútumkezelést használjuk.
- Május 15-ről 16-ra lépve a 12 órás sáv címkéje 2450-ről 2753 Ft-ra frissült,
  és a dátum is változott. A havi heatmap/oszlopdiagram váltás továbbra is működik.
- 320 px szélességen a dokumentum 320 px maradt, az óralap és a menü elfért.
  Összecsukva a fejléc 228 px és az ábrapanel inert.
- Nincs jelzett JavaScript-kivétel. Képi bizonyíték:
  `docs/evidence/2026-12-31-mind-shared-heatmaps/` (havi eredeti, napi eredeti,
  hibrid külön panelek, keskeny napi nézet és a három menüállapot).
- Tesztcsomag és fizikai telefonon végzett kézi teszt nem futott.
