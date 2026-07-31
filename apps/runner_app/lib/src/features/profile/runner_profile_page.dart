import 'package:flutter/material.dart';
import 'package:mobile_design_system/mobile_design_system.dart';
import 'package:runner_app/src/domain/runner_models.dart';
import 'package:runner_app/src/features/home/runner_home_controller.dart';

class RunnerProfilePage extends StatelessWidget {
  const RunnerProfilePage({
    required this.application,
    required this.controller,
    required this.onLogout,
    super.key,
  });
  final RunnerApplication application;
  final RunnerHomeController controller;
  final Future<void> Function() onLogout;

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'حسابي',
    child: ListenableBuilder(
      listenable: controller,
      builder: (context, child) => ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 100),
        children: [
          Card(
            child: ListTile(
              minVerticalPadding: 18,
              leading: const CircleAvatar(
                backgroundColor: AppColors.primary,
                foregroundColor: Colors.white,
                child: Icon(Icons.person),
              ),
              title: Text(
                application.fullName ?? 'المندوب',
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              subtitle: const Text('بيانات الحساب المعتمدة'),
              trailing: const StatusChip('معتمد', color: AppColors.success),
            ),
          ),
          const SizedBox(height: 12),
          Card(
            child: Column(
              children: [
                ListTile(
                  leading: const Icon(Icons.two_wheeler_outlined),
                  title: Text(application.vehicleType ?? 'المركبة'),
                  subtitle: Text(
                    application.plateNumber ?? 'رقم المركبة غير معروض',
                  ),
                  trailing: StatusChip(
                    application.vehicleStatus ?? 'جاهزة',
                    color: AppColors.success,
                  ),
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.toggle_on_outlined),
                  title: const Text('حالة الاستعداد'),
                  trailing: StatusChip(
                    controller.availability?.status ?? 'OFFLINE',
                    color: controller.online
                        ? AppColors.success
                        : AppColors.muted,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          const Card(
            child: Column(
              children: [
                ListTile(
                  leading: Icon(Icons.support_agent_outlined),
                  title: Text('الدعم'),
                  subtitle: Text('قريباً — مفيش محادثة مفعلة حالياً'),
                ),
                Divider(height: 1),
                ListTile(
                  leading: Icon(Icons.gavel_outlined),
                  title: Text('الشروط'),
                  subtitle: Text('صفحة معلومات غير تشغيلية'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          MayoButton(
            label: 'تسجيل الخروج',
            kind: MayoButtonKind.destructive,
            onPressed: onLogout,
          ),
        ],
      ),
    ),
  );
}
