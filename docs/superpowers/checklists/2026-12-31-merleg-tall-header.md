# Mérleg sorrend, tételtérköz és magas fejlécű preset

Forrás: a felhasználó jelenlegi kérése; a térköz referenciája a kanonikus
`html-prototypes/fluvi-colour-and-design/HTML/Fluvi-budget-merleg.html?layout=hybrid`.
Chromiumban a referencia ikonjai között 16 px, az eredetiben 8 px látható.

A meglévő összehasonlító oldal birtokolja az oszlopsorrendet, a
`Fluvi-layout-designs.js` a preseteket, a Mérleg CSS a közös tételritmust.
Az új preset ugyanazt a HTML-t, controllert és disclosure-motort használja.
Csak a nyitott fejléc magassága származik a viewportból és a meglévő
naplókártya címsoráig mért helyigényből; ezt a renderer méri, nincs új
domainállapot, tárolás vagy I/O. A csukott magasság az eredeti marad.
Nem keletkezik másolt HTML vagy új prototípusmappa. A katalógus a meglévő
prototípus új presetjére is közvetlenül hivatkozik.

Inline végrehajtás: az egymásra épülő változások ugyanazt a renderelőt érintik.
A hosszú meglévő controllerből csak a presetfeloldás és helyi méretfigyelés,
a CSS-ből csak az érintett vizuális szabályok változnak.

| ID | Forrás | Kódterület | Elfogadási feltétel | Ellenőrzés | Állapot |
| --- | --- | --- | --- | --- | --- |
| TALL-01 | Jelenlegi kérés: sorrend | osszehasonlitas HTML/JS | A Mérleg oszlopa közvetlenül a Régi Fluvi után áll | DOM és screenshot | DONE |
| TALL-02 | Jelenlegi kérés: Fluvi × Mérleg tételtérköz | merleg CSS | Az eredeti és új preset ikonjainak függőleges távolsága a referenciával azonos, közös szabályból | Böngészős méretleolvasás és screenshot | DONE |
| TALL-03 | Jelenlegi kérés: új preset | layout-designs, merleg JS/CSS, katalógus | Külön választható magas fejléc; nyitva a cím még látható, tételek az alsó navigáció alá kerülnek; csukva a lista látható | Nyitott/csukott screenshot, két viewport és három mód méretleolvasása | DONE |

A korábbi kérés szerint tesztet nem írunk és nem futtatunk.
Az ellenőrzés közvetlen kódolvasás és böngészős vizuális megtekintés.

## Eredmény

- A DOM-sorrend: Régi Fluvi, Mérleg, Új Fluvi, Hibrid külön panelek.
- Mindhárom Mérleg-változatban 16 px az ikonok közti rés; a két érintett
  renderer ugyanabból a CSS-szabályból kapja az 5 px sortérközt és 44 px sort.
- 412 × 892-nél a nyitott fejléc 645,61 px, a cím alja 819,80 px,
  az alsó navigáció teteje 819,81 px. Csukva a fejléc újra 228 px,
  és a tétellista a 402,19 px-es pozíción kezdődik.
- 360 × 780-nál a nyitott fejléc 533,61 px, a cím alja 707,80 px,
  a navigáció teteje 707,81 px. Mindkét viewporton mindhárom mód ugyanígy
  igazodik; a dokumentum szélessége nem haladja meg a viewportot.
- A böngésző nem jelzett JavaScript-kivételt. Öt képernyőkép készült, ezeket
  közvetlenül megtekintettem: `docs/evidence/2026-12-31-merleg-tall-header/`.
- Tesztfájlt nem írtam és tesztcsomagot nem futtattam. Fizikai telefonon
  végzett kézi ellenőrzés nem történt.
