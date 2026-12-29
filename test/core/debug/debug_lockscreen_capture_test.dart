import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fluvi/core/debug/debug_console.dart';

void main() {
  const capture = MethodChannel('fluvi/wa_lockscreen_capture');
  const tab = ValueKey('debug-console-lockscreen-tab');
  const toggle = ValueKey('wa-capture-toggle');
  const copy = ValueKey('wa-capture-copy');
  const lastCopy = ValueKey('wa-last-unlock-copy');
  const frozen = 'FLUVI_WA_LOCKSCREEN_CAPTURE_V1\nfixture=ő\nsha256=fixture\n';

  testWidgets(
    'wake comparison is explicit, keeps 50 ms and shows native progress',
    (tester) async {
      tester.view.physicalSize = const Size(393, 852);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final messenger =
          TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      final starts = <Map<Object?, Object?>>[];
      var running = false;
      messenger.setMockMethodCallHandler(capture, (call) async {
        if (call.method == 'start') {
          starts.add(call.arguments as Map<Object?, Object?>);
          running = true;
        }
        if (call.method == 'stop') running = false;
        return {
          'state': running ? 'RECORDING' : 'IDLE',
          'armAvailable': true,
          'wakeTrialAvailable': true,
          'armMs': 50,
          if (running && starts.last['wakeTrial'] == true) ...{
            'wakeMs': [890, 451, -1],
            'wakeMatches': [0, 3, 0],
          },
        };
      });
      addTearDown(() => messenger.setMockMethodCallHandler(capture, null));
      await tester.pumpWidget(const MaterialApp(home: DebugConsoleDialog()));
      await tester.tap(find.byKey(tab));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(toggle));
      await tester.pumpAndSettle();
      expect(starts.single['wakeTrial'], isNull);
      await tester.tap(find.byKey(toggle));
      await tester.pumpAndSettle();
      final trial = find.text('ORB-ébresztési próba');
      expect(trial, findsOneWidget);
      expect(find.textContaining('2. és 4.'), findsOneWidget);
      await tester.ensureVisible(trial);
      await tester.pumpAndSettle();
      await tester.tap(trial);
      await tester.pumpAndSettle();
      expect(starts.last['wakeTrial'], isTrue);
      expect(starts.last['armMs'], 50);
      expect(find.textContaining('3/4'), findsOneWidget);
      expect(find.textContaining('451 ms'), findsOneWidget);
      expect(find.textContaining('2. Aktív ablak'), findsOneWidget);
      expect(find.textContaining('3 találat'), findsOneWidget);
      expect(find.textContaining('0 találat'), findsOneWidget);
      expect(find.textContaining('-1 ms'), findsNothing);
      await tester.pumpWidget(const SizedBox.shrink());
    },
    variant: TargetPlatformVariant.only(TargetPlatform.android),
  );

  testWidgets(
    'real console freezes running capture and retries exact copy',
    (tester) async {
      final messenger =
          TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      var state = 'IDLE';
      var copyFails = true;
      final clipboard = <String>[];
      messenger.setMockMethodCallHandler(capture, (call) async {
        switch (call.method) {
          case 'start':
            state = 'RECORDING';
          case 'getFrozen':
            state = 'FROZEN';
        }
        return <String, Object?>{
          'state': state,
          'id': state == 'IDLE' ? null : 'r51-fixture',
          'elapsedMs': 2345,
          'drops': 2,
          'service': 'DISABLED',
          'hasCapture': state != 'IDLE',
          if (call.method == 'getFrozen') 'text': frozen,
        };
      });
      messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'Clipboard.setData') {
          if (copyFails) throw PlatformException(code: 'fixture');
          clipboard.add(call.arguments['text'] as String);
        }
        return null;
      });
      addTearDown(() {
        messenger.setMockMethodCallHandler(capture, null);
        messenger.setMockMethodCallHandler(SystemChannels.platform, null);
      });

      await tester.pumpWidget(const MaterialApp(home: DebugConsoleDialog()));
      await tester.tap(find.byKey(tab));
      await tester.pumpAndSettle();
      expect(find.text('ORB-szolgáltatás kikapcsolva'), findsOneWidget);
      expect(tester.widget<OutlinedButton>(find.byKey(copy)).onPressed, isNull);
      expect(
        tester.widget<OutlinedButton>(find.byKey(lastCopy)).onPressed,
        isNotNull,
      );
      expect(find.byType(OutlinedButton), findsNWidgets(4));
      expect(
        find.byKey(const ValueKey('wa-last-ambient-copy')),
        findsOneWidget,
      );

      await tester.tap(find.byKey(toggle));
      await tester.pumpAndSettle();
      expect(find.text('Leállítás'), findsOneWidget);
      // Remount the same real panel. Its running state belongs to native.
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpWidget(const MaterialApp(home: DebugConsoleDialog()));
      await tester.tap(find.byKey(tab));
      await tester.pumpAndSettle();
      expect(find.text('Leállítás'), findsOneWidget);

      await tester.tap(find.byKey(copy));
      await tester.pumpAndSettle();
      expect(find.text('Lezárt felvétel'), findsOneWidget);
      expect(
        find.text('A másolás sikertelen. A felvétel megmaradt.'),
        findsOneWidget,
      );
      expect(clipboard, isEmpty);
      copyFails = false;
      for (var i = 0; i < 2; i++) {
        await tester.tap(find.byKey(copy));
        await tester.pumpAndSettle();
        expect(find.text('Felvétel a vágólapon.'), findsOneWidget);
      }
      expect(clipboard, [frozen, frozen]);
      await tester.pumpWidget(const SizedBox.shrink());
    },
    variant: TargetPlatformVariant.only(TargetPlatform.android),
  );

  testWidgets(
    'debug panel reads the last unlock without starting or stopping recording',
    (tester) async {
      final messenger =
          TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      final calls = <String>[];
      final clipboard = <String>[];
      const report = 'FLUVI_WA_LAST_UNLOCK_V1\nexample=ő\nbodySha256=sample\n';
      messenger.setMockMethodCallHandler(capture, (call) async {
        calls.add(call.method);
        if (call.method == 'getLastUnlock') {
          return {'status': 'READY', 'text': report};
        }
        return {'state': 'FROZEN', 'hasCapture': true};
      });
      messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'Clipboard.setData') {
          clipboard.add(call.arguments['text'] as String);
        }
        return null;
      });
      addTearDown(() {
        messenger.setMockMethodCallHandler(capture, null);
        messenger.setMockMethodCallHandler(SystemChannels.platform, null);
      });
      await tester.pumpWidget(const MaterialApp(home: DebugConsoleDialog()));
      await tester.tap(find.byKey(tab));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(lastCopy));
      await tester.pumpAndSettle();
      expect(calls, ['status', 'getLastUnlock']);
      expect(clipboard, [report]);
      expect(find.text('Lezárt felvétel'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
    },
    variant: TargetPlatformVariant.only(TargetPlatform.android),
  );

  testWidgets(
    'both arm choices use native readback and show verified restoration',
    (tester) async {
      final messenger =
          TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      var state = 'IDLE';
      var timeout = 50;
      var selected = 50;
      var reject = false;
      final requested = <int>[];
      messenger.setMockMethodCallHandler(capture, (call) async {
        if (call.method == 'start') {
          selected = call.arguments['armMs'] as int;
          requested.add(selected);
          if (!reject) {
            state = 'RECORDING';
            timeout = selected;
          }
        }
        if (call.method == 'stop') {
          state = 'FROZEN';
          timeout = 50;
        }
        return {
          'state': state,
          'armAvailable': true,
          'armMs': selected,
          'effectiveMs': timeout,
          'restoration': state == 'RECORDING' ? 'ACTIVE' : 'RESTORED',
          'hasCapture': state != 'IDLE',
          'armError': reject ? 'ARM_READBACK_FAILED' : null,
        };
      });
      addTearDown(() => messenger.setMockMethodCallHandler(capture, null));
      await tester.pumpWidget(const MaterialApp(home: DebugConsoleDialog()));
      await tester.tap(find.byKey(tab));
      await tester.pumpAndSettle();
      expect(find.text('Visszaállítva: 50 ms'), findsOneWidget);

      for (final arm in [50, 0]) {
        await tester.tap(find.byKey(ValueKey('wa-capture-arm-$arm')));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(toggle));
        await tester.pumpAndSettle();
        expect(find.text('Aktív beállítás: $arm ms'), findsOneWidget);
        expect(
          tester
              .widget<ChoiceChip>(find.byKey(ValueKey('wa-capture-arm-$arm')))
              .onSelected,
          isNull,
        );
        await tester.tap(find.byKey(toggle));
        await tester.pumpAndSettle();
        expect(find.text('Visszaállítva: 50 ms'), findsOneWidget);
      }
      reject = true;
      await tester.tap(find.byKey(toggle));
      await tester.pumpAndSettle();
      expect(requested, [50, 0, 0]);
      expect(
        find.text('A szolgáltatás nem igazolta a kért beállítást.'),
        findsOneWidget,
      );
      expect(find.text('Aktív beállítás: 0 ms'), findsNothing);
      await tester.pumpWidget(const SizedBox.shrink());
    },
    variant: TargetPlatformVariant.only(TargetPlatform.android),
  );

  testWidgets(
    'stop disables both actions until the native freeze returns',
    (tester) async {
      final messenger =
          TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      final stop = Completer<Map<String, Object?>>();
      final events = <String>[];
      messenger.setMockMethodCallHandler(capture, (call) async {
        events.add(call.method);
        if (call.method == 'stop') return stop.future;
        return <String, Object?>{
          'state': 'RECORDING',
          'id': 'r51-fixture',
          'hasCapture': true,
          'service': 'CONNECTED',
        };
      });
      addTearDown(() => messenger.setMockMethodCallHandler(capture, null));
      await tester.pumpWidget(const MaterialApp(home: DebugConsoleDialog()));
      await tester.tap(find.byKey(tab));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(toggle));
      await tester.pump();
      expect(tester.widget<OutlinedButton>(find.byKey(copy)).onPressed, isNull);
      expect(
        tester.widget<OutlinedButton>(find.byKey(toggle)).onPressed,
        isNull,
      );
      expect(events, ['status', 'stop']);
      stop.complete({
        'state': 'FROZEN',
        'id': 'r51-fixture',
        'hasCapture': true,
      });
      await tester.pumpAndSettle();
      expect(find.text('Lezárt felvétel'), findsOneWidget);
      expect(
        tester.widget<OutlinedButton>(find.byKey(copy)).onPressed,
        isNotNull,
      );
      await tester.pumpWidget(const SizedBox.shrink());
    },
    variant: TargetPlatformVariant.only(TargetPlatform.android),
  );
}
