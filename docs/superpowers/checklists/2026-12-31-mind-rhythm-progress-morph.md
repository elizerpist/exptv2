# Mind ritmusnézet és közös fejlécprogress

Forrás: a felhasználó jelenlegi kérése; a közös Mérlegskin minden presetje.
Referencia: a meglévő havi `mind-view-toggle` és a havi Költési ritmus
(`Fluvi-budget-merleg.html?mode=mind&period=month`).

## Tulajdonos és újrahasználat

- A Mind napi váltás visszakerül a meglévő `alternateMind` / `renderMindVariant`
  mechanizmusba. Két nézet marad: óralap és költési ritmus. A heti nézet,
  renderere és kizárólagos stílusai törlődnek; a napi pontszám adatai maradnak.
- A napi és havi ritmus ugyanazt a kis rajzolási adaptert használja a meglévő
  `drawColumns` / `makeBalancePlot` fölött. A stílus egy helyen kapcsolja ki
  az Y-feliratokat és a háttérvonalakat. Más grafikonok alapértékei maradnak.
- A skála jelölőjének HTML-je, CSS-e és íráshelye együtt szűnik meg.
- A morph hibájának forrása: Budgetkor a `headline-indicator` rejtett,
  helyette külön `budget-partition` jelenik meg, és a szegmensek új DOM-elemek.
  A folyamatosan megmaradó egyetlen fejlécsáv és a meglévő demo szegmensrenderer
  kiterjesztése oldja meg. A renderer megtartja a szegmenselemeket, és CSS
  animálja a szélességet, színt, opacitást. Nincs második animációs motor.
- A `Fluvi-budget-demo.js` meglévő másik két hívója ugyanazt a
  `renderLimitTrack` szerződést használja tovább. Pénzügyi számítás nem változik.
- Állapottulajdonos: a meglévő controller; a demo renderer csak DOM-ot rajzol.
  Nincs új tárolás vagy I/O. Inline munka, mert a változások ugyanazt a közös
  megjelenítési adatútvonalat érintik.

| ID | Forrás | Kódterület | Elfogadási feltétel | Ellenőrzés | Állapot |
| --- | --- | --- | --- | --- | --- |
| RIT-01 | Háttércsíkozás nem kell | közös ritmusadapter / plot | Napi és havi ritmuson nincs Y-összegfelirat és vízszintes háttérvonal | DOM és screenshot | DONE |
| RIT-02 | Napi váltás a havi stílusával | közös HTML/controller/CSS | Ugyanaz a gombstílus; két állapot; dropdown és heti pontok nélkül | Kattintás, billentyűzet, screenshot | DONE |
| RIT-03 | 80 felirat eltávolítása | skála HTML/CSS/controller | Nincs pontszámjelölő a színes skála fölött | DOM és screenshot | DONE |
| RIT-04 | Napi oszlopok havi ritmusdesignnal | közös ritmusadapter | Mindkét időtáv ugyanazt a rajzolási stílust használja, saját adataival | Kódolvasás és screenshot | DONE |
| RIT-05 | Budgetre is morpholjon | közös fejléc és demoszegmens-renderer | Mindhárom mód közt ugyanaz a látható sáv és szegmenselemek maradnak; szélesség/szín animálódik, gyors váltás és reduced-motion működik | Böngészős állapot- és animációleolvasás | DONE |
| RIT-06 | Közös komponens hatóköre | összes preset / demo másik hívói | Minden preset megkapja a változást; meglévő demo-oldalak szegmensei és százalékai megmaradnak | Böngészős leolvasás, szintaxis és közvetlen hívóellenőrzés | DONE |

A korábbi kérés szerint tesztfájlt nem írunk és tesztcsomagot nem futtatunk.

## Ellenőrzési eredmény

- A hiba javítás előtt reprodukálva: Mind és Balance alatt az eredeti meter
  látszott; Budget alatt rejtett lett és a másik track 12 új elemmel jelent meg.
- Javítás után mindhárom mód közt ugyanaz a meter és első szegmenselem maradt.
  Budgetre váltva aktív szélesség-, háttérszín- és opacitástranzíciók voltak.
  Gyors váltások végén a Mind-sáv 80%-on állt meg; reduced-motion alatt nulla
  progress-tranzíció futott.
- Mind a nyolc presetben gomb a napi váltó, nincs heti nézet és pontszámjelölő,
  a napi ritmus Y-feliratainak és háttérvonalainak száma nulla. Budgetre
  váltva mindenhol látható maradt a track és futott a szegmensanimáció.
- A Budget szegmensek összszélessége továbbra is 82% (lebegőpontos kerekítéssel).
  A két másik demo-oldalon 10 szegmens, 82% összszélesség és változatlan
  68,5942424% számított költési arány olvasható.
- A napi váltó fókuszált böngészőben Enterrel aktiválható; 320 px szélességen
  a dokumentum 320 px maradt, a feliratok elférnek. A kezdeti háttérlapos
  billentyűküldés után a fókuszt külön ellenőriztem, alkalmazáskód-javítás
  nélkül; egy keydownra egy click érkezett.
- Öt végállapoti screenshotot közvetlenül megtekintettem:
  `docs/evidence/2026-12-31-mind-rhythm-progress-morph/`.
- Mindkét módosított JS szintaxisellenőrzése sikeres, a böngésző nem jelzett
  JavaScript-kivételt. Tesztcsomag és fizikai telefonon végzett kézi teszt nem futott.
