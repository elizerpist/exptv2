# Fluvi design műhely — helyi HTTP-indítás

Forrás: a felhasználó által megadott `origin/design/fluvi-colour-and-design`,
`03254dbddee719ca91ae91bdc44b400bbc158cf2` commit.
Eredeti belépési pont: `design/fluvi-colour-and-design/HTML/Fluvi-budget-merleg.html`.

## Hatókör és rövid architektúrakapu

A meglévő HTML-műhely helyi csomagolása és kiszolgálása. A teljes műhely
egyetlen saját mappába kerül: `html-prototypes/fluvi-colour-and-design/`.
Az aloldalak és a hozzájuk tartozó közös CSS/JS/képek együtt maradnak;
nem készül másolat. A böngészőállapotot továbbra is az eredeti JavaScript
kezeli; új állapot, backend, Flutter-funkció vagy adatfolyam nem készül.
A kiszolgálás tulajdonosa a Python szabványos `http.server` modulja,
egy szerverrel, kizárólag a helyi `127.0.0.1:8080` címen.

A meglévő szerverindító/prototípus-ellenőrző keresése nem talált újrahasználható
eszközt a projektben. Az indító közvetlenül a szabványos szervert futtatja.
Az ellenőrzés a kanonikus helyet, metaadatokat, katalógust és helyi
HTML/CSS-hivatkozásokat védi. A dizájn megjelenése és működése az eredeti.

A lépések egymásra épülnek, ezért a végrehajtás inline történik.

| ID | Forrás/követelmény | Terület | Elfogadási feltétel | Ellenőrzés | Állapot |
| --- | --- | --- | --- | --- | --- |
| HTTP-01 | Megadott GitHub-ág letöltése | Helyi exptv2 checkout | A design ág pontos commitja helyben elérhető | Git HEAD és upstream összevetése | DONE |
| HTTP-02 | Jelenlegi projekt frissítése | Git munkapéldány | A korábbi helyi módosítások Git stashben megmaradnak | Stash lista és ág ellenőrzése | DONE |
| HTTP-03 | Globális prototípus-topológia | html-prototypes/ | Egy kanonikus műhelymappa, egyedi metaadatok, minden oldal elérhető a projektkatalógusból | Fókuszált Python ellenőrzés; globális ID-keresés | DONE |
| HTTP-04 | Böngészőből futtatható műhely | scripts/serve-design.sh, HTML/CSS/JS | A Mérleg és a teljes galéria HTTP-n betölthető; minden helyi függőség elérhető | HTTP-válaszok, hivatkozásvizsgálat, JS szintaxisellenőrzés | DONE |
| HTTP-05 | Szerver elindítása | Helyi folyamat | Egy futó szerver kiszolgálja a teljes html-prototypes/ könyvtárat | Folyamatargumentumok és ismételt HTTP-kérés | DONE |

## Ellenőrzési eredmény

- `python scripts/test-design-prototypes.py`: 3 sikeres strukturális teszt.
- Mind a 93 hivatkozott helyi HTTP-útvonal: 200; a fő HTML/CSS/JS válaszok
  tartalma a helyi fájlokkal egyezik.
- 17 JavaScript-fájl: sikeres `node --check`.
- Az első HTTP-átálláskor a forráság 131 fájljának összevetése: a nem HTML-fájlok bájtra változatlanok;
  a HTML-tartalom csak a metaadatokkal, szükség esetén explicit head tagekkel,
  normalizált sorvégekkel és az eredeti galéria Mérleg-hivatkozásával változott.
- A szerver folyamata: PID 15801; napló és PID-fájl a Termux
  `~/.cache/fluvi-design-http.*` útvonalain.
- Az automatikus Android-böngészőnyitást a rendszer megtagadta. A fenti
  hivatkozások kézzel megnyithatók. Teljes interaktív/gesztusteszt nem futott.

## Indítás

Az exptv2 gyökérkönyvtárából: `sh scripts/serve-design.sh`.

- Mérleg: http://127.0.0.1:8080/fluvi-colour-and-design/HTML/Fluvi-budget-merleg.html
- Teljes katalógus: http://127.0.0.1:8080/exptv2-prototypes-index.html
- Eredeti galéria: http://127.0.0.1:8080/fluvi-colour-and-design/

A szerver helyi előnézetre szolgál; a telefonon futó Termux folyamatnak életben
kell maradnia. Nem készül APK, és a módosítások nem kerülnek automatikusan GitHubra.

## Régi Fluvi külön megnyitása

Forrás: a felhasználó kérése, „külön megnyitás gomb kell a régi design mellé is”.
Tulajdonos: `HTML/Fluvi-budget-osszehasonlitas.html`, azonos nevű CSS és JS.
Új HTML vagy második renderer nem készül: a meglévő összehasonlító oldal
`?view=legacy` nézete mutatja egyedül a régi képernyőt. A meglévő renderelés,
animációs konfiguráció, palettaszinkron és interakciók közösek maradnak.
A külön nézet a 412 × 892 referenciaelőnézetet arányosan a böngészőablakhoz
igazítja. A normál összehasonlítás továbbra is mind a négy képernyőt mutatja.

Ez a meglévő nézet csomagolásának kis változata: nincs új adatfolyam vagy
állapottulajdonos. Ellenőrzés: belépési hivatkozás és egyetlen renderer
strukturális tesztje, meglévő prototípus-határellenőrzés, JS-szintaxis,
HTTP-kérések és a két elrendezési ág közvetlen vizsgálata.

| ID | Forrás/követelmény | Terület | Elfogadási feltétel | Ellenőrzés | Állapot |
| --- | --- | --- | --- | --- | --- |
| LEGACY-01 | Külön gomb a régi design mellé | Összehasonlító HTML, old-title sor | A cím mellett az új designéval azonos feliratú hivatkozás jelenik meg | Fókuszált strukturális teszt | DONE |
| LEGACY-02 | Külön megnyitható régi design | Összehasonlító CSS/JS, view=legacy | Csak a régi előnézet látszik, arányosan illeszkedik, a külön URL megmarad | Elrendezés és history írás közvetlen vizsgálata, HTTP | DONE |
| LEGACY-03 | Meglévő interaktív design megtartása | Meglévő renderer és konfigurációs híd | Egyetlen közös renderer, a normál összehasonlítás négy nézete és az animációs konfiguráció útvonala megmarad | Strukturális teszt, forrásvizsgálat, node --check | DONE |

Eredmény: 4 sikeres strukturális teszt; a módosított JS szintaxisa rendben.
A tényleges inicializálókód Node VM-alapú ellenőrzése 6 esetben igazolta a
külön nézet álló/fekvő/keskeny méretezését és a normál összehasonlítás
illesztett/minimum/1:1 méretét. A normál és a `?view=legacy` HTML, valamint
a módosított CSS/JS a futó szerverről 200 választ ad, tartalmuk a helyi
fájlokkal megegyezik. A history URL-írás csak normál összehasonlító módban
fut. A meglévő animációs konfiguráció üzenetútvonala változatlan.
Böngészős kattintás- és animációteszt nem futott.
