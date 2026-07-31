import 'package:api_client/api_client.dart';
import 'package:flutter/foundation.dart';
import 'package:runner_app/src/data/runner_gateway.dart';
import 'package:runner_app/src/domain/runner_models.dart';
import 'package:runner_app/src/features/home/runner_home_controller.dart';

class RunnerExecutionController extends ChangeNotifier {
  RunnerExecutionController(this.gateway, this.home) {
    assignment = home.activeOrder;
    home.addListener(_homeChanged);
  }
  final RunnerGateway gateway;
  final RunnerHomeController home;

  ActiveAssignment? assignment;
  bool loading = false;
  bool submitting = false;
  bool completed = false;
  String? message;
  String? error;
  bool _disposed = false;

  void _homeChanged() {
    if (_disposed || completed || home.activeOrder == null) {
      return;
    }
    assignment = home.activeOrder;
    _notify();
  }

  Future<void> load() async {
    if (loading) return;
    loading = true;
    _notify();
    try {
      assignment = await gateway.activeOrder();
      error = null;
      if (assignment?.completed == true) completed = true;
    } catch (caught) {
      error = caught.toString();
    } finally {
      loading = false;
      _notify();
    }
  }

  Future<void> performNext() async {
    final current = assignment;
    if (submitting ||
        current == null ||
        current.nextAction == RunnerNextAction.none) {
      return;
    }
    submitting = true;
    error = null;
    message = null;
    _notify();
    try {
      final updated = await gateway.perform(current);
      if (_disposed) return;
      assignment = updated;
      completed =
          updated?.completed == true ||
          current.nextAction == RunnerNextAction.completeOrder;
      if (completed) {
        message = 'تم إنهاء الطلب وإغلاق التكليف';
        await home.initialize();
      }
    } on ApiFailure catch (caught) {
      if (caught.status == 404) {
        assignment = null;
        completed = current.nextAction == RunnerNextAction.completeOrder;
        message = completed ? 'تم إنهاء الطلب ومفيش طلب حالي' : 'مفيش طلب حالي';
        await home.initialize();
      } else if (caught.status == 409) {
        assignment = await gateway.activeOrder();
        message = 'حالة الطلب اتغيرت، حدثنا الخطوة الحالية';
      } else {
        error = caught.toString();
      }
    } catch (caught) {
      error = caught.toString();
    } finally {
      submitting = false;
      _notify();
    }
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    home.removeListener(_homeChanged);
    super.dispose();
  }
}
