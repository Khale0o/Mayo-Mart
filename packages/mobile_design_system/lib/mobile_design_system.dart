import 'package:flutter/material.dart';

abstract final class AppColors {
  static const background = Color(0xFFFBF9FB);
  static const surface = Color(0xFFFFFFFF);
  static const primary = Color(0xFF000D23);
  static const primaryContainer = Color(0xFF10233F);
  static const accent = Color(0xFFFF7A1B);
  static const accentDark = Color(0xFF9C4500);
  static const text = Color(0xFF1B1B1E);
  static const muted = Color(0xFF75777E);
  static const border = Color(0xFFC5C6CE);
  static const success = Color(0xFF009D73);
  static const warning = Color(0xFFFF7A1B);
  static const error = Color(0xFFBA1A1A);
}

abstract final class AppSpacing {
  static const xxs = 4.0;
  static const xs = 8.0;
  static const sm = 12.0;
  static const md = 16.0;
  static const side = 20.0;
  static const lg = 24.0;
  static const xl = 32.0;
}

abstract final class AppMotion {
  static const fast = Duration(milliseconds: 140);
  static const standard = Duration(milliseconds: 220);
  static const emphasized = Duration(milliseconds: 360);
  static const standardCurve = Curves.easeOutCubic;
  static const exitCurve = Curves.easeInCubic;

  static Duration duration(BuildContext context, Duration value) =>
      MediaQuery.maybeOf(context)?.disableAnimations ?? false
      ? Duration.zero
      : value;
}

ThemeData mayoMarketTheme() {
  const radius = BorderRadius.all(Radius.circular(12));
  return ThemeData(
    useMaterial3: true,
    scaffoldBackgroundColor: AppColors.background,
    colorScheme: const ColorScheme.light(
      primary: AppColors.primary,
      onPrimary: Colors.white,
      primaryContainer: AppColors.primaryContainer,
      secondary: AppColors.accent,
      onSecondary: Colors.white,
      tertiary: AppColors.success,
      surface: AppColors.surface,
      error: AppColors.error,
      outline: AppColors.muted,
      outlineVariant: AppColors.border,
    ),
    // Cairo is not bundled locally; Flutter uses the platform Arabic fallback.
    fontFamilyFallback: const ['Cairo', 'Noto Sans Arabic', 'Arial'],
    textTheme: const TextTheme(
      displaySmall: TextStyle(
        fontSize: 32,
        height: 1.35,
        fontWeight: FontWeight.w800,
        color: AppColors.text,
      ),
      headlineMedium: TextStyle(
        fontSize: 24,
        height: 1.35,
        fontWeight: FontWeight.w800,
        color: AppColors.text,
      ),
      titleLarge: TextStyle(
        fontSize: 20,
        height: 1.4,
        fontWeight: FontWeight.w700,
        color: AppColors.text,
      ),
      titleMedium: TextStyle(
        fontSize: 16,
        height: 1.45,
        fontWeight: FontWeight.w700,
        color: AppColors.text,
      ),
      bodyLarge: TextStyle(fontSize: 16, height: 1.55, color: AppColors.text),
      bodyMedium: TextStyle(fontSize: 14, height: 1.5, color: AppColors.text),
      labelLarge: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: AppColors.background,
      foregroundColor: AppColors.primary,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        color: AppColors.primary,
        fontSize: 20,
        fontWeight: FontWeight.w800,
      ),
    ),
    inputDecorationTheme: const InputDecorationTheme(
      filled: true,
      fillColor: AppColors.surface,
      border: OutlineInputBorder(borderRadius: radius),
      enabledBorder: OutlineInputBorder(
        borderRadius: radius,
        borderSide: BorderSide(color: AppColors.border),
      ),
      contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 16),
    ),
    cardTheme: CardThemeData(
      color: AppColors.surface,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: AppColors.accent,
        foregroundColor: Colors.white,
        disabledBackgroundColor: AppColors.border,
        minimumSize: const Size(48, 56),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: AppColors.primary,
        minimumSize: const Size(48, 56),
        side: const BorderSide(color: AppColors.primary, width: 1.5),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
      ),
    ),
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: {
        TargetPlatform.android: _RtlPageTransitionsBuilder(),
        TargetPlatform.iOS: _RtlPageTransitionsBuilder(),
        TargetPlatform.windows: _RtlPageTransitionsBuilder(),
        TargetPlatform.macOS: _RtlPageTransitionsBuilder(),
        TargetPlatform.linux: _RtlPageTransitionsBuilder(),
      },
    ),
  );
}

ThemeData cityRunnerTheme() => mayoMarketTheme();

class _RtlPageTransitionsBuilder extends PageTransitionsBuilder {
  const _RtlPageTransitionsBuilder();

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    if (animation.status == AnimationStatus.completed) return child;
    final reduce = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    if (reduce) return FadeTransition(opacity: animation, child: child);
    return FadeTransition(
      opacity: CurvedAnimation(
        parent: animation,
        curve: AppMotion.standardCurve,
      ),
      child: SlideTransition(
        position: Tween(begin: const Offset(-.06, 0), end: Offset.zero).animate(
          CurvedAnimation(parent: animation, curve: AppMotion.standardCurve),
        ),
        child: child,
      ),
    );
  }
}

class MayoAppBar extends StatelessWidget implements PreferredSizeWidget {
  const MayoAppBar({this.title = 'مايو ماركت', this.actions, super.key});
  final String title;
  final List<Widget>? actions;

  @override
  Size get preferredSize => const Size.fromHeight(kToolbarHeight);

  @override
  Widget build(BuildContext context) =>
      AppBar(title: Text(title), actions: actions);
}

class AppPage extends StatelessWidget {
  const AppPage({
    required this.child,
    this.title,
    this.actions,
    this.bottomNavigationBar,
    this.resizeToAvoidBottomInset = true,
    super.key,
  });
  final Widget child;
  final String? title;
  final List<Widget>? actions;
  final Widget? bottomNavigationBar;
  final bool resizeToAvoidBottomInset;

  @override
  Widget build(BuildContext context) => Scaffold(
    resizeToAvoidBottomInset: resizeToAvoidBottomInset,
    appBar: title == null ? null : MayoAppBar(title: title!, actions: actions),
    body: SafeArea(child: child),
    bottomNavigationBar: bottomNavigationBar,
  );
}

enum MayoButtonKind { primary, secondary, ghost, destructive }

class MayoButton extends StatefulWidget {
  const MayoButton({
    required this.label,
    required this.onPressed,
    this.icon,
    this.loading = false,
    this.kind = MayoButtonKind.primary,
    this.expand = true,
    super.key,
  });
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool loading;
  final MayoButtonKind kind;
  final bool expand;

  @override
  State<MayoButton> createState() => _MayoButtonState();
}

class _MayoButtonState extends State<MayoButton> {
  bool pressed = false;

  @override
  Widget build(BuildContext context) {
    final callback = widget.loading ? null : widget.onPressed;
    final child = AnimatedSwitcher(
      duration: AppMotion.duration(context, AppMotion.fast),
      child: widget.loading
          ? const SizedBox(
              key: ValueKey('loading'),
              width: 22,
              height: 22,
              child: CircularProgressIndicator(strokeWidth: 2.5),
            )
          : Row(
              key: const ValueKey('label'),
              mainAxisSize: MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                if (widget.icon != null) ...[
                  Icon(widget.icon),
                  const SizedBox(width: 8),
                ],
                Flexible(child: Text(widget.label)),
              ],
            ),
    );
    final button = switch (widget.kind) {
      MayoButtonKind.primary => FilledButton(onPressed: callback, child: child),
      MayoButtonKind.secondary => OutlinedButton(
        onPressed: callback,
        child: child,
      ),
      MayoButtonKind.ghost => TextButton(onPressed: callback, child: child),
      MayoButtonKind.destructive => FilledButton(
        style: FilledButton.styleFrom(backgroundColor: AppColors.error),
        onPressed: callback,
        child: child,
      ),
    };
    return Listener(
      onPointerDown: (_) => setState(() => pressed = true),
      onPointerUp: (_) => setState(() => pressed = false),
      onPointerCancel: (_) => setState(() => pressed = false),
      child: AnimatedScale(
        scale: pressed ? .98 : 1,
        duration: AppMotion.duration(context, AppMotion.fast),
        child: widget.expand
            ? SizedBox(width: double.infinity, child: button)
            : button,
      ),
    );
  }
}

class MayoBottomNavigation extends StatelessWidget {
  const MayoBottomNavigation({
    required this.index,
    required this.onChanged,
    required this.destinations,
    super.key,
  });
  final int index;
  final ValueChanged<int> onChanged;
  final List<NavigationDestination> destinations;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(
      color: Colors.white,
      boxShadow: [
        BoxShadow(
          color: Color(0x14000D23),
          blurRadius: 20,
          offset: Offset(0, -4),
        ),
      ],
    ),
    child: SafeArea(
      top: false,
      child: NavigationBar(
        height: 72,
        selectedIndex: index,
        onDestinationSelected: onChanged,
        indicatorColor: AppColors.accent.withValues(alpha: .12),
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        destinations: destinations,
      ),
    ),
  );
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.title, {this.action, super.key});
  final String title;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: Text(title, style: Theme.of(context).textTheme.titleLarge),
      ),
      ?action,
    ],
  );
}

class StatusChip extends StatelessWidget {
  const StatusChip(this.label, {this.color = AppColors.warning, super.key});
  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) => AnimatedContainer(
    duration: AppMotion.duration(context, AppMotion.standard),
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
    decoration: BoxDecoration(
      color: color.withValues(alpha: .1),
      borderRadius: BorderRadius.circular(999),
    ),
    child: Text(
      label,
      style: TextStyle(color: color, fontWeight: FontWeight.w700),
    ),
  );
}

class EmptyPanel extends StatelessWidget {
  const EmptyPanel({
    required this.title,
    required this.message,
    this.action,
    this.icon = Icons.route_outlined,
    super.key,
  });
  final String title;
  final String message;
  final Widget? action;
  final IconData icon;

  @override
  Widget build(BuildContext context) => Center(
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(32),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 48, color: AppColors.muted),
          const SizedBox(height: 16),
          Text(
            title,
            style: Theme.of(context).textTheme.titleLarge,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 8),
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.muted),
          ),
          if (action != null) ...[const SizedBox(height: 20), action!],
        ],
      ),
    ),
  );
}

class ErrorPanel extends StatelessWidget {
  const ErrorPanel({required this.message, required this.onRetry, super.key});
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => EmptyPanel(
    title: 'مش قادرين نكمل',
    message: message,
    icon: Icons.cloud_off_outlined,
    action: MayoButton(
      label: 'حاول تاني',
      icon: Icons.refresh,
      kind: MayoButtonKind.secondary,
      expand: false,
      onPressed: onRetry,
    ),
  );
}

class LoadingList extends StatelessWidget {
  const LoadingList({this.count = 4, super.key});
  final int count;

  @override
  Widget build(BuildContext context) {
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    return ListView.builder(
      padding: const EdgeInsets.all(AppSpacing.side),
      itemCount: count,
      itemBuilder: (_, index) => TweenAnimationBuilder<double>(
        tween: Tween(begin: .35, end: reduced ? .55 : .75),
        duration: reduced
            ? Duration.zero
            : Duration(milliseconds: 650 + index * 70),
        builder: (context, opacity, child) => Container(
          height: 96,
          margin: const EdgeInsets.only(bottom: 12),
          decoration: BoxDecoration(
            color: AppColors.border.withValues(alpha: opacity),
            borderRadius: BorderRadius.circular(16),
          ),
        ),
      ),
    );
  }
}

class ConnectionBanner extends StatelessWidget {
  const ConnectionBanner({
    required this.label,
    this.connected = true,
    this.onRetry,
    super.key,
  });
  final String label;
  final bool connected;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => AnimatedContainer(
    duration: AppMotion.duration(context, AppMotion.standard),
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
    decoration: BoxDecoration(
      color: (connected ? AppColors.success : AppColors.warning).withValues(
        alpha: .1,
      ),
      borderRadius: BorderRadius.circular(16),
    ),
    child: Row(
      children: [
        Icon(
          connected ? Icons.cloud_done_outlined : Icons.cloud_off_outlined,
          color: connected ? AppColors.success : AppColors.warning,
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Text(
            label,
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
        ),
        if (onRetry != null)
          IconButton(
            onPressed: onRetry,
            icon: const Icon(Icons.refresh),
            tooltip: 'إعادة المحاولة',
          ),
      ],
    ),
  );
}

class TechnicalText extends StatelessWidget {
  const TechnicalText(this.value, {this.style, this.textAlign, super.key});
  final String value;
  final TextStyle? style;
  final TextAlign? textAlign;

  @override
  Widget build(BuildContext context) => Directionality(
    textDirection: TextDirection.ltr,
    child: Text(value, style: style, textAlign: textAlign),
  );
}

class TimelineStop {
  const TimelineStop({
    required this.sequence,
    required this.title,
    required this.status,
    this.subtitle,
  });
  final int sequence;
  final String title;
  final String status;
  final String? subtitle;
}

class StopTimeline extends StatelessWidget {
  const StopTimeline({required this.stops, super.key});
  final List<TimelineStop> stops;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      for (var i = 0; i < stops.length; i++)
        _TimelineRow(stop: stops[i], last: i == stops.length - 1),
    ],
  );
}

class _TimelineRow extends StatelessWidget {
  const _TimelineRow({required this.stop, required this.last});
  final TimelineStop stop;
  final bool last;

  @override
  Widget build(BuildContext context) {
    final completed = stop.status == 'COMPLETED';
    final active = stop.status == 'ARRIVED';
    final color = completed
        ? AppColors.success
        : active
        ? AppColors.accent
        : AppColors.primary;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 40,
          child: Column(
            children: [
              AnimatedContainer(
                duration: AppMotion.duration(context, AppMotion.standard),
                width: 32,
                height: 32,
                decoration: BoxDecoration(
                  color: completed || active ? color : Colors.white,
                  shape: BoxShape.circle,
                  border: Border.all(color: color, width: 2),
                ),
                child: AnimatedSwitcher(
                  duration: AppMotion.duration(context, AppMotion.fast),
                  child: completed
                      ? const Icon(
                          Icons.check,
                          key: ValueKey('done'),
                          size: 18,
                          color: Colors.white,
                        )
                      : Center(
                          key: const ValueKey('number'),
                          child: Text(
                            '${stop.sequence}',
                            style: TextStyle(
                              color: active ? Colors.white : color,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                ),
              ),
              if (!last)
                Container(
                  width: 2,
                  height: 50,
                  color: completed ? AppColors.success : AppColors.border,
                ),
            ],
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Padding(
            padding: const EdgeInsets.only(bottom: 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  stop.title,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                if (stop.subtitle != null)
                  Text(
                    stop.subtitle!,
                    style: const TextStyle(color: AppColors.muted),
                  ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class BrandedSplash extends StatefulWidget {
  const BrandedSplash({required this.subtitle, super.key});
  final String subtitle;

  @override
  State<BrandedSplash> createState() => _BrandedSplashState();
}

class _BrandedSplashState extends State<BrandedSplash> {
  bool visible = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() => visible = true);
    });
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: AppColors.primaryContainer,
    body: SafeArea(
      child: Center(
        child: AnimatedScale(
          scale: visible ? 1 : .92,
          duration: AppMotion.duration(context, AppMotion.emphasized),
          curve: AppMotion.standardCurve,
          child: AnimatedOpacity(
            opacity: visible ? 1 : 0,
            duration: AppMotion.duration(context, AppMotion.emphasized),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 88,
                  height: 88,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(24),
                  ),
                  child: const Icon(
                    Icons.route_rounded,
                    color: AppColors.accent,
                    size: 48,
                  ),
                ),
                const SizedBox(height: 20),
                const Text(
                  'مايو ماركت',
                  style: TextStyle(
                    color: Colors.white,
                    fontSize: 30,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  widget.subtitle,
                  style: const TextStyle(
                    color: Color(0xFFD6E3FF),
                    fontSize: 16,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

class OnboardingItem {
  const OnboardingItem({
    required this.icon,
    required this.title,
    required this.message,
  });
  final IconData icon;
  final String title;
  final String message;
}

class OnboardingFlow extends StatefulWidget {
  const OnboardingFlow({
    required this.items,
    required this.onComplete,
    super.key,
  });
  final List<OnboardingItem> items;
  final Future<void> Function() onComplete;

  @override
  State<OnboardingFlow> createState() => _OnboardingFlowState();
}

class _OnboardingFlowState extends State<OnboardingFlow> {
  final controller = PageController();
  int index = 0;

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          Align(
            alignment: AlignmentDirectional.centerEnd,
            child: TextButton(
              onPressed: widget.onComplete,
              child: const Text('تخطي'),
            ),
          ),
          Expanded(
            child: PageView.builder(
              controller: controller,
              itemCount: widget.items.length,
              onPageChanged: (value) => setState(() => index = value),
              itemBuilder: (_, itemIndex) {
                final item = widget.items[itemIndex];
                return SingleChildScrollView(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 30,
                    vertical: 16,
                  ),
                  child: Column(
                    children: [
                      const SizedBox(height: 28),
                      TweenAnimationBuilder<double>(
                        tween: Tween(begin: 0, end: 1),
                        duration: AppMotion.duration(
                          context,
                          AppMotion.emphasized,
                        ),
                        builder: (_, value, child) => Transform.translate(
                          offset: Offset((itemIndex - index) * 12 * value, 0),
                          child: child,
                        ),
                        child: Container(
                          width: 150,
                          height: 150,
                          decoration: BoxDecoration(
                            color: AppColors.accent.withValues(alpha: .1),
                            borderRadius: BorderRadius.circular(42),
                          ),
                          child: Icon(
                            item.icon,
                            size: 68,
                            color: AppColors.accent,
                          ),
                        ),
                      ),
                      const SizedBox(height: 38),
                      Text(
                        item.title,
                        style: Theme.of(context).textTheme.headlineMedium,
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 14),
                      Text(
                        item.message,
                        style: const TextStyle(
                          color: AppColors.muted,
                          fontSize: 16,
                        ),
                        textAlign: TextAlign.center,
                      ),
                    ],
                  ),
                );
              },
            ),
          ),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: List.generate(
              widget.items.length,
              (dot) => AnimatedContainer(
                duration: AppMotion.duration(context, AppMotion.standard),
                width: dot == index ? 28 : 8,
                height: 8,
                margin: const EdgeInsets.symmetric(horizontal: 3),
                decoration: BoxDecoration(
                  color: dot == index ? AppColors.accent : AppColors.border,
                  borderRadius: BorderRadius.circular(8),
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(24),
            child: MayoButton(
              label: index == widget.items.length - 1
                  ? 'ابدأ دلوقتي'
                  : 'التالي',
              onPressed: () async {
                if (index == widget.items.length - 1) {
                  await widget.onComplete();
                } else {
                  await controller.nextPage(
                    duration: AppMotion.duration(context, AppMotion.standard),
                    curve: AppMotion.standardCurve,
                  );
                }
              },
            ),
          ),
        ],
      ),
    ),
  );
}
