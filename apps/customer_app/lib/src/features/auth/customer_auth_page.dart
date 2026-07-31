import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

class CustomerAuthPage extends StatefulWidget {
  const CustomerAuthPage({
    required this.developmentEnabled,
    required this.onDevelopmentLogin,
    super.key,
  });
  final bool developmentEnabled;
  final Future<void> Function() onDevelopmentLogin;

  @override
  State<CustomerAuthPage> createState() => _CustomerAuthPageState();
}

class _CustomerAuthPageState extends State<CustomerAuthPage> {
  final phone = TextEditingController();
  final otp = TextEditingController();
  bool codeSent = false;
  bool loading = false;
  String? error;
  int resendSeconds = 0;
  Timer? timer;

  @override
  void dispose() {
    timer?.cancel();
    phone.dispose();
    otp.dispose();
    super.dispose();
  }

  void _sendCode() {
    if (phone.text.trim().length < 10) {
      setState(() => error = 'اكتب رقم موبايل صحيح');
      return;
    }
    setState(() {
      codeSent = true;
      error = null;
      resendSeconds = 60;
    });
    timer?.cancel();
    timer = Timer.periodic(const Duration(seconds: 1), (value) {
      if (!mounted || resendSeconds <= 1) {
        value.cancel();
        if (mounted) setState(() => resendSeconds = 0);
      } else {
        setState(() => resendSeconds--);
      }
    });
  }

  void _verifyProductionCode() => setState(
    () => error =
        'تسجيل الدخول الحقيقي محتاج إعداد موفر OTP الخارجي. استخدم دخول التطوير محلياً.',
  );

  Future<void> _developmentLogin() async {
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
        builder: (context, constraints) => SingleChildScrollView(
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          padding: const EdgeInsets.all(AppSpacing.side),
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: constraints.maxHeight - 40),
            child: IntrinsicHeight(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const SizedBox(height: 24),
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
                    codeSent ? 'اكتب كود التأكيد' : 'كل مشاويرك في طلب واحد',
                    style: const TextStyle(
                      color: Color(0xFFD6E3FF),
                      fontSize: 18,
                    ),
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
                              ? Icons.phonelink_lock_outlined
                              : Icons.phone_android_outlined,
                          size: 52,
                          color: AppColors.accentDark,
                        ),
                        const SizedBox(height: 20),
                        Text(
                          codeSent ? 'اكتب كود التأكيد' : 'سجل برقم موبايلك',
                          style: Theme.of(context).textTheme.headlineMedium,
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: 16),
                        if (!codeSent)
                          Directionality(
                            textDirection: TextDirection.ltr,
                            child: TextField(
                              controller: phone,
                              keyboardType: TextInputType.phone,
                              textAlign: TextAlign.left,
                              autofillHints: const [
                                AutofillHints.telephoneNumber,
                              ],
                              decoration: const InputDecoration(
                                labelText: 'رقم الموبايل',
                                prefixText: '+20 ',
                              ),
                            ),
                          )
                        else ...[
                          Directionality(
                            textDirection: TextDirection.ltr,
                            child: TextField(
                              controller: otp,
                              keyboardType: TextInputType.number,
                              maxLength: 6,
                              textAlign: TextAlign.center,
                              autofillHints: const [AutofillHints.oneTimeCode],
                              decoration: const InputDecoration(
                                labelText: 'كود من 6 أرقام',
                                counterText: '',
                              ),
                            ),
                          ),
                          Align(
                            alignment: AlignmentDirectional.centerStart,
                            child: TextButton(
                              onPressed: () => setState(() {
                                codeSent = false;
                                otp.clear();
                              }),
                              child: const Text('تغيير الرقم'),
                            ),
                          ),
                        ],
                        if (error != null)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: Text(
                              error!,
                              style: const TextStyle(color: AppColors.error),
                            ),
                          ),
                        MayoButton(
                          label: codeSent ? 'تأكيد الكود' : 'إرسال الكود',
                          onPressed: codeSent
                              ? _verifyProductionCode
                              : _sendCode,
                        ),
                        if (codeSent)
                          TextButton(
                            onPressed: resendSeconds == 0 ? _sendCode : null,
                            child: Text(
                              resendSeconds == 0
                                  ? 'إعادة إرسال الكود'
                                  : 'إعادة الإرسال خلال $resendSeconds ثانية',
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
                            label: 'الدخول كعميل',
                            loading: loading,
                            kind: MayoButtonKind.secondary,
                            onPressed: _developmentLogin,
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

@Deprecated('Use CustomerAuthPage')
class DevLogin extends CustomerAuthPage {
  const DevLogin({
    required bool enabled,
    required Future<void> Function() onLogin,
    super.key,
  }) : super(developmentEnabled: enabled, onDevelopmentLogin: onLogin);
}
