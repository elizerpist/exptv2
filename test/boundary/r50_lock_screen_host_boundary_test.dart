import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  const native = 'android/app/src/main/kotlin/com/fluvi/app';
  const wa = 'android/wa-lockscreen/src/main/kotlin/com/fluvi/wa';

  final coordinator = File('$wa/WaScanCoordinator.kt').readAsStringSync();
  final reader = File('$wa/WaSceneReader.kt').readAsStringSync();

  void ordered(String body, String before, String after) {
    expect(body, contains(before));
    expect(body, contains(after));
    expect(body.indexOf(before), lessThan(body.indexOf(after)));
  }

  String section(String start, String end) {
    final begin = coordinator.indexOf(start);
    expect(begin, greaterThanOrEqualTo(0));
    final limit = coordinator.indexOf(end, begin + start.length);
    expect(limit, greaterThan(begin));
    return coordinator.substring(begin, limit);
  }

  late final scan = section('fun offerScan(', 'fun withdraw(');
  late final withdrawal = section('fun withdraw(', 'fun record(');
  late final batch = section('fun contentChanged(', 'fun offerScan(');

  test('scan validity is checked before application and after suspension', () {
    ordered(scan, 'if (!current())', 'host.checkState(WaSource.SCAN_APPLY)');
    ordered(scan, 'yield()', 'if (current()');
    ordered(scan, 'if (current()', 'host.checkState(WaSource.ADD_RECHECK)');
    ordered(withdrawal, 'scanId++', 'host.hideOrb(');
    ordered(withdrawal, 'host.hideOrb(', 'revoked?.cancel()');
  });

  test('wake preparation stays detached until normal MAIN admission', () {
    final service = File('$wa/WaLockscreenService.kt').readAsStringSync();
    final window = File('$wa/WaOrbWindow.kt').readAsStringSync();
    final widget = File('$wa/WaOrbWidget.kt').readAsStringSync();
    final prep = window
        .split('fun prepareWidget(')
        .last
        .split('fun show(')
        .first;
    expect(prep, contains('widget.prepare('));
    for (final forbidden in [
      'addView(',
      'startListening(',
      'WaSurfaceChild(',
      'startEntrance(',
    ]) {
      expect(prep, isNot(contains(forbidden)));
      expect(widget, isNot(contains(forbidden)));
    }
    expect(service, contains('addIdleHandler'));
    expect(scan, contains('checkState(WaSource.ADD_RECHECK)'));
    expect(
      scan.indexOf('showOrb('),
      greaterThan(scan.indexOf('checkState(WaSource.ADD_RECHECK)')),
    );
    final show = window
        .split('fun show(')
        .last
        .split('private fun animatorsEnabled(')
        .first;
    expect(show, contains('widget.obtain('));
    expect(show, contains('entrance.reserve('));
    expect(
      show.indexOf('wm.addView('),
      greaterThan(show.indexOf('entrance.reserve(')),
    );
    expect(
      show.indexOf('host.startListening()'),
      greaterThan(show.indexOf('wm.addView(')),
    );
    expect(show, isNot(contains('updateAppWidgetOptions(')));
    expect(window.split('fun hide(').last, contains('widget.discard()'));
  });

  test('first positive alpha requires a fresh, owner-bound scan', () {
    final service = File('$wa/WaLockscreenService.kt').readAsStringSync();
    final window = File('$wa/WaOrbWindow.kt').readAsStringSync();
    expect(service, isNot(contains('entranceAllowed(')));
    ordered(scan, '++scanId', 'scan?.cancel()');
    ordered(scan, 'host.checkState(WaSource.ADD_RECHECK)', 'WaEntrance(');
    ordered(window, 'frame.visual.alpha = 0f', 'wm.addView(');
    final resume = window.split('fun resumeEntrance(').last;
    ordered(resume, 'grant.begin(owner)', 'startEntrance(this)');
    final alpha = window.split('override fun setAlpha(').last;
    ordered(alpha, '.take(owner)', 'super.setAlpha(alpha)');
    ordered(alpha, 'super.setAlpha(alpha)', 'WaStage.FIRST_NONZERO');
    expect(window.split('WaStage.FIRST_NONZERO'), hasLength(2));

    final child = File('$wa/WaSurfaceChild.kt').readAsStringSync();
    final pending = child.split('fun embedPending(').last;
    ordered(pending, 'setTouchableRegion(Region())', 'embed()');
    ordered(window, 'child.embedPending()', 'frame.drawReady = true');
    ordered(alpha, 'WaStage.FIRST_NONZERO', 'FLAG_NOT_TOUCHABLE.inv()');
    ordered(alpha, 'WaStage.FIRST_NONZERO', 'child?.enableTouch()');
  });

  test('only an opening DISPLAY can join a checked SCREEN_ON before add', () {
    final service = File('$wa/WaLockscreenService.kt').readAsStringSync();
    final refresh = service
        .split('private fun refreshScene(')
        .last
        .split('private fun checkState(')
        .first;
    expect(refresh, contains('source == WaSource.DISPLAY && episode.id !='));
    expect(refresh, contains('source == WaSource.SCREEN_ON'));
    ordered(refresh, 'checkState(', 'scans.joinScreenOn()');
    expect(coordinator, contains('isActive && displayWake?.join('));
    expect(refresh, contains('!episode.entranceAdmitted'));
    expect(refresh, contains('!hasOrbAttachment()'));
    expect(scan, contains('openingDisplay && sample'));
    expect(scan, contains('displayWake ==='));
    expect(scan, contains('checkState(WaSource.SCAN_APPLY)'));
    expect(scan, contains('checkState(WaSource.ADD_RECHECK)'));
    expect(withdrawal, contains('displayWake = null'));
    expect(batch, contains('displayWake = null'));
  });

  test('late wake invalidations require the same subtree and a fresh read', () {
    final service = File('$wa/WaLockscreenService.kt').readAsStringSync();
    final ingress = service
        .split('override fun onAccessibilityEvent')
        .last
        .split('private fun isPowerMenuHint')
        .first;
    final target = File('$wa/WaWakeRefresh.kt').readAsStringSync();
    expect(target, contains('event.displayId != Display.DEFAULT_DISPLAY'));
    expect(
      target,
      contains(
        '!opening && event.contentChangeTypes == AccessibilityEvent.CONTENT_CHANGE_TYPE_SUBTREE',
      ),
    );
    expect(ingress, contains('val subtreeWindow = target.subtreeWindow'));
    expect(ingress, contains('join(subtreeWindow, event.eventTime)'));
    ordered(ingress, '!hasOrbAttachment()', 'join(subtreeWindow');
    expect(service, contains('sceneReader::read'));
    ordered(scan, 'val result = read(', 'retryNeeded(');
    ordered(reader, 'withContext(reader)', 'service.clearCache()');
    ordered(reader, 'service.clearCache()', 'service.windowsOnAllDisplays');
    ordered(scan, 'WaLockscreenScene.RESTRICTED', 'retryNeeded(');
    ordered(scan, 'retryNeeded(', 'showOrb(');
    expect(withdrawal, contains('wakeRead = null'));
  });

  test(
    'fresh active targets do not widen subtree sharing or survive a failed clear',
    () {
      final service = File('$wa/WaLockscreenService.kt').readAsStringSync();
      expect(service, contains('episode.id != beforeCheck'));
      expect(batch, contains('wakeRefresh.offer(callback, eventTime, target)'));
      expect(scan, contains('WaWakeRead(target.subtreeWindow,'));
      expect(reader, contains('request.target.activeWindow(sample)'));
      expect(scan, contains('WaReadRequest(target, initial != null,'));
      expect(reader, contains('request.subtree || activeWindow >= 0'));
      expect(reader, contains('if (cleared) activeWindow else -1'));
      expect(scan, contains('wakeRefresh.offer(received, eventTime)'));
    },
  );

  test('only pre-attachment content bursts can defer gate work', () {
    final service = File('$wa/WaLockscreenService.kt').readAsStringSync();
    final ingress = service.split('override fun onAccessibilityEvent').last;
    expect(ingress, contains('AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED'));
    expect(ingress, contains('!hasOrbAttachment()'));
    expect(ingress, contains('!episode.entranceAdmitted'));
    expect(
      ingress,
      contains('scans.contentChanged(callback, eventTime, target)'),
    );
    expect(batch, contains('wakeRefresh.offer('));
    expect(withdrawal, contains('wakeRefresh.cancel()'));
    expect(scan, contains('wakeRefresh.cancel()'));
    expect(
      scan,
      contains('window == null && adding == null && episode.entranceAdmitted'),
    );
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
          .split('private fun terminalSignal(')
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
