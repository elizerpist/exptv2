# Eredeti Mérleg — összesítő és irányválasztó

Jóváhagyott vizuális forrás: a felhasználó legutóbbi képernyőképe,
`/storage/emulated/0/Pictures/Screenshots/Screenshot_20261231-205334.png`.
A képet közvetlenül megnyitottam; a kérés csak a summary pill és direction
megjelenésére vonatkozik. A referencia újbóli implementálás előtt újraolvasandó.

## Tulajdonos és újrahasználat

- Kanonikus kód: `html-prototypes/fluvi-colour-and-design/HTML/Fluvi-budget-merleg.{html,css,js}`.
- A HTML meglévő `month-total`, `summary-date`, `summary-period` és
  `data-ledger` elemei maradnak az interakciók egyetlen felületei.
- A `direction`, az időtáv és a tételek állapotának tulajdonosa a meglévő
  Mérleg-controller; az új magyarázó feliratot a meglévő `renderLedger()` állítja.
- Az összegek formázása és számítása, az időtávváltás és a napi Mind-léptető
  változatlan mechanizmust használ. Nincs új állapot, perzisztencia vagy I/O.
- A vizuális döntések a meglévő CSS tématokenekből, illetve ugyanennek a
  témának a központi összesítőfelület- és kiválasztásszín-tokenjéből származnak.
- Az új megjelenés csak az eredeti, `data-layout` nélküli Mérlegre érvényes.
  A többi layout és a hibridek meglévő megjelenése marad.
- Egy meglévő összesítő és irányválasztó módosul. Nincs új prototípus,
  másolat vagy második interakciós motor; a végrehajtás inline történik.

| ID | Forrás/követelmény | Kódterület | Elfogadási feltétel | Ellenőrzés | Állapot |
| --- | --- | --- | --- | --- | --- |
| MERLEG-01 | Referenciakép: direction | HTML/CSS, meglévő ledger-tabs | Az összesítő fölött közös lekerekített keret, átlós nyilak, fekete feliratok és mentazöld aktív fél látható | Böngészős DOM/stílusellenőrzés, végállapoti screenshot | DONE |
| MERLEG-02 | Referenciakép: summary pill | HTML/CSS, summary-pill | Magasabb, lekerekített melegszürke sáv; balra összeg és alatta irányfüggő összesítőfelirat; mellette elválasztott dátum, naptár és keret nélküli időtáv | Valós böngészős ellenőrzés és screenshot | DONE |
| MERLEG-03 | Meglévő működés | renderLedger és meglévő intentkezelők | Bevétel/kiadás, mód- és időtávváltás, napi Mind-léptetők továbbra is működnek; egy állapottulajdonos és formázó marad | Böngészős interakcióteszt, strukturális suite, JS-szintaxis | DONE |
| MERLEG-04 | Eredeti Mérlegre szűkített kérés | CSS layout-scope, megosztott HTML | Más layoutokon a magyarázó sor és nyilak rejtve maradnak, az összesítő mérete és a vezérlők sorrendje megmarad | Reprezentatív study/hybrid layout regresszióteszt | DONE |
| MERLEG-05 | Mobil használat és vizuális elfogadás | 320/412/470 px széles nézetek | Nincs vízszintes kilógás, minden dátum- és időtávvezérlő elérhető; az expense/income végállapot a referenciával összevetve | Böngészős méretvizsgálat, screenshotok közvetlen megtekintése | DONE |

Vizuális bizonyíték helye: `docs/evidence/2026-12-31-merleg-controls/`.
Ez helyi HTML-módosítás; nem jár Flutter/APK builddel vagy automatikus pushsal.

## Ellenőrzési eredmény

- `python scripts/test-design-prototypes.py`: 5 sikeres strukturális teszt.
- A controller `node --check` ellenőrzése sikeres.
- `node scripts/test-merleg-controls.cjs`: valódi Chromium böngészővel ellenőrizve
  a referenciaelrendezés, 36 szélesség/mód/időtáv-kombináció mindkét irányban
  (72 állapot), a napi Mind-léptető és három meglévő layout regressziója.
- A vizsgálat a pill teljes szélességén túl az összeg/felirat és a dátum tényleges
  szöveghatárainak átfedését is ellenőrzi. Az eredetileg észlelt keskeny napi
  ütközést a dátumblokk térközeinek csökkentése javítja, a gombok célmérete megmarad.
- Három végállapoti képernyőkép készült, a véges átmenetek befejezése után;
  mindhármat közvetlenül megtekintettem: `original-balance-expense.png`,
  `original-balance-income.png`, `original-mind-day-narrow.png`.
- A megváltozott CSS és JS verziózott hivatkozást kapott a böngészőcache miatt.
- A meglévő hosszú CSS kizárólag ezt a prototípus-renderelőt írja le; a hosszú
  JS a meglévő demo-controller és renderer. A mostani változás egy feliratírásra
  és a meglévő DOM-sorrend egyetlen közös íráshelyére korlátozódik; nem vezet be
  új munkafolyamatot vagy kevert I/O-felelősséget, ezért nem igényel fájlfelbontást.

A Chromium-ellenőrzés automatizált; fizikai telefonon végzett kézi teszt nem futott.
