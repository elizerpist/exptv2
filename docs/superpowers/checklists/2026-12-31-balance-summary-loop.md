# Balance-csíkok részletező köre

Újabb felhasználói kérés felülírja a BAL-02 vizuális feltételét: a Balance
grafikonjaiból és iránycsíkjaiból minden indikátorpont eltávolítandó. A közös
HTML/CSS és a lapozók pontfrissítése az érintett tulajdonos; a lapozóállapot
és kezelők maradnak. Ellenőrzés: hivatkozáskeresés és JS-szintaxis, teszt nélkül.

Forrás: a felhasználó jelenlegi kérése, referencia a Fluvi × Mérleg
(`Fluvi-budget-merleg.html?layout=hybrid&mode=balance&period=month`).
Kanonikus tulajdonos: a közös `mountBalanceSummary()` és a hozzá tartozó CSS.

A böngészős vizsgálat szerint az eredeti és a hibrid havi csíkjain is
működik a valódi koordinátás kattintás. A `mountBalanceSummary()` már minden
layoutban közös, és négy lapot léptet körbe. A kezdőnézet azonban elrejti a
lapozópontokat és a váltásjelzést, ezért a működés nem látható előre.
A meglévő pontokat tesszük láthatóvá a csíkok alatt; nem kerül be második
lapozó vagy új állapottulajdonos. Az összesítő gombja a lapokhoz explicit
aria-controls kapcsolatot és a következő lapot jelző tooltipet kap.
Izolált megjelenítési javítás, inline végrehajtás.

| ID | Forrás | Kódterület | Elfogadási feltétel | Ellenőrzés | Állapot |
| --- | --- | --- | --- | --- | --- |
| BAL-01 | Két iránycsíkra tappelés | közös summary-switch | Bevétel és kiadás területéről is léptethető a négy lap és visszatér az összesítéshez | Valódi böngészős érintés, havi/éves kör | DONE |
| BAL-02 | Hibrid referencia és látható működés | közös CSS | Kezdőnézetben látszik az aktív lapot jelző pontsor, összegek és nettó-jelölés átfedése nélkül | DOM-geometria és screenshot | DONE |
| BAL-03 | Meglévő motor újrahasználata | mountBalanceSummary | Egy közös kör: összesítés, változás, átlagok, szélső napok; a billentyűzet is működik | Kódolvasás és böngészős lapozás | DONE |

Az előző utasítás szerint tesztfájlt nem írunk és tesztcsomagot nem futtatunk.

## Ellenőrzési eredmény

- Eredeti havi, eredeti éves és hibrid havi nézetben valódi touchStart /
  touchEnd eseményekkel, a bevétel és kiadás pozícióját felváltva érintve:
  összesítés → változás → átlagok → szélső napok → összesítés.
- Bal nyíllal az első lapról a negyedikre, jobb nyíllal vissza az elsőre
  lépett a meglévő közös motor.
- A pontsor 32 × 5 px, a két csík alatt középre kerül, nem takarja az
  összegeket vagy a nettó-jelölést. 320 px-nél nincs vízszintes kilógás.
- A referencia és az eredeti információs lapok képeit, majd három végállapoti
  screenshotot közvetlenül megtekintettem. Helyük:
  `docs/evidence/2026-12-31-balance-summary-loop/`.
- A JS szintaxisellenőrzése sikeres, a böngésző nem jelzett kivételt.
  Tesztcsomag és fizikai telefonon végzett kézi teszt nem futott.
