import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:runner_app/src/data/runner_gateway.dart';
import 'package:runner_app/src/domain/runner_models.dart';

class RunnerHomeController extends ChangeNotifier {
  RunnerHomeController(this.gateway);
  final RunnerGateway gateway;

  RunnerAvailability? availability;
  ActiveAssignment? activeOrder;
  List<RunnerOffer> offers = const [];
  String? error;
  bool loading = false;
  bool connectionHealthy = true;
  bool _disposed = false;
  bool _heartbeatBusy = false;
  bool _offerBusy = false;
  bool _foreground = true;
  bool _offersVisible = true;
  Timer? _heartbeatTimer;
  Timer? _offerTimer;

  bool get online => availability?.online == true;
  bool get busy => availability?.busy == true || activeOrder != null;

  Future<void> initialize() async {
    loading = true;
    _notify();
    try {
      final values = await Future.wait([
        gateway.availability(),
        gateway.activeOrder(),
      ]);
      if (_disposed) return;
      availability = values[0] as RunnerAvailability;
      activeOrder = values[1] as ActiveAssignment?;
      error = null;
      connectionHealthy = true;
      _reconcileTimers();
    } catch (caught) {
      if (!_disposed) {
        error = caught.toString();
        connectionHealthy = false;
      }
    } finally {
      loading = false;
      _notify();
    }
  }

  Future<void> goOnline() async {
    if (loading) return;
    loading = true;
    error = null;
    _notify();
    try {
      availability = await gateway.online();
      connectionHealthy = true;
      _reconcileTimers();
      await refreshOffers();
    } catch (caught) {
      error = caught.toString();
      connectionHealthy = false;
    } finally {
      loading = false;
      _notify();
    }
  }

  Future<void> goOffline() async {
    if (loading || busy) return;
    loading = true;
    _notify();
    try {
      availability = await gateway.offline();
      offers = const [];
      error = null;
      connectionHealthy = true;
    } catch (caught) {
      error = caught.toString();
    } finally {
      loading = false;
      _reconcileTimers();
      _notify();
    }
  }

  Future<void> heartbeatNow() async {
    if (_heartbeatBusy || !online || !_foreground || _disposed) return;
    _heartbeatBusy = true;
    try {
      availability = await gateway.heartbeat();
      connectionHealthy = true;
      error = null;
    } catch (caught) {
      connectionHealthy = false;
      error = caught.toString();
    } finally {
      _heartbeatBusy = false;
      _notify();
    }
  }

  Future<void> refreshOffers() async {
    if (_offerBusy || !online || busy || !_foreground || _disposed) return;
    _offerBusy = true;
    try {
      offers = await gateway.offers();
      connectionHealthy = true;
      error = null;
    } catch (caught) {
      connectionHealthy = false;
      error = caught.toString();
    } finally {
      _offerBusy = false;
      _notify();
    }
  }

  Future<void> refreshActiveOrder() async {
    try {
      activeOrder = await gateway.activeOrder();
      if (activeOrder != null) offers = const [];
      _reconcileTimers();
      _notify();
    } catch (caught) {
      error = caught.toString();
      _notify();
    }
  }

  void setForeground(bool value) {
    _foreground = value;
    _reconcileTimers();
    if (value) unawaited(initialize());
  }

  void setOffersVisible(bool value) {
    _offersVisible = value;
    _reconcileTimers();
    if (value) {
      unawaited(refreshOffers());
    }
  }

  void _reconcileTimers() {
    _heartbeatTimer?.cancel();
    _offerTimer?.cancel();
    _heartbeatTimer = null;
    _offerTimer = null;
    if (!_foreground || _disposed || !online) return;
    _heartbeatTimer = Timer.periodic(
      const Duration(seconds: 30),
      (_) => heartbeatNow(),
    );
    if (!busy && _offersVisible) {
      _offerTimer = Timer.periodic(
        const Duration(seconds: 8),
        (_) => refreshOffers(),
      );
    }
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _heartbeatTimer?.cancel();
    _offerTimer?.cancel();
    super.dispose();
  }
}
