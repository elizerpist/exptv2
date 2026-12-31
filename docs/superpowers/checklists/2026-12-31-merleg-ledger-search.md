# Kereső a tételek címe mellett

Forrás: a felhasználó jelenlegi kérése. Tulajdonos: a közös Mérleg HTML,
`ledger-heading` CSS és a meglévő `open-search` controllerkezelő.
A hibridben meglévő fejlécsort használjuk minden presetben; a gomb egyetlen
példánya a HTML-ben kerül a cím mellé. Nincs új keresőállapot vagy kezelő.
A magas fejlécű preset a teljes címsor helyigényét méri.

| ID | Forrás | Kódterület | Elfogadási feltétel | Ellenőrzés | Állapot |
| --- | --- | --- | --- | --- | --- |
| SEARCH-01 | Jelenlegi kérés | közös HTML/CSS | Egy keresőgomb a Legutóbbi tételek mellett, a logósorból kikerül | Kódolvasás | DONE |
| SEARCH-02 | Meglévő működés | controller | Ugyanaz a gomb és keresőmező, közös címsor, a külön paneles és magas preset is ezt használja | Hivatkozások és JS-szintaxis | DONE |

Tesztet a korábbi utasítás szerint nem írunk és nem futtatunk.
A gomb egyetlen HTML-példánya és a meglévő kezelő kapcsolata ellenőrizve;
a JS szintaxisellenőrzése sikeres. Új böngészős ellenőrzés nem történt.
