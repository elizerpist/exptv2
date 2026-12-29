import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('keeps scene-window maintenance off dashboard input gates', () {
    final root = Directory.current;
    final shell = _read(root, 'lib/app/shell/fluvi_app_shell.dart');
    final controller = _read(
      root,
      'lib/features/dashboard/application/dashboard_core_controller.dart',
    );

    expect(
      shell,
      isNot(contains('_controller.sceneWindowPreparing')),
      reason:
          'Startup readiness may absorb input, but background scene-window '
          'maintenance must never do so.',
    );
    expect(
      controller,
      isNot(contains('if (_sceneNavigationGated) return;')),
      reason:
          'Metadata commands and a next user gesture must not wait for scene '
          'preparation or a rebase drain.',
    );
  });

  test('keeps dashboard interaction ownership fail closed', () {
    final root = Directory.current;
    final libSources = _sources(root, 'lib');
    final dashboardWidgets = [
      _sources(root, 'lib/features/dashboard/presentation'),
      _sources(root, 'lib/features/dashboard/widgets'),
    ].join('\n');
    final logViewport = <String>[
      _read(
        root,
        'lib/features/dashboard/presentation/widgets/'
        'dashboard_logbox_viewport.dart',
      ),
      _read(
        root,
        'lib/features/dashboard/presentation/widgets/'
        'dashboard_logbox_render_surface.dart',
      ),
    ].join('\n');
    final visibleFrameStore = _read(
      root,
      'lib/features/dashboard/visible/application/'
      'dashboard_visible_frame_store.dart',
    );
    final nativeReadService = _read(
      root,
      'android/fluvi-core/src/main/kotlin/com/fluvi/core/query/FluviLedgerReadService.kt',
    );
    final profileHarness = _read(
      root,
      'integration_test/dashboard_interaction_profile_test.dart',
    );
    final profileRunner = _read(root, 'scripts/run-dashboard-profile.sh');
    final baselineHarnessPatch = _read(
      root,
      '.github/patches/dashboard-profile-baseline-harness.patch',
    );
    final profileWorkflow = _read(root, '.github/workflows/fluvi-core.yml');
    final preparedIndex = _between(
      nativeReadService,
      '    suspend fun preparedDashboardIndex(',
      '    suspend fun summaryByCategory(',
    );

    for (final owner in <String>[
      'DashboardDataRuntime',
      'GlobalCoreRevisionObserver',
      'PreparedDashboardIndexBuilder',
      'PreparedDashboardIndex',
      'DashboardPresentationController',
      'ExplicitCommittedPagingController',
    ]) {
      expect(
        RegExp('class\\s+$owner\\b').allMatches(libSources),
        hasLength(1),
        reason: '$owner must have exactly one production owner.',
      );
    }
    for (final obsolete in <String>[
      'DashboardParentBundleRegistry',
      'DashboardBackgroundWorkCoordinator',
      'DashboardAdjacentParentPrewarmCoordinator',
      'DashboardPreparedDeckCache',
      'DashboardPreparedDeckPipeline',
      'DashboardCommittedQueryController',
    ]) {
      expect(
        RegExp('class\\s+$obsolete\\b').allMatches(libSources),
        isEmpty,
        reason: '$obsolete is an obsolete parallel owner.',
      );
    }

    for (final forbidden in <String>[
      'dashboard_ledger_repository.dart',
      'method_channel_dashboard_ledger_repository.dart',
      "import 'dart:ffi'",
      "import 'dart:io'",
      'MethodChannel(',
      'EventChannel(',
    ]) {
      expect(
        dashboardWidgets,
        isNot(contains(forbidden)),
        reason: 'Dashboard widgets must render state and emit intent only.',
      );
    }

    expect(
      logViewport,
      isNot(
        matches(
          RegExp(
            r'(?:ValueKey|ObjectKey|PageStorageKey)\s*\([^)]*(?:queryKey|scopeKey)',
            caseSensitive: false,
          ),
        ),
      ),
      reason: 'A query change must not replace the stable LogBox viewport.',
    );
    expect(
      logViewport,
      contains("ValueKey('dashboard-logbox-stable-render-surface')"),
      reason: 'Prepared LogBox content must use one stable bounded surface.',
    );
    expect(
      logViewport,
      isNot(contains('.layout(')),
      reason:
          'The stable LogBox build/paint path must consume paragraphs laid '
          'out by readiness, never lay out text during a child frame.',
    );
    for (final obsolete in <String>[
      'SliverMainAxisGroup',
      'DecoratedSliver',
      'shrinkWrap:',
    ]) {
      expect(
        logViewport,
        isNot(contains(obsolete)),
        reason: '$obsolete reintroduces density-dependent viewport structure.',
      );
    }
    for (final lane in <String>[
      'navigationLane',
      'amountLane',
      'countLane',
      'logBoxLane',
    ]) {
      expect(
        visibleFrameStore,
        contains(lane),
        reason: 'Missing narrow atomic presentation lane: $lane',
      );
    }

    final nonCarouselSources = libSources.replaceFirst(
      _sources(root, 'lib/shared/motion/centered_carousel'),
      '',
    );
    expect(nonCarouselSources, isNot(contains('FrictionSimulation(')));
    expect(nonCarouselSources, isNot(contains('ScrollSpringSimulation(')));

    expect(
      preparedIndex,
      isNot(contains('.groupBy')),
      reason:
          'A prepared index must never materialize and group the full '
          'transaction list in Kotlin.',
    );
    expect(
      preparedIndex,
      isNot(contains('sumOf { it.amountScaled100 }')),
      reason: 'Child totals and counts must come from the SQL aggregate row.',
    );
    expect(
      profileHarness,
      contains('..remove(frameKey)\n    ..remove(timelineKey);'),
      reason:
          'Raw frame and VM timeline maps must not enter the bounded driver '
          'response payload.',
    );
    expect(
      profileHarness,
      isNot(contains('watchPerformance(')),
      reason:
          'Frame timing collection must not nest watchPerformance GC tracing '
          'around an explicit VM timeline session.',
    );
    expect(
      profileHarness,
      contains("streams: const <String>['GC']"),
      reason:
          'Per-scenario VM tracing must remain bounded to the GC evidence '
          'that is not already captured by explicit counters.',
    );
    expect(
      profileHarness,
      isNot(contains('pumpAndSettle(')),
      reason:
          'Live profile completion must not depend on global scheduler idle.',
    );
    expect(
      profileHarness,
      contains('Future<void>.delayed(const Duration(milliseconds: 1500))'),
      reason:
          'Profile settling must use a bounded real-time live frame window.',
    );
    expect(
      profileHarness,
      isNot(contains('jumpToIndexSilently(13)')),
      reason:
          'Cold/warm profile resets must not move the rail while leaving the '
          'visible frame on another child.',
    );
    expect(
      profileHarness,
      contains('await _flingSegmentedTemporalComponent(tester, controller);'),
      reason:
          'First and tenth flings must exercise the current segmented '
          'temporal control instead of restoring a retired Classic rail.',
    );
    expect(
      profileHarness,
      contains('summary-pill-segmented-mode-selector'),
      reason:
          'Hierarchy navigation must be driven through the visible segmented '
          'Summary control.',
    );
    expect(
      profileHarness,
      contains('summary-pill-segmented-day-selector'),
      reason:
          'The profile must include the Day component that replaces the '
          'Classic rail while Month is expanded.',
    );
    expect(
      profileHarness,
      contains('await _settle(tester);'),
      reason:
          'Each segmented selector fling must reach a bounded stable frame '
          'before the following measured interaction.',
    );
    expect(
      profileHarness,
      isNot(contains('dashboard-time-rail')),
      reason:
          'The production profile cannot accidentally revive the removed '
          'Classic time rail.',
    );
    expect(
      profileHarness,
      isNot(contains('dashboard-summary-shell-transform')),
      reason:
          'The production profile cannot take input through the removed '
          'Classic Summary shell.',
    );
    expect(
      profileHarness,
      contains('DashboardProfileReport.validateMotionIsolationGate(reports);'),
      reason:
          'The A-K gate must validate data isolation and UI-isolate work while '
          'still reporting software-renderer misses.',
    );
    expect(
      profileHarness,
      contains('_ProfileScenario.avatarFirstTarget'),
      reason:
          'The profile matrix must retain one real production Avatar fling, '
          'not only Time-rail traversal.',
    );
    expect(
      profileHarness,
      contains('DashboardProfileReport.validateAvatarFirstTargetEvidence('),
      reason:
          'Avatar pipeline, exact paint and actual progress paint evidence '
          'must be rejected if a future profile change stops recording it.',
    );
    expect(profileHarness, contains("'rail_flight': _railFlightReport("));
    expect(profileHarness, contains('_expectEquivalentRailFlight('));
    expect(
      profileHarness,
      isNot(contains('validateNoMissedFrames')),
      reason:
          'A software rasterizer budget miss is not evidence of motion/data '
          'coupling and must not replace the causal counters.',
    );
    expect(profileWorkflow, isNot(contains('-gpu software')));
    expect(profileWorkflow, isNot(contains('-gpu lavapipe')));
    expect(profileWorkflow, isNot(contains('-gpu swiftshader')));
    expect(
      RegExp(
        r'-no-window -gpu swangle -feature -Vulkan -accel on(?:\s|$)',
      ).allMatches(profileWorkflow).length,
      3,
      reason:
          'Current and milestone profiles, plus the API-35 material shader '
          'smoke test, must use the explicit supported software renderer '
          'and KVM acceleration path.',
    );
    expect(
      profileWorkflow,
      contains(
        "run-dashboard-profile:\n"
        "    if: \${{ !cancelled() && !(github.event_name == 'workflow_dispatch' && inputs.native_diagnostic) && (inputs.dashboard_only || (inputs.run_dashboard_profile && needs.test-core.result == 'success' && needs.test-flutter.result == 'success')) }}\n"
        "    needs: [test-core, test-flutter]\n"
        "    runs-on: ubuntu-latest",
      ),
      reason:
          'The current profile must be explicitly requested, while still running '
          'in the reproducible Linux KVM benchmark environment.',
    );
    expect(
      profileWorkflow,
      contains(
        "run-dashboard-profile-baseline:\n"
        "    if: \${{ !cancelled() && !(github.event_name == 'workflow_dispatch' && inputs.native_diagnostic) && inputs.run_baseline_profile && (inputs.dashboard_only || (needs.test-core.result == 'success' && needs.test-flutter.result == 'success')) }}\n"
        "    needs: [test-core, test-flutter]\n"
        "    runs-on: ubuntu-latest",
      ),
      reason:
          'The historical baseline must stay an explicit manual '
          'comparison, never a normal PR profile gate.',
    );
    expect(
      RegExp(r'arch: x86_64').allMatches(profileWorkflow).length,
      3,
      reason:
          'Current and milestone profiles plus the API-35 material smoke '
          'must use the KVM-compatible x86_64 system image.',
    );
    expect(
      RegExp(r'-no-window').allMatches(profileWorkflow).length,
      3,
      reason: 'All CI emulator jobs must use the explicit headless launch mode.',
    );
    expect(
      RegExp(r'- name: Enable KVM').allMatches(profileWorkflow).length,
      3,
      reason: 'Profile jobs and the material smoke must enable VM acceleration.',
    );
    expect(
      RegExp(r'test -r /dev/kvm').allMatches(profileWorkflow).length,
      3,
      reason: 'Profile jobs and the material smoke must fail closed without KVM.',
    );
    expect(
      RegExp(r'sudo chmod 0666 /dev/kvm').allMatches(profileWorkflow).length,
      3,
      reason:
          'All emulator runners must grant KVM access without relying on a '
          'udev daemon.',
    );
    expect(
      profileWorkflow,
      isNot(contains('udevadm')),
      reason:
          'GitHub runner images do not guarantee a live udev control socket.',
    );
    expect(
      profileWorkflow,
      isNot(contains('system_profiler SPDisplaysDataType')),
      reason: 'The Linux benchmark must not retain the failed macOS probe.',
    );
    expect(
      RegExp(r'- name: Enable KVM').allMatches(profileWorkflow).length,
      3,
      reason: 'All emulator jobs must share one explicit KVM setup.',
    );
    expect(
      RegExp(r'target: default').allMatches(profileWorkflow).length,
      3,
      reason:
          'Profiles and the material smoke must use the minimal AOSP image '
          'without unrelated Google service workload.',
    );
    expect(
      RegExp(r'emulator-build: 15081367').allMatches(profileWorkflow).length,
      3,
      reason:
          'Profiles and the material smoke must pin Android Emulator 36.5.10.',
    );
    expect(
      profileWorkflow,
      isNot(contains('ram-size: 4096M')),
      reason: 'Profile builds must not compete with a 4 GiB running emulator.',
    );
    expect(
      RegExp(r'ram-size: 2048M').allMatches(profileWorkflow).length,
      3,
      reason: 'All CI emulator jobs must use the same bounded RAM.',
    );
    expect(
      RegExp(
        'pre-emulator-launch-script: >-',
      ).allMatches(profileWorkflow).length,
      3,
      reason: 'Each profile and material APK must be built before its emulator starts.',
    );
    expect(
      RegExp(r'flutter build apk --profile').allMatches(profileWorkflow).length,
      2,
      reason:
          'The current and milestone automated benchmark binaries must both '
          'be profile builds; the human build command is centrally scripted.',
    );
    expect(
      profileWorkflow,
      isNot(contains('flutter build apk --debug')),
      reason:
          'The physical-device diagnostic APK must not enable debug-mode '
          'motion logging or debug runtime overhead.',
    );
    expect(
      profileWorkflow,
      contains('build/app/outputs/flutter-apk/app-profile.apk'),
      reason: 'The downloadable diagnostic must package the profile binary.',
    );
    expect(
      RegExp(r'FLUVI_VERBOSE_FLOW=false').allMatches(profileWorkflow).length,
      greaterThanOrEqualTo(2),
      reason:
          'The downloadable diagnostic and both profile benchmarks must '
          'disable verbose FLOW logging.',
    );
    expect(
      RegExp(
        r'FLUVI_RAIL_FLIGHT_RECORDER=true',
      ).allMatches(profileWorkflow).length,
      2,
      reason: 'Both profile binaries must enable the bounded flight recorder.',
    );
    expect(
      RegExp(
        r'FLUVI_PHYSICAL_RAIL_DIAGNOSTICS=true',
      ).allMatches(profileWorkflow).length,
      2,
      reason:
          'Both automated profile binaries must include the bounded '
          'physical-device diagnostic export.',
    );
    expect(
      profileRunner,
      contains('--dart-define=FLUVI_RAIL_FLIGHT_RECORDER=true'),
      reason: 'The canonical profile drive must retain recorder configuration.',
    );
    expect(
      profileRunner,
      contains('--dart-define=FLUVI_PHYSICAL_RAIL_DIAGNOSTICS=true'),
      reason:
          'The canonical profile drive must retain render/readiness evidence.',
    );
    expect(
      RegExp(
        r'--use-application-binary=build/app/outputs/flutter-apk/app-profile.apk',
      ).allMatches(profileWorkflow).length,
      2,
      reason: 'Profile drives must reuse the prebuilt APK without Gradle.',
    );
    final broadcastBarrier = profileRunner.indexOf(
      'wait-for-broadcast-barrier --flush-broadcast-loopers '
      '--flush-application-threads',
    );
    final applicationBarrier = profileRunner.indexOf(
      'wait-for-application-barrier',
    );
    final flutterDrive = profileRunner.indexOf('flutter drive');
    expect(
      broadcastBarrier,
      isNonNegative,
      reason:
          'The profile driver must flush post-boot broadcasts before launch.',
    );
    expect(
      applicationBarrier,
      greaterThan(broadcastBarrier),
      reason:
          'The profile driver must wait for application-thread configuration '
          'after the broadcast barrier.',
    );
    expect(
      flutterDrive,
      greaterThan(applicationBarrier),
      reason:
          'Flutter must launch only after Android post-boot work is stable.',
    );
    expect(
      RegExp(
        r'^\s*--no-dds\s*\\$',
        multiLine: true,
      ).allMatches(profileRunner).length,
      1,
      reason: 'The canonical profile runner must own the no-DDS launch mode.',
    );
    expect(
      profileWorkflow,
      isNot(contains('./scripts/run-dashboard-profile.sh --no-dds')),
      reason: 'Workflow jobs must not override the canonical runner flags.',
    );
    expect(
      profileRunner,
      contains('trap capture_profile_host_diagnostics EXIT'),
      reason: 'Profile exits must retain host and emulator crash evidence.',
    );
    expect(
      profileRunner,
      contains(
        'diagnostic_timeout=(timeout --signal=TERM --kill-after=2s 10s)',
      ),
      reason:
          'Crash collection must have one explicit, bounded timeout policy.',
    );
    expect(
      RegExp(
        r'"\$\{diagnostic_timeout\[@\]\}"',
      ).allMatches(profileRunner).length,
      3,
      reason:
          'Kernel, journal and adb capture must not hold the Actions job open.',
    );
    expect(
      profileRunner,
      matches(
        RegExp(
          r'profile_run_timeout=\(timeout --foreground --signal=TERM '
          r'--kill-after=30s [1-9]\d*m\)',
        ),
      ),
      reason:
          'A lost VM-service connection must not hold a profile job open, '
          'with a finite TERM/kill watchdog. The profile boundary suite '
          'verifies ordered test, SDK, shell and workflow budget margins.',
    );
    expect(
      profileRunner,
      contains(r'"${profile_run_timeout[@]}" flutter drive'),
      reason: 'The timeout must own the complete flutter drive process.',
    );
    for (final evidenceSource in <String>[
      '/sys/fs/cgroup/memory.events',
      '/proc/pressure/memory',
      'dmesg --ctime',
      '/tmp/android-runner/emu-crash-*',
      'logcat -b all -d',
    ]) {
      expect(
        profileRunner,
        contains(evidenceSource),
        reason: 'Missing profile crash evidence source: $evidenceSource',
      );
    }
    expect(
      RegExp(
        r'build/dashboard-profile-diagnostics',
      ).allMatches(profileWorkflow).length,
      2,
      reason: 'Current and milestone jobs must upload crash diagnostics.',
    );
    expect(
      baselineHarnessPatch,
      contains('diff --git a/scripts/run-dashboard-profile.sh'),
      reason:
          'The milestone benchmark must receive the same Android launch gate.',
    );
    expect(
      baselineHarnessPatch,
      contains(
        'wait-for-broadcast-barrier --flush-broadcast-loopers '
        '--flush-application-threads',
      ),
      reason:
          'Current and milestone profiles must cross the same boot barrier.',
    );
    expect(
      baselineHarnessPatch,
      contains('wait-for-application-barrier'),
      reason:
          'Current and milestone profiles must share the application barrier.',
    );
    expect(
      baselineHarnessPatch,
      contains('trap capture_profile_host_diagnostics EXIT'),
      reason: 'The milestone runner must capture the same crash evidence.',
    );
    expect(
      baselineHarnessPatch,
      contains(
        'diff --git a/android/app/src/profile/AndroidManifest.xml '
        'b/android/app/src/profile/AndroidManifest.xml',
      ),
      reason:
          'The milestone profile APK must declare its VM-service network '
          'permission.',
    );
    expect(
      baselineHarnessPatch,
      contains(
        '<uses-permission android:name="android.permission.INTERNET" />',
      ),
      reason:
          'Without INTERNET permission flutter drive cannot connect to the '
          'milestone profile VM service.',
    );
    expect(
      baselineHarnessPatch,
      contains(
        'profile_run_timeout=(timeout --foreground --signal=TERM '
        '--kill-after=30s 15m)',
      ),
      reason: 'The milestone profile must share the bounded drive lifetime.',
    );
  });

  test('current dashboard profile workflow contract rejects diagnostic or trigger mutations', () {
    final workflow = _read(Directory.current, '.github/workflows/fluvi-core.yml');
    expect(_hasProfileContract(workflow, baseline: false), isTrue);
    final job = _workflowJob(workflow, 'run-dashboard-profile');
    final noDiagnosticGuard = workflow.replaceFirst(
      job,
      job.replaceFirst(
        r"!(github.event_name == 'workflow_dispatch' && inputs.native_diagnostic)",
        'true',
      ),
    );
    expect(_hasProfileContract(noDiagnosticGuard, baseline: false), isFalse);
    final noNormalTrigger = workflow.replaceFirst(
      job,
      job.replaceFirst("inputs.run_dashboard_profile", 'false'),
    );
    expect(_hasProfileContract(noNormalTrigger, baseline: false), isFalse);
  });

  test('baseline dashboard profile workflow contract remains independently guarded', () {
    final workflow = _read(Directory.current, '.github/workflows/fluvi-core.yml');
    expect(_hasProfileContract(workflow, baseline: true), isTrue);
    final job = _workflowJob(workflow, 'run-dashboard-profile-baseline');
    final noDiagnosticGuard = workflow.replaceFirst(
      job,
      job.replaceFirst(
        r"!(github.event_name == 'workflow_dispatch' && inputs.native_diagnostic)",
        'true',
      ),
    );
    expect(_hasProfileContract(noDiagnosticGuard, baseline: true), isFalse);
    final noManualTerm = workflow.replaceFirst(
      job,
      job.replaceFirst('inputs.run_baseline_profile', 'false'),
    );
    expect(_hasProfileContract(noManualTerm, baseline: true), isFalse);
  });
}

String _sources(Directory root, String relativePath) {
  final directory = Directory('${root.path}/$relativePath');
  return directory
      .listSync(recursive: true)
      .whereType<File>()
      .where((file) => file.path.endsWith('.dart'))
      .map((file) => file.readAsStringSync())
      .join('\n');
}

String _read(Directory root, String relativePath) =>
    File('${root.path}/$relativePath').readAsStringSync();

String _between(String source, String startMarker, String endMarker) {
  final start = source.indexOf(startMarker);
  final end = source.indexOf(endMarker, start);
  expect(start, isNonNegative, reason: 'Missing source marker: $startMarker');
  expect(end, greaterThan(start), reason: 'Missing source marker: $endMarker');
  return source.substring(start, end);
}

String _workflowJob(String workflow, String name) {
  final headers = RegExp('^  ${RegExp.escape(name)}:', multiLine: true)
      .allMatches(workflow)
      .toList();
  expect(headers, hasLength(1), reason: 'workflow must contain one $name job');
  final start = headers.single.start;
  final next = RegExp(r'^  [A-Za-z0-9_-]+:', multiLine: true)
      .firstMatch(workflow.substring(headers.single.end));
  final end = next == null ? workflow.length : headers.single.end + next.start;
  return workflow.substring(start, end);
}

bool _hasProfileContract(String workflow, {required bool baseline}) {
  final name = baseline ? 'run-dashboard-profile-baseline' : 'run-dashboard-profile';
  final headers = RegExp('^  ${RegExp.escape(name)}:', multiLine: true)
      .allMatches(workflow)
      .toList();
  if (headers.length != 1) return false;
  final job = _workflowJob(workflow, name);
  final condition = baseline
      ? r"if: ${{ !cancelled() && !(github.event_name == 'workflow_dispatch' && inputs.native_diagnostic) && inputs.run_baseline_profile && (inputs.dashboard_only || (needs.test-core.result == 'success' && needs.test-flutter.result == 'success')) }}"
      : r"if: ${{ !cancelled() && !(github.event_name == 'workflow_dispatch' && inputs.native_diagnostic) && (inputs.dashboard_only || (inputs.run_dashboard_profile && needs.test-core.result == 'success' && needs.test-flutter.result == 'success')) }}";
  final needs = baseline
      ? 'needs: [test-core, test-flutter]'
      : 'needs: [test-core, test-flutter]';
  return job.contains(condition) && job.contains(needs) && job.contains('runs-on: ubuntu-latest');
}
