import 'dart:io';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fluvi_header_lines/fluvi_header_lines.dart';

FluviLineScene readScene(String name) =>
    FluviLineScene.fromJson(File('assets/fluvi-$name.json').readAsStringSync());

Future<Uint8List> render(FluviLineScene scene, double phase) async {
  final recorder = ui.PictureRecorder();
  scene.paint(Canvas(recorder), const Size(480, 160), phase);
  final picture = recorder.endRecording();
  final image = await picture.toImage(480, 160);
  final pixels = await image.toByteData(format: ui.ImageByteFormat.rawRgba);
  image.dispose();
  picture.dispose();
  return pixels!.buffer.asUint8List();
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  for (final name in ['arc', 'silk', 'portal', 'wave', 'orb', 'fold']) {
    test('$name paints a transparent, animated, seamless cycle', () async {
      final scene = readScene(name);
      expect(scene.name, name);
      expect(scene.moving, isTrue);
      expect(scene.field['sample']['colors'], hasLength(3));
      final start = await render(scene, 0);
      final next = await render(scene, .25);
      final end = await render(scene, 1);
      if (const bool.fromEnvironment('FLUVI_EXPORT_FRAMES')) {
        await File('build/$name.rgba').writeAsBytes(start);
      }
      int transparent = 0, visible = 0, changed = 0;
      for (int i = 3; i < start.length; i += 4) {
        if (start[i] == 0) transparent++;
        if (start[i] > 16) visible++;
        if ((start[i] - next[i]).abs() > 5) changed++;
        if (start[i] != end[i]) fail('Loop seam at byte $i');
      }
      expect(transparent, greaterThan(10000));
      expect(visible, greaterThan(500));
      expect(changed, greaterThan(400));
    });
  }
  testWidgets('overlay passes taps through and honours motion preferences',
      (tester) async {
    final scene = readScene('arc');
    int taps = 0;
    Widget host({bool reduce = false, bool pause = false}) => MediaQuery(
          data: MediaQueryData(disableAnimations: reduce),
          child: Directionality(
            textDirection: TextDirection.ltr,
            child: Stack(fit: StackFit.expand, children: [
              GestureDetector(
                  behavior: HitTestBehavior.opaque, onTap: () => taps++),
              FluviLineOverlay(scene: scene, paused: pause)
            ]),
          ),
        );
    await tester.pumpWidget(host());
    await tester.pump(const Duration(seconds: 1));
    expect(tester.hasRunningAnimations, isTrue);
    await tester.tapAt(const Offset(20, 20));
    expect(taps, 1);
    await tester.pumpWidget(host(pause: true));
    expect(tester.hasRunningAnimations, isFalse);
    await tester.pumpWidget(host(reduce: true));
    expect(tester.hasRunningAnimations, isFalse);
    await tester.pumpWidget(host());
    expect(tester.hasRunningAnimations, isTrue);
    await tester.pumpWidget(const SizedBox.shrink());
    expect(tester.hasRunningAnimations, isFalse);
  });
}
