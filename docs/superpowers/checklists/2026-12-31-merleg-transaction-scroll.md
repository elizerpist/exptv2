# Csak a tranzakciólista görgessen

Forrás: a felhasználó jelenlegi kérése. Jelenleg a `.merleg` minimum-magassága
és a normál dokumentumfolyamban növekvő lista miatt az egész oldal görgethető.

A meglévő közös Mérleg CSS a layout tulajdonosa minden presetben; a böngésző
natív görgetését a meglévő `.transactions` elem kapja. A külön paneles preset
meglévő `.ledger-log-card` eleme ugyanennek a listának a méretező szülője.
A `renderLedger` marad az adatok egyetlen renderelője, a disclosure-kezelő
marad a fejléc nyitásának tulajdonosa. Nincs új állapot, gesztuskezelő vagy
komponens. A két nagy prototípusfájl meglévő megjelenítő/controller
felelőssége nem bővül új alrendszerrel.

| ID | Forrás | Kódterület | Elfogadási feltétel | Ellenőrzés | Állapot |
| --- | --- | --- | --- | --- | --- |
| SCROLL-01 | Jelenlegi kérés | közös CSS | A képernyő a viewporthoz kötött; a fejléc, összesítő, cím/kereső és alsó navigáció nem görög a listával | Böngészős görgetés és elemhatárok | DONE |
| SCROLL-02 | Jelenlegi kérés | CSS, renderLedger | Kizárólag a tranzakciólista görgethető, minden szűrésnek megfelelő tétel elérhető nyitott és csukott fejlécnél is | Böngészős ellenőrzés, kódolvasás | DONE |
| SCROLL-03 | Meglévő presetek | külön paneles CSS, magas fejléc | Mind a nyolc preset a közös megoldást használja; a magas presetben nyitva továbbra is csak a listacímig fér ki a tartalom | Presetek és kereső/disclosure böngészős ellenőrzése | DONE |
| SCROLL-04 | Felhasználói pontosítás: a kis, beágyazott screen is | közös HTML/body CSS | Az előnézet fejlécén indított görgetés nem mozgatja a szerkesztőt; a tranzakciók az iframe-ben is önállóan görgethetők | Beágyazott összehasonlító és layoutvászon: görgő, érintés, elemhatárok | DONE |

Tesztet a felhasználó utasítása szerint nem írunk és nem futtatunk.

Ellenőrizve Chromiumban 412×892 méreten mind a nyolc preset: nyitott/csukott
fejléc és kereső. A dokumentum magassága 892 px, a dokumentum és a gyökérelem
görgetési pozíciója végig 0; a lista önállóan görgethető. Az eredetiben 8
tétel renderelődik a korábbi 3 helyett, az 54 px sormagasság és a térköz
megmaradt. Érintési eseményekkel a lista 180 px-t, görgővel a lista végéig
388 px-t mozdult a rögzített részek elmozdulása nélkül. A három mód és a
Tételek hivatkozás ellenőrizve. 360×740 méreten a nyitott kereső és a
navigáció is látható, a szűrés működik; a fejléc ilyenkor kisebb helyet kap.
A magas preset nyitott listája továbbra is 0 px magas, összecsukva elérhető.
JS-szintaxisellenőrzés sikeres, böngészős futási kivétel nem jelentkezett.

Megtekintett képernyőképek:
`docs/evidence/2026-12-31-transaction-scroll/original-scrolled.png` és
`docs/evidence/2026-12-31-transaction-scroll/panels-collapsed.png`.

A SCROLL-01–03 első ellenőrzése csak a külön megnyitott nézetet fedte le.
A beágyazott nézetnél reprodukálva: a fejléc feletti 100 px görgőmozdulat
a szülőoldalt 100-ról 200 px-re görgette, az iframe tartalma helyben maradt.
Tulajdonos továbbra is a közös Mérleg CSS; a böngésző meglévő natív
overscroll-szabályával az iframe HTML/body szintjén állítjuk meg az átadást.
Nincs új eseménykezelő vagy állapot. Ugyanez a kanonikus oldal szolgálja ki
az összehasonlítót, a layoutvásznat és a külön megnyitást.

A pontosítás javítása Chromiumban 412×892 méreten ellenőrizve. Az
összehasonlító eredeti és külön paneles kis előnézetében a fejlécen indított
görgő/érintés után a szülőoldal pozíciója változatlanul 200 px maradt.
Érintéssel csak a lista mozdult 153/152 px-t, görgővel a lista végéig
388/248 px-t; a lista végén folytatott görgetés sem mozgatta a szülőt.
A layoutvásznon nyitott fejlécnél a lista 100 px-t mozdult, a vászon és az
iframe gyökere helyben maradt. A külön megnyitásnál továbbra is csak a lista
görgethető. Böngészős futási kivétel nem jelentkezett. Új teszt nincs.

Megtekintett beágyazott bizonyíték:
`docs/evidence/2026-12-31-transaction-scroll/embedded-comparison-scrolled.png`
és `docs/evidence/2026-12-31-transaction-scroll/embedded-layout-scrolled.png`.
