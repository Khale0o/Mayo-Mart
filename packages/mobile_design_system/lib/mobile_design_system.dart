import 'package:flutter/material.dart';

abstract final class AppColors {
  static const background = Color(0xFFF7F7F4);
  static const surface = Color(0xFFFFFFFF);
  static const primary = Color(0xFF17324D);
  static const accent = Color(0xFFF4773A);
  static const text = Color(0xFF171A1F);
  static const muted = Color(0xFF66707A);
  static const border = Color(0xFFE5E3DD);
  static const success = Color(0xFF16855B);
  static const warning = Color(0xFFC27A14);
  static const error = Color(0xFFC53B3B);
}

ThemeData cityRunnerTheme() => ThemeData(
  useMaterial3: true,
  scaffoldBackgroundColor: AppColors.background,
  colorScheme: const ColorScheme.light(
    primary: AppColors.primary,
    secondary: AppColors.accent,
    surface: AppColors.surface,
    error: AppColors.error,
  ),
  fontFamily: 'Arial',
  textTheme: const TextTheme(
    headlineMedium: TextStyle(
      fontSize: 26,
      fontWeight: FontWeight.w800,
      color: AppColors.text,
    ),
    titleLarge: TextStyle(
      fontSize: 20,
      fontWeight: FontWeight.w700,
      color: AppColors.text,
    ),
    titleMedium: TextStyle(
      fontSize: 16,
      fontWeight: FontWeight.w700,
      color: AppColors.text,
    ),
    bodyLarge: TextStyle(fontSize: 16, height: 1.5, color: AppColors.text),
    bodyMedium: TextStyle(fontSize: 14, height: 1.5, color: AppColors.text),
  ),
  inputDecorationTheme: InputDecorationTheme(
    filled: true,
    fillColor: AppColors.surface,
    border: OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: const BorderSide(color: AppColors.border),
    ),
    enabledBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: const BorderSide(color: AppColors.border),
    ),
  ),
  cardTheme: CardThemeData(
    color: AppColors.surface,
    elevation: 0,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(16),
      side: const BorderSide(color: AppColors.border),
    ),
  ),
  filledButtonTheme: FilledButtonThemeData(
    style: FilledButton.styleFrom(
      backgroundColor: AppColors.accent,
      foregroundColor: Colors.white,
      minimumSize: const Size(48, 52),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
    ),
  ),
);

class AppPage extends StatelessWidget {
  const AppPage({required this.child, this.title, this.actions, super.key});
  final Widget child;
  final String? title;
  final List<Widget>? actions;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: title == null
        ? null
        : AppBar(title: Text(title!), actions: actions),
    body: SafeArea(child: child),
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
      ...action == null ? const <Widget>[] : <Widget>[action!],
    ],
  );
}

class StatusChip extends StatelessWidget {
  const StatusChip(this.label, {this.color = AppColors.warning, super.key});
  final String label;
  final Color color;
  @override
  Widget build(BuildContext context) => AnimatedContainer(
    duration: const Duration(milliseconds: 180),
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
    decoration: BoxDecoration(
      color: color.withValues(alpha: .1),
      borderRadius: BorderRadius.circular(20),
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
    super.key,
  });
  final String title;
  final String message;
  final Widget? action;
  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(32),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.route_outlined, size: 44, color: AppColors.muted),
          const SizedBox(height: 12),
          Text(
            title,
            style: Theme.of(context).textTheme.titleLarge,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 6),
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.muted),
          ),
          if (action != null) ...[const SizedBox(height: 16), action!],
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
    action: OutlinedButton.icon(
      onPressed: onRetry,
      icon: const Icon(Icons.refresh),
      label: const Text('حاول تاني'),
    ),
  );
}

class LoadingList extends StatelessWidget {
  const LoadingList({super.key});
  @override
  Widget build(BuildContext context) => ListView.builder(
    padding: const EdgeInsets.all(16),
    itemCount: 4,
    itemBuilder: (_, index) => TweenAnimationBuilder<double>(
      tween: Tween(begin: .35, end: .75),
      duration: Duration(milliseconds: 700 + index * 80),
      builder: (context, opacity, child) => Container(
        height: 88,
        margin: const EdgeInsets.only(bottom: 12),
        decoration: BoxDecoration(
          color: AppColors.border.withValues(alpha: opacity),
          borderRadius: BorderRadius.circular(16),
        ),
      ),
    ),
  );
}

class BrandedSplash extends StatelessWidget {
  const BrandedSplash({required this.subtitle, super.key});
  final String subtitle;
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: AppColors.primary,
    body: SafeArea(
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 76,
              height: 76,
              decoration: BoxDecoration(
                color: AppColors.accent,
                borderRadius: BorderRadius.circular(22),
              ),
              child: const Icon(
                Icons.route_rounded,
                color: Colors.white,
                size: 42,
              ),
            ),
            const SizedBox(height: 18),
            const Text(
              'مشاوير',
              style: TextStyle(
                color: Colors.white,
                fontSize: 30,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              subtitle,
              style: const TextStyle(color: Color(0xFFD9E2EA), fontSize: 15),
            ),
          ],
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
            alignment: Alignment.centerLeft,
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
                return Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 30),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Container(
                        width: 112,
                        height: 112,
                        decoration: BoxDecoration(
                          color: AppColors.accent.withValues(alpha: .1),
                          borderRadius: BorderRadius.circular(30),
                        ),
                        child: Icon(
                          item.icon,
                          size: 54,
                          color: AppColors.accent,
                        ),
                      ),
                      const SizedBox(height: 30),
                      Text(
                        item.title,
                        style: Theme.of(context).textTheme.headlineMedium,
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 12),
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
                duration: const Duration(milliseconds: 180),
                width: dot == index ? 24 : 8,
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
            child: FilledButton(
              onPressed: () async {
                if (index == widget.items.length - 1) {
                  await widget.onComplete();
                } else {
                  await controller.nextPage(
                    duration: const Duration(milliseconds: 260),
                    curve: Curves.easeOutCubic,
                  );
                }
              },
              child: Text(
                index == widget.items.length - 1 ? 'ابدأ دلوقتي' : 'التالي',
              ),
            ),
          ),
        ],
      ),
    ),
  );
}
