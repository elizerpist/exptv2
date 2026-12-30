import 'dart:convert';
import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';

/// One exported combination. Pass [field] to the existing Fluvi shader host.
/// The vector layer only needs the parsed paths and the normalized clock.
class FluviLineScene {
  FluviLineScene._(this.name, this.viewBox, this.period, this.initialPhase,
      this.moving, this.field, this._paths);

  final String name;
  final Size viewBox;
  final Duration period;
  final double initialPhase;
  final bool moving;
  final Map<String, dynamic> field;
  final List<_Curve> _paths;

  factory FluviLineScene.fromJson(String source) {
    final doc = jsonDecode(source) as Map<String, dynamic>;
    if (doc['version'] != 1) {
      throw const FormatException('Unknown Fluvi header scene version');
    }
    final lines = doc['lines'] as Map<String, dynamic>;
    final size = _numbers(lines['size']);
    final period = (lines['period'] as num).toDouble();
    if (size.length != 2 || size.any((n) => n <= 0) || period <= 0) {
      throw const FormatException('Invalid scene size or period');
    }
    final gradients = lines['gradients'] as Map<String, dynamic>;
    final paths = [
      for (final path in lines['paths'] as List)
        _Curve.fromJson(path, gradients[path['ink']])
    ];
    return FluviLineScene._(
      lines['shape'],
      Size(size[0], size[1]),
      Duration(microseconds: (period * Duration.microsecondsPerSecond).round()),
      (lines['phase'] as num).toDouble(),
      lines['moving'] == true &&
          paths.isNotEmpty &&
          lines['options']['amount'] != 0,
      doc['field'],
      paths,
    );
  }

  /// Draw into a header-sized canvas, using the same viewBox as the SVG.
  /// [phase] ranges from 0 to 1, with identical positions at both ends.
  void paint(Canvas canvas, Size size, double phase) {
    if (size.isEmpty) return;
    final angle = phase * 2 * math.pi;
    final s = math.sin(angle), c = math.cos(angle);
    canvas.save();
    canvas.clipRect(Offset.zero & size);
    canvas.scale(size.width / viewBox.width, size.height / viewBox.height);
    for (final curve in _paths) {
      curve.draw(canvas, s, c);
    }
    canvas.restore();
  }
}

List<double> _numbers(List values) =>
    values.map((n) => (n as num).toDouble()).toList(growable: false);

class _Curve {
  _Curve(this.points, this.paint, this.filled);

  final List<List<double>> points;
  final Paint paint;
  final bool filled;

  factory _Curve.fromJson(
      Map<String, dynamic> path, Map<String, dynamic> gradient) {
    final points =
        (path['points'] as List).map(_numbersFromPoint).toList(growable: false);
    if (points.length < 4 || (points.length - 1) % 3 != 0) {
      throw const FormatException('Cubic curve expected');
    }
    final axis = _numbers(gradient['axis']);
    final alphas = _numbers(gradient['alphas']);
    final colors = gradient['colors'] as List;
    final opacity = (path['opacity'] as num).toDouble();
    final width = (path['width'] as num).toDouble();
    final paint = Paint()
      ..style = width == 0 ? PaintingStyle.fill : PaintingStyle.stroke
      ..strokeJoin = StrokeJoin.round
      ..strokeCap = StrokeCap.round
      ..strokeWidth = width
      ..shader = ui.Gradient.linear(
        Offset(axis[0], axis[1]),
        Offset(axis[2], axis[3]),
        [
          for (int i = 0; i < colors.length; i++)
            Color(int.parse((colors[i] as String).substring(1), radix: 16))
                .withAlpha((255 * alphas[i] * opacity).round()),
        ],
        _numbers(gradient['stops']),
      );
    return _Curve(points, paint, width == 0);
  }

  static List<double> _numbersFromPoint(dynamic values) {
    final p = _numbers(values as List);
    if (p.length != 6)
      throw const FormatException('Invalid motion coefficients');
    return p;
  }

  void draw(Canvas canvas, double s, double c) {
    double x(int i) {
      final p = points[i];
      return p[0] + s * p[2] + c * p[4];
    }

    double y(int i) {
      final p = points[i];
      return p[1] + s * p[3] + c * p[5];
    }

    final path = Path()..moveTo(x(0), y(0));
    for (int i = 1; i < points.length; i += 3) {
      path.cubicTo(x(i), y(i), x(i + 1), y(i + 1), x(i + 2), y(i + 2));
    }
    if (filled) path.close();
    canvas.drawPath(path, paint);
  }
}

/// For an existing Fluvi clock, supply an animation in normalized cycles.
class FluviLinePainter extends CustomPainter {
  FluviLinePainter(this.scene, this.phase) : super(repaint: phase);
  final FluviLineScene scene;
  final Animation<double> phase;

  @override
  void paint(Canvas canvas, Size size) =>
      scene.paint(canvas, size, phase.value);

  @override
  bool shouldRepaint(FluviLinePainter oldDelegate) =>
      oldDelegate.scene != scene || oldDelegate.phase != phase;
}

/// Place above the material shader and below the numbers and the chart.
class FluviLineOverlay extends StatefulWidget {
  const FluviLineOverlay({super.key, required this.scene, this.paused = false});

  final FluviLineScene scene;
  final bool paused;

  @override
  State<FluviLineOverlay> createState() => _FluviLineOverlayState();
}

class _FluviLineOverlayState extends State<FluviLineOverlay>
    with SingleTickerProviderStateMixin {
  late final AnimationController _clock = AnimationController(
    vsync: this,
    duration: widget.scene.period,
    value: widget.scene.initialPhase,
  );
  bool _reduceMotion = false;

  void _sync() {
    final play = widget.scene.moving && !widget.paused && !_reduceMotion;
    if (play && !_clock.isAnimating) _clock.repeat();
    if (!play && _clock.isAnimating) _clock.stop();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _reduceMotion = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    _sync();
  }

  @override
  void didUpdateWidget(FluviLineOverlay oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.scene != widget.scene) {
      _clock.stop();
      _clock.duration = widget.scene.period;
      _clock.value = widget.scene.initialPhase;
    }
    _sync();
  }

  @override
  void dispose() {
    _clock.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => IgnorePointer(
        child: RepaintBoundary(
          child: CustomPaint(
            painter: FluviLinePainter(widget.scene, _clock),
            child: const SizedBox.expand(),
          ),
        ),
      );
}
