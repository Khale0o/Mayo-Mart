import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

class RunnerAuthPage extends StatefulWidget {
  const RunnerAuthPage({
    required this.developmentEnabled,
    required this.onDevelopmentLogin,
    super.key,
  });
  final bool developmentEnabled;
  final Future<void> Function() onDevelopmentLogin;

  @override
  State<RunnerAuthPage> createState() => _RunnerAuthPageState();
}

class _RunnerAuthPageState extends State<RunnerAuthPage> {
  final phone = TextEditingController();
  final otp = TextEditingController();
  bool codeSent = false;
  bool loading = false;
  String? error;
  int seconds = 0;
  Timer? timer;

  @override
  void dispose() {
    timer?.cancel();
    phone.dispose();
    otp.dispose();
    super.dispose();
  }

  void send() {
    if (phone.text.trim().length < 10) {
      setState(() => error = 'اكتب رقم موبايل صحيح');
      return;
    }
    setState(() {
      codeSent = true;
      error = null;
      seconds = 60;
    });
    timer?.cancel();
    timer = Timer.periodic(const Duration(seconds: 1), (value) {
      if (!mounted || seconds <= 1) {
        value.cancel();
        if (mounted) setState(() => seconds = 0);
      } else {
        setState(() => seconds--);
      }
    });
  }

  Future<void> devLogin() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      await widget.onDevelopmentLogin();
    } catch (caught) {
      if (mounted) setState(() => error = apiErrorMessage(caught));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: AppColors.primary,
    body: SafeArea(
      child: LayoutBuilder(
        builder: (_, constraints) => SingleChildScrollView(
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          padding: const EdgeInsets.all(20),
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: constraints.maxHeight - 40),
            child: IntrinsicHeight(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'مايو ماركت',
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 30,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const Text(
                    'تطبيق المندوب',
                    style: TextStyle(color: Color(0xFFD6E3FF), fontSize: 18),
                  ),
                  const Spacer(),
                  Container(
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: AppColors.background,
                      borderRadius: BorderRadius.circular(24),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Icon(
                          codeSent
                              ? Icons.verified_user_outlined
                              : Icons.phone_android_outlined,
                          size: 56,
                          color: AppColors.accentDark,
                        ),
                        const SizedBox(height: 16),
                        Text(
                          codeSent ? 'اكتب كود التأكيد' : 'سجل كمندوب',
                          style: Theme.of(context).textTheme.headlineMedium,
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: 16),
                        Directionality(
                          textDirection: TextDirection.ltr,
                          child: TextField(
                            controller: codeSent ? otp : phone,
                            keyboardType: TextInputType.phone,
                            maxLength: codeSent ? 6 : null,
                            textAlign: TextAlign.left,
                            decoration: InputDecoration(
                              labelText: codeSent
                                  ? 'كود من 6 أرقام'
                                  : 'رقم الموبايل',
                              prefixText: codeSent ? null : '+20 ',
                              counterText: '',
                            ),
                          ),
                        ),
                        if (error != null)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            child: Text(
                              error!,
                              style: const TextStyle(color: AppColors.error),
                            ),
                          ),
                        MayoButton(
                          label: codeSent ? 'تأكيد الكود' : 'إرسال الكود',
                          onPressed: codeSent
                              ? () => setState(
                                  () => error =
                                      'تسجيل الدخول الحقيقي محتاج إعداد موفر OTP الخارجي.',
                                )
                              : send,
                        ),
                        if (codeSent)
                          TextButton(
                            onPressed: seconds == 0 ? send : null,
                            child: Text(
                              seconds == 0
                                  ? 'إعادة إرسال الكود'
                                  : 'إعادة الإرسال خلال $seconds ثانية',
                            ),
                          ),
                        if (widget.developmentEnabled) ...[
                          const Divider(height: 32),
                          const Text(
                            'أدوات التطوير المحلية فقط',
                            textAlign: TextAlign.center,
                            style: TextStyle(color: AppColors.muted),
                          ),
                          const SizedBox(height: 8),
                          MayoButton(
                            label: 'الدخول كمندوب',
                            loading: loading,
                            kind: MayoButtonKind.secondary,
                            onPressed: devLogin,
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

@Deprecated('Use RunnerAuthPage')
class RunnerLogin extends RunnerAuthPage {
  const RunnerLogin({
    required bool enabled,
    required Future<void> Function() onLogin,
    super.key,
  }) : super(developmentEnabled: enabled, onDevelopmentLogin: onLogin);
}
