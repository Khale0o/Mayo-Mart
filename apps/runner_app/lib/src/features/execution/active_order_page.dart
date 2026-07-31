import 'package:flutter/material.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';
import 'package:runner_app/src/data/runner_gateway.dart';
import 'package:runner_app/src/domain/runner_models.dart';
import 'package:runner_app/src/features/execution/runner_execution_controller.dart';
import 'package:runner_app/src/features/home/runner_home_controller.dart';

class ActiveOrderPage extends StatefulWidget {
  const ActiveOrderPage({
    required this.gateway,
    required this.controller,
    required this.onReleased,
    super.key,
  });
  final RunnerGateway gateway;
  final RunnerHomeController controller;
  final VoidCallback onReleased;

  @override
  State<ActiveOrderPage> createState() => _ActiveOrderPageState();
}

class _ActiveOrderPageState extends State<ActiveOrderPage> {
  late final execution = RunnerExecutionController(
    widget.gateway,
    widget.controller,
  )..load();

  @override
  void dispose() {
    execution.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'الطلب الحالي',
    child: ListenableBuilder(
      listenable: execution,
      builder: (context, child) {
        if (execution.loading && execution.assignment == null) {
          return const LoadingList();
        }
        if (execution.completed) {
          return _CompletionSuccess(
            message: execution.message ?? 'تم تنفيذ الطلب',
            onDone: widget.onReleased,
          );
        }
        final assignment = execution.assignment;
        if (assignment == null) {
          if (execution.error != null) {
            return ErrorPanel(
              message: apiErrorMessage(Exception(execution.error)),
              onRetry: execution.load,
            );
          }
          return EmptyPanel(
            title: 'مفيش طلب حالي',
            message:
                execution.message ?? 'لما تقبل عرض، تفاصيل التنفيذ هتظهر هنا.',
            icon: Icons.assignment_outlined,
            action: MayoButton(
              label: 'تحديث',
              icon: Icons.refresh,
              expand: false,
              kind: MayoButtonKind.secondary,
              onPressed: execution.load,
            ),
          );
        }
        return _AssignmentBody(execution: execution, assignment: assignment);
      },
    ),
  );
}

class _AssignmentBody extends StatelessWidget {
  const _AssignmentBody({required this.execution, required this.assignment});
  final RunnerExecutionController execution;
  final ActiveAssignment assignment;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      Expanded(
        child: RefreshIndicator(
          onRefresh: execution.load,
          child: ListView(
            key: const PageStorageKey('runner-active-order'),
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
            children: [
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  color: AppColors.primaryContainer,
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text(
                      'رقم الطلب',
                      style: TextStyle(color: Color(0xFFB5C7EB)),
                    ),
                    TechnicalText(
                      '#${assignment.orderId}',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            ArabicLabels.status(assignment.orderStatus),
                            style: const TextStyle(
                              color: Colors.white,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        StatusChip(
                          assignment.assignmentStatus == 'ACTIVE'
                              ? 'تكليف نشط'
                              : 'تم إغلاق التكليف',
                          color: assignment.assignmentStatus == 'ACTIVE'
                              ? AppColors.accent
                              : AppColors.success,
                        ),
                      ],
                    ),
                    Text(
                      'وقت التكليف: ${ArabicFormat.date(assignment.assignedAt)}',
                      style: const TextStyle(color: Color(0xFFB5C7EB)),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(18),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const SectionTitle('المحطات بالترتيب'),
                      const SizedBox(height: 16),
                      StopTimeline(
                        stops: assignment.stops
                            .map(
                              (stop) => TimelineStop(
                                sequence: stop.sequence,
                                title: stop.title,
                                status: stop.status,
                                subtitle:
                                    '${ArabicLabels.task(stop.taskType)} • ${ArabicLabels.stop(stop.status)}',
                              ),
                            )
                            .toList(),
                      ),
                    ],
                  ),
                ),
              ),
              if (assignment.currentStop != null) ...[
                const SizedBox(height: 16),
                _CurrentStop(stop: assignment.currentStop!),
              ],
              if (execution.message != null)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: ConnectionBanner(
                    label: execution.message!,
                    connected: true,
                  ),
                ),
              if (execution.error != null)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: ConnectionBanner(
                    label: apiErrorMessage(Exception(execution.error)),
                    connected: false,
                    onRetry: execution.load,
                  ),
                ),
              const SizedBox(height: 24),
            ],
          ),
        ),
      ),
      if (assignment.nextAction != RunnerNextAction.none)
        SafeArea(
          top: false,
          child: Container(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
            decoration: const BoxDecoration(
              color: Colors.white,
              boxShadow: [
                BoxShadow(
                  color: Color(0x14000D23),
                  blurRadius: 18,
                  offset: Offset(0, -4),
                ),
              ],
            ),
            child: MayoButton(
              key: ValueKey('runner-action-${assignment.nextAction.apiValue}'),
              label: assignment.nextAction.label,
              loading: execution.submitting,
              icon: switch (assignment.nextAction) {
                RunnerNextAction.startOrder => Icons.play_arrow,
                RunnerNextAction.arriveStop => Icons.location_on_outlined,
                RunnerNextAction.completeStop => Icons.check_circle_outline,
                RunnerNextAction.completeOrder => Icons.flag_outlined,
                RunnerNextAction.none => null,
              },
              onPressed: execution.performNext,
            ),
          ),
        ),
    ],
  );
}

class _CurrentStop extends StatelessWidget {
  const _CurrentStop({required this.stop});
  final RunnerStop stop;

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'المحطة الحالية',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
              ),
              StatusChip(
                ArabicLabels.stop(stop.status),
                color: stop.status == 'ARRIVED'
                    ? AppColors.accent
                    : AppColors.primary,
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(stop.title, style: const TextStyle(fontWeight: FontWeight.w800)),
          if (stop.formattedAddress?.isNotEmpty == true)
            Text(
              stop.formattedAddress!,
              style: const TextStyle(color: AppColors.muted),
            ),
          if (stop.contactName?.isNotEmpty == true)
            Text('التواصل مع: ${stop.contactName}'),
          if (stop.contactPhone?.isNotEmpty == true)
            Row(
              children: [
                const Text('الموبايل: '),
                Expanded(
                  child: TechnicalText(
                    stop.contactPhone!,
                    textAlign: TextAlign.right,
                  ),
                ),
              ],
            ),
          if (stop.instructions?.isNotEmpty == true) ...[
            const Divider(height: 24),
            const Text(
              'تعليمات المهمة',
              style: TextStyle(color: AppColors.muted),
            ),
            Text(stop.instructions!),
          ],
          if (stop.expectedPurchaseAmount != null) ...[
            const SizedBox(height: 12),
            Text(
              'مبلغ المشتريات المتوقع: ${ArabicFormat.money(stop.expectedPurchaseAmount)}',
            ),
          ],
          if (stop.arrivedAt != null)
            Text(
              'وقت الوصول: ${ArabicFormat.date(stop.arrivedAt!)}',
              style: const TextStyle(color: AppColors.muted),
            ),
          if (stop.completedAt != null)
            Text(
              'وقت الاكتمال: ${ArabicFormat.date(stop.completedAt!)}',
              style: const TextStyle(color: AppColors.muted),
            ),
        ],
      ),
    ),
  );
}

class _CompletionSuccess extends StatelessWidget {
  const _CompletionSuccess({required this.message, required this.onDone});
  final String message;
  final VoidCallback onDone;

  @override
  Widget build(BuildContext context) => Center(
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(32),
      child: TweenAnimationBuilder<double>(
        tween: Tween(begin: 0, end: 1),
        duration: AppMotion.duration(context, AppMotion.emphasized),
        curve: AppMotion.standardCurve,
        builder: (_, value, child) => Transform.scale(
          scale: .85 + .15 * value,
          child: Opacity(opacity: value, child: child),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.check_circle, size: 88, color: AppColors.success),
            const SizedBox(height: 20),
            Text(
              'الطلب اكتمل',
              style: Theme.of(context).textTheme.headlineMedium,
            ),
            const SizedBox(height: 8),
            Text(
              message,
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.muted),
            ),
            const SizedBox(height: 24),
            MayoButton(
              label: 'ارجع للرئيسية',
              expand: false,
              onPressed: onDone,
            ),
          ],
        ),
      ),
    ),
  );
}
