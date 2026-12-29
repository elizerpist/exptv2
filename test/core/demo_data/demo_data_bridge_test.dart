import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fluvi/app/debug/demo_seed_coordinator.dart';
import 'package:fluvi/core/demo_data/demo_data_bridge.dart';
import 'package:fluvi/features/dashboard/runtime/application/dashboard_data_runtime.dart';
import 'package:fluvi/features/dashboard/time_navigation/application/dashboard_time_navigation_controller.dart';
import 'package:fluvi/features/dashboard/time_navigation/domain/year_month.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  const channel = MethodChannel('com.fluvi/demo_data');
  final messenger =
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;

  tearDown(() {
    messenger.setMockMethodCallHandler(channel, null);
  });

  test('a protected ledger skips Human startup without a reset', () async {
    messenger.setMockMethodCallHandler(channel, (call) async {
      expect(call.method, 'seedDemoDataset');
      expect(call.arguments['forceReset'], isFalse);
      return <String, Object?>{'skipped': true};
    });
    const bridge = MethodChannelDemoDataBridge(channel: channel);
    expect(await bridge.seedOnStartup(), isNull);
    await expectLater(bridge.seedDemoDataset(), throwsFormatException);
  });

  test('decodes the deterministic seed report without UI-owned data', () async {
    MethodCall? received;
    messenger.setMockMethodCallHandler(channel, (call) async {
      received = call;
      return <String, Object?>{
        'seedVersion': 2,
        'prngSeed': 20260107,
        'createdCategoryCount': 10,
        'createdPartnerCount': 27,
        'createdEntryCount': 4304,
        'createdGhostOccurrenceCount': 96,
        'createdGhostLedgerEntryCount': 48,
        'ghostOccurrenceCount': 96,
        'ghostPendingOccurrenceCount': 48,
        'ghostRealizedOccurrenceCount': 48,
        'ghostLedgerEntryCount': 48,
        'earliestEntryAtUtcMs': 1735686000000,
        'latestEntryAtUtcMs': 1782777600000,
        'alreadySeeded': false,
        'durationMs': 42,
        'monthlyReports': <Object?>[
          <String, Object?>{
            'year': 2025,
            'month': 1,
            'entryCount': 288,
            'incomeCount': 144,
            'expenseCount': 144,
            'incomeTargetMinor': 64200000,
            'expenseTargetMinor': 62800000,
            'incomeTotalMinor': 64200000,
            'expenseTotalMinor': 62800000,
          },
          <String, Object?>{
            'year': 2026,
            'month': 7,
            'entryCount': 100,
            'incomeCount': 6,
            'expenseCount': 94,
            'incomeTargetMinor': 70700000,
            'expenseTargetMinor': 68900000,
            'incomeTotalMinor': 70700000,
            'expenseTotalMinor': 68900000,
          },
        ],
      };
    });

    final report = await const MethodChannelDemoDataBridge(
      channel: channel,
    ).seedDemoDataset();

    expect(received?.method, 'seedDemoDataset');
    expect(received?.arguments, <String, Object?>{'forceReset': false});
    expect(report.seedVersion, 2);
    expect(report.createdEntryCount, 4304);
    expect(report.createdGhostOccurrenceCount, 96);
    expect(report.createdGhostLedgerEntryCount, 48);
    expect(report.ghostOccurrenceCount, 96);
    expect(report.ghostPendingOccurrenceCount, 48);
    expect(report.ghostRealizedOccurrenceCount, 48);
    expect(report.ghostLedgerEntryCount, 48);
    expect(report.monthlyReports.first.entryCount, 288);
    expect(report.monthlyReports.last.expenseTotalMinor, 68900000);
  });

  test(
    'startup sends the prepared years and opens the sample month only once',
    () async {
      MethodCall? received;
      messenger.setMockMethodCallHandler(channel, (call) async {
        if (received != null) return <String, Object?>{'skipped': true};
        received = call;
        return <String, Object?>{
          'seedVersion': 4,
          'prngSeed': 20260107,
          'createdCategoryCount': 10,
          'createdPartnerCount': 27,
          'createdEntryCount': 4304,
          'earliestEntryAtUtcMs': 1735686000000,
          'latestEntryAtUtcMs': 1782777600000,
          'alreadySeeded': false,
          'durationMs': 42,
          'monthlyReports': const <Object?>[],
        };
      });

      final navigation = DashboardNavigationController(
        initialDate: DateTime(2026, 12),
      );
      addTearDown(navigation.dispose);
      final startup = DemoSeedCoordinator(
        bridge: const MethodChannelDemoDataBridge(channel: channel),
        timeNavigation: navigation,
        preparedYearWindow: const DashboardPreparedYearWindow(
          start: 2014,
          endInclusive: 2038,
          centerYear: 2026,
        ),
      );
      expect(await startup.seedAndNavigate(), isNotNull);
      expect(
        navigation.state.monthCursor,
        const YearMonth(year: 2026, month: 7),
      );
      expect(received?.arguments, <String, Object?>{
        'forceReset': false,
        'financialLimitYearWindowStart': 2014,
        'financialLimitYearWindowEndInclusive': 2038,
      });
      const selected = YearMonth(year: 2026, month: 10);
      navigation.navigateToMonth(selected);
      expect(await startup.seedAndNavigate(), isNull);
      expect(navigation.state.monthCursor, selected);
    },
  );
}
