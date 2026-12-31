# Fluvi fejléc · mozgó vonalak

A [fejléclaborban](../HTML/Fluvi-header-labor.html#kombok) hat színmező és vonalforma párosítását lehet kipróbálni. A **Saját háttér megtartása** mellett a kártyák csak a vonalréteget cserélik. A **Vonalforma** menü a már beállított vonalszínt és tempót is megőrzi.

| Minta | Háttéreffekt | Ciklus | Fájl |
|---|---|---:|---|
| Fényív | Szabad áramlás | 14 mp | [JSON](assets/fluvi-arc.json) · [SVG](../SVG/Fejlec/fluvi-arc.svg) |
| Selyem | Fonódó áramlás | 17 mp | [JSON](assets/fluvi-silk.json) · [SVG](../SVG/Fejlec/fluvi-silk.svg) |
| Portál | Gravitációs szövet | 18 mp | [JSON](assets/fluvi-portal.json) · [SVG](../SVG/Fejlec/fluvi-portal.svg) |
| Hullámtér | Kettős árapály | 12 mp | [JSON](assets/fluvi-wave.json) · [SVG](../SVG/Fejlec/fluvi-wave.svg) |
| Gömbhéj | Lélegző térszövet | 16 mp | [JSON](assets/fluvi-orb.json) · [SVG](../SVG/Fejlec/fluvi-orb.svg) |
| Legyező | Rugalmas tér | 20 mp | [JSON](assets/fluvi-fold.json) · [SVG](../SVG/Fejlec/fluvi-fold.svg) |

## Mentés

Az **SVG** egyetlen, átlátszó vektorkép. A **Kombináció · JSON** menti a görbéket, a mozgást, a pillanatnyi fázist és a háttér paramétereit. A fázis kézi állítása leállítja a vonalmozgást. Ha az exportált változatnak mozognia kell, mentés előtt kapcsold vissza a **Vonalmozgás** jelölőt. Az előnézet közös szünete nem írja át ezt a beállítást.

## Flutter-beillesztés

A [Dart-komponens](lib/fluvi_header_lines.dart) önálló, külső csomagot nem igényel. Másold a fájlt az appba és a kívánt JSON-t az app egyik regisztrált assetmappájába. Az alábbi példa az `assets/fluvi-arc.json` útvonalat használja. A jelenetet egyszer töltsd be, majd a fejléc kirajzolásakor használd újra.

```dart
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'fluvi_header_lines.dart';

Future<FluviLineScene> loadLines() async => FluviLineScene.fromJson(
  await rootBundle.loadString('assets/fluvi-arc.json'),
);

Widget composeHeader({
  required FluviLineScene scene,
  required Widget material,
  required Widget content,
  bool paused = false,
}) => Stack(
  fit: StackFit.expand,
  children: [
    material,
    FluviLineOverlay(scene: scene, paused: paused),
    content,
  ],
);
```

A `Stack` a fejléc meglévő, lekerekített határain belül, a színmező méretében legyen. A `material` az app eredeti A/B shadere, a `content` a feliratok, ikonok és a grafikon. Az áttetszőséget a megfelelő rétegen kell alkalmazni. A teljes fejlécre tett újabb `Opacity` a szöveget is halványítaná.

Az új komponens a vonalakat rajzolja. A háttér konfigurációját a `scene.field` adja vissza az app meglévő [vizuális motorjához](https://github.com/elizerpist/exptv2/blob/02abfd5f7061fb03282531c55fda17769523a6eb/lib/features/dashboard/presentation/core_modes/dashboard_header_visual_engine.dart). A motorba való bekötés külön lépés. A laborban a [shader](https://github.com/elizerpist/exptv2/blob/02abfd5f7061fb03282531c55fda17769523a6eb/shaders/dashboard_header_field.frag) WebGL-változata fut.

- A `palette` és a `window` jelöli a skálát, a pozíciót és az ablakszélességet. A `sample.colors` tartalmazza a már kiszámított A, közép és B színt a 0, 0,5 és 1 helyekhez. A `foreground.opacity` százalékban értendő.
- Az `effect`, `shaderId`, `settings`, `orientation`, `inner` és `background` a háttér beállításai. Az `elapsed` másodpercben van, a `phase` a shader saját órája. A mozgó érintés pillanatnyi nyomvonala nem része a mentésnek.
- A `lines` részt az overlay közvetlenül használja. Az A/B-hez kötött vonalszínek az exportkori színablakot követik. Ha az app ezt futás közben cseréli, a `lines.gradients` színeit is frissíteni kell.
- A `lineWarp` a szalagtorzítás kapcsolóját, nyújtását, színkeverését és hatótávját tárolja. A `lines.guide` a szalag középvonalának animált Bézier-pontjait adja meg azoknál a formáknál, amelyeknek saját középvonaluk van. A labor ezt a passzt WebGL-ben futtatja. A Flutter-beillesztéshez a vonalréteget textúrába kell rajzolni, majd a fejléc háttérshaderében mintázni a görbe érintője mentén.

## Időzítés és megjelenítés

Mindkét rajzoló 480 × 160 egységű rajzteret illeszt a fejléc méretére. A gömb arányai 3:1-es fejlécen egyeznek a mintával. Az egyes pontok hat száma az alaphelyzetet és két elmozdulásvektort ad meg. Egy ciklus alatt a helyzetük `p + s × sin(2πf) + c × cos(2πf)`, ahol `f` a 0 és 1 közötti fázis. A szalag két görbe közti kitöltés. A fényperem egymásra festett, részben áttetsző vonalakból áll.

A `FluviLineOverlay` kezeli az órát, a szünetet és a rendszer csökkentett mozgás beállítását. Átengedi az érintéseket. Ha az app már ad saját animációs órát, ugyanaz a rajz a `FluviLinePainter(scene, phase)` komponenssel is fut, ahol a `phase` egy `Animation<double>` a 0–1 tartományon. A vonalréteghez nincs szükség képkockánkénti SVG-feldolgozásra.

## Tesztek

A csomag mappájában a `flutter test` mind a hat minta átlátszóságát, mozgását és ciklushatárát, valamint a widget érintéskezelését, szünetét és csökkentett mozgását ellenőrzi. A `flutter test --dart-define=FLUVI_EXPORT_FRAMES=true` kiírja a 480 × 160 méretű kezdőképeket is a `build` mappába, premultiplikált RGBA formában.
