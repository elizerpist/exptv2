import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  const native = 'android/app/src/main/kotlin/com/fluvi/app';
  const wa = 'android/wa-lockscreen/src/main/kotlin/com/fluvi/wa';

  test('only pre-attachment content bursts can defer gate work', () {
    final service = File('$wa/WaLockscreenService.kt').readAsStringSync();
    final ingress = service.split('override fun onAccessibilityEvent').last;
    expect(ingress, contains('AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED'));
    expect(ingress, contains('!hasOrbAttachment()'));
    expect(ingress, contains('!episode.entranceAdmitted'));
    expect(ingress, contains('wakeRefresh.offer('));
    final withdrawal = service.split('private fun withdraw(').last;
    expect(withdrawal, contains('wakeRefresh.cancel()'));
    final scan = service.split('private fun offerScan(').last;
    expect(scan, contains('wakeRefresh.cancel()'));
    expect(scan, contains('window == null && episode.entranceAdmitted'));
    expect(scan, contains('checkState(WaSource.ADD_RECHECK)'));
  });

  test(
    'the attached ORB checks device unlock before accessibility filters',
    () {
      final service = File('$wa/WaLockscreenService.kt').readAsStringSync();
      final wake = File('$wa/WaWakeEpisode.kt').readAsStringSync();
      final ingress = service.split('override fun onAccessibilityEvent').last;
      expect(
        ingress.indexOf('checkState(WaSource.ACCESSIBILITY'),
        inInclusiveRange(0, ingress.indexOf('ownsOrbEvent(') - 1),
      );
      final gate = service
          .split('private fun checkState(')
          .last
          .split('private fun offerScan(')
          .first;
      expect(gate, contains('observeDeviceLock = owner != null'));
      expect(gate, contains('episode.terminal(lastState, owner)'));
      expect(wake, contains('keyguard.isDeviceLocked'));
      for (final file in Directory(wa).listSync().whereType<File>()) {
        if (file.path.endsWith('.kt') &&
            !file.path.endsWith('/WaWakeEpisode.kt')) {
          expect(file.readAsStringSync(), isNot(contains('.isDeviceLocked')));
        }
      }
    },
  );

  test(
    'the Fluvi AppWidget delivers content with no overlay or old presenter',
    () {
      expect(Directory('$native/lockscreen').existsSync(), isFalse);
      final orb = File(
        '$native/widget/orb/FluviHeaderOrbWidgetProvider.kt',
      ).readAsStringSync();
      expect(orb, contains('AppWidgetProvider'));
      expect(orb, contains('.updateAppWidget('));
      expect(orb, contains('AtomicFile'));
      expect(orb, contains('noBackupFilesDir'));
      for (final forbidden in [
        'WindowManager',
        'SurfaceControl',
        'TYPE_ACCESSIBILITY_OVERLAY',
        'FLUVI_STREAM',
        'WIDGETS_ANYWHERE',
        'OrbCompatibilityFrameRenderer.sequenceFor',
      ]) {
        expect(orb, isNot(contains(forbidden)));
      }
    },
  );

  test(
    'the source manifest setup preserves both independent launcher providers',
    () {
      final manifest = File(
        'android/app/src/main/AndroidManifest.xml',
      ).readAsStringSync();
      for (final provider in [
        'FluviOrbWidgetProvider',
        'FluviFinancialSnapshotWidgetProvider',
        'FluviHeaderOrbWidgetProvider',
      ]) {
        expect(manifest, contains(provider));
      }
      expect(manifest, contains('BIND_ACCESSIBILITY_SERVICE'));
      expect(
        manifest,
        contains('tk.zwander.lockscreenwidgets.services.Accessibility'),
      );
      expect(manifest, isNot(contains('FluviOrbLockscreenTrialProvider')));
      final product = File(
        'android/r50-product/app/build.gradle.kts',
      ).readAsStringSync();
      expect(product, contains('com.fluvi.native:fluvi-native:1.0'));
      expect(product, contains('targetSdk = 37'));
      expect(Directory('third_party/widgets-anywhere').existsSync(), isFalse);
      final host = File(
        'android/wa-lockscreen/src/main/kotlin/com/fluvi/wa/WaOrbHost.kt',
      ).readAsStringSync();
      expect(host, contains('HOST_ID = 1003'));
      expect(host, contains('AppWidgetHostView'));
    },
  );
}
