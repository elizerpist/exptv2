# Mérleg nyitott fejléc a jóváhagyott kép alapján

Forrás: jelenlegi felhasználói kérés és a közvetlenül megtekintett
`/storage/emulated/0/Pictures/Screenshots/Screenshot_20270101-001457.png`.
A referencia az eredeti Mérleg havi Mind, Balance és Budget módját mutatja:
nyitva a tranzakciók címét és darabszámát még látni, a listasorokat már nem.
A fejlécben a naptár, grafikon és kategória/megoszlás tartalom tölti ki a helyet.

Tulajdonos: a közös Mérleg HTML/CSS és a meglévő `renderLedger` controller.
A magas preset meglévő méretfigyelőjét és CSS-méretezését terjesztjük ki az
eredetire, egyetlen mérési mechanizmussal. A darabszám a már kiszámolt,
szűrt tranzakciókból származik; nem kap külön állapotot vagy írási utat.
A képen szereplő 96 tétel helyett a prototípus tényleges mintaadatait számoljuk.
A rugalmas fejléc a meglévő hibrid Budget-elrendezés közös szabályát használja.
Nincs új prototípus, adatforrás vagy gesztuskezelő. A hosszú renderer/controller
fájlok meglévő nézetfelelőssége marad meg; új alrendszer nem kerül beléjük.

| ID | Forrás | Kódterület | Elfogadási feltétel | Ellenőrzés | Állapot |
| --- | --- | --- | --- | --- | --- |
| HDR-01 | Screenshot, magasabb expanded header | Mérleg CSS, meglévő méretfigyelő | Az eredeti három módban nyitva a cím és darabszám a navigáció fölött látszik, a tétellista 0 px magas | Három végállapoti screenshot és geometria | DONE |
| HDR-02 | Screenshot, title alatti darabszám | közös HTML, renderLedger | A Legutóbbi tételek alatt az aktuális irány/időtáv/keresés tényleges tételszáma szerepel | Böngészős irány- és keresőváltás | DONE |
| HDR-03 | Tartalom széthúzása | közös rugalmas fejléc CSS | A Mind naptár, Balance grafikon és Budget kategória/megoszlás blokk a magasabb területet kihasználja, nagy üres alsó sáv nélkül | Screenshot és diagramhatárok | DONE |
| HDR-04 | Meglévő működés | disclosure, lista, beágyazott előnézet | Csukva a lista újra megjelenik; csak a lista görgethető; kis iframe-ben is ugyanaz a méretezés | Keskeny viewport és valódi beágyazott nézet | DONE |

A korábbi kifejezett utasítás szerint tesztet nem írunk és nem futtatunk.
A módosítás egymásra épülő, közös elrendezési feladat, inline készül.

Ellenőrizve Chromiumban 412×892 méreten mindhárom havi módban: a nyitott
fejléc 617,50 px (korábban 529 px), a címsor és darabszám alja 819,80 px,
a navigáció teteje 819,81 px, a lista magassága 0 px. Mind: 7 tétel,
Balance/Budget: 8 tétel; ezek a renderer tényleges sorai. Bevételnél 2,
„Lakbér” keresésnél 1, találat nélküli keresésnél 0 tétel jelenik meg.
Az időtávváltás is a meglévő rendererből frissíti a darabszámot.

A havi naptár 288,75 px-t, a Balance grafikon 244,20 px-t használ; a Budget
kördiagram 186,50 px átmérőjű. 360×780 és 360×740 méreten a naptárcellák,
kördiagram és az összes legendasor a fejlécen belül marad. A Budget ábra
a rendelkezésére álló tartalomterülethez méreteződik, nem a viewporthoz.

Csukva megmarad a 228 px-es fejléc; a lista önállóan görgethető.
Az összehasonlító tényleges kis iframe-jében nyitva 0 px a lista, csukva
390 px; a lista 98 px-t mozdult a szülőoldal elmozdulása nélkül. Nyitott
fejlécen görgetve a szülő szintén helyben maradt. JS-szintaxis és
diff-ellenőrzés sikeres, böngészős futási kivétel nem jelentkezett.

Megtekintett végállapotok a `docs/evidence/2027-01-01-expanded-reference/`
mappában: `mind-expanded.png`, `balance-expanded.png`, `budget-expanded.png`,
`budget-narrow-740.png`, `budget-collapsed.png`, `embedded-expanded.png`.
