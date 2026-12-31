# Eredeti Mérleg: térközök és Budget-avatarok

Forrás: a felhasználó jelenlegi kérése. Avatarreferencia:
`html-prototypes/fluvi-colour-and-design/HTML/Fluvi-budget-merleg.html?layout=hybrid-panels`.
Kanonikus tulajdonos: a meglévő Mérleg CSS, a kategóriaválasztást és középre
rendezést birtokló `choose()` / `centerCategory()` a Mérleg-controllerben.
A közös skálázási szabályt és rendező animációt terjesztjük ki az eredetire;
nem másoljuk át a mechanizmust. A változó térközök ugyanazon CSS-szabály
paraméterei. Az új értékek kizárólag az `original` presetre érvényesek.
Nincs új állapot, tárolás vagy I/O, a magas fejlécű preset külön marad.
Inline munka: ugyanazt a renderelőt és vizuális szabályt érintő kis módosítás.

| ID | Forrás | Kódterület | Elfogadási feltétel | Ellenőrzés | Állapot |
| --- | --- | --- | --- | --- | --- |
| ORIG-01 | Jelenlegi kérés: tételpadding | merleg CSS | Az eredeti tételsorok között a korábbinál több függőleges hely van | Stílus és geometria leolvasása, screenshot | DONE |
| ORIG-02 | Jelenlegi kérés és hybrid-panels referencia | merleg CSS, choose/centerCategory | A kijelölt avatar középre kerül; kifelé csökkenő méretek; a középső a korábbinál nagyobb, mobilon is elfér | Referencia és végállapot screenshot, kattintás/nyilak és keskeny viewport megtekintése | DONE |
| ORIG-03 | Jelenlegi kérés: fogantyú alatti padding | merleg CSS | A fogantyú alatt 10 px többlethely, az iránygombok előtt | Böngészős geometria és screenshot | DONE |

A meglévő hosszú CSS és demo-controller felelőssége változatlan. Csak a
közös vizuális szabályok és a meglévő rendező használati feltétele módosul.
Az előző utasításnak megfelelően tesztfájlt nem írunk és tesztcsomagot nem
futtatunk; közvetlen böngészős megtekintést végzünk.

## Eredmény

- 412 px szélességen a látható avatarméretek 43,92 / 56,16 / 72 / 56,16 /
  43,92 px; a korábbi kijelölt avatar 49,30 px volt. 320 px-nél a középső
  56 px, a többi ugyanazon arányokkal kisebb. A hosszú nevek az eredetiben
  ellipszissel rövidülnek; nem érnek egymásba és nincs vízszintes kilógás.
- Kategóriára kattintva és a következő nyíllal is a kijelölt kategória került
  középre, a meglévő rendező animációval.
- A sorok függőleges paddingja 5-ről 10 px-re, a sorok közti rés 5-ről
  8 px-re nőtt. A tranzakcióikonok közti hely 16 helyett 29 px.
- A fogantyú 31 px magas, 10 px alsó paddinggal; a vonal helyzete változatlan.
- A Budget tartalom belefér az 529 px magas eredeti fejlécbe; csukva
  továbbra is 228 px. A magas fejlécű preset korábbi méretei és térközei maradnak.
- A referenciát, az eredeti korábbi állapotot és a három végállapoti képet
  közvetlenül megtekintettem. Helyük:
  `docs/evidence/2026-12-31-original-merleg-spacing-avatars/`.
- A böngésző nem jelzett JavaScript-kivételt. Tesztcsomag és fizikai telefonon
  végzett kézi teszt nem futott.
