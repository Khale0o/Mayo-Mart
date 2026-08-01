import 'dart:async';

import 'package:intl/intl.dart';
import 'package:shared_preferences/shared_preferences.dart';

abstract final class MayoApp {
  static const customerName = 'مايو ماركت';
  static const runnerName = 'مايو ماركت - تطبيق المندوب';
}

@Deprecated('Use MayoApp')
abstract final class CityRunnerApp {
  static const customerName = MayoApp.customerName;
  static const runnerName = MayoApp.runnerName;
}

abstract final class AppEnvironment {
  static const name = String.fromEnvironment(
    'MAYO_ENV',
    defaultValue: 'production',
  );
  static const apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://localhost:3000/v1',
  );
  static const developmentTools = bool.fromEnvironment('DEV_TOOLS_ENABLED');
  static const _firebaseEmulatorsRequested = bool.fromEnvironment(
    'FIREBASE_USE_EMULATORS',
  );
  static const _appCheckDebugRequested = bool.fromEnvironment(
    'FIREBASE_APP_CHECK_DEBUG',
  );
  static const paymentSimulatorRequested = bool.fromEnvironment(
    'FIREBASE_PAYMENT_SIMULATOR',
  );
  static const firebaseEmulatorHost = String.fromEnvironment(
    'FIREBASE_EMULATOR_HOST',
  );

  static bool get isDevelopment => name == 'development';
  static bool get useFirebaseEmulators =>
      isDevelopment && _firebaseEmulatorsRequested;
  static bool get useAppCheckDebug => isDevelopment && _appCheckDebugRequested;
  static bool get paymentSimulatorEnabled =>
      isDevelopment && paymentSimulatorRequested;

  static void validateFirebaseSafety() {
    if (name != 'development' && name != 'production') {
      throw StateError('MAYO_ENV must be development or production');
    }
    if (!isDevelopment &&
        (_firebaseEmulatorsRequested ||
            _appCheckDebugRequested ||
            paymentSimulatorRequested ||
            developmentTools)) {
      throw StateError('Development Firebase controls are forbidden in production');
    }
  }
}

class SessionStore {
  static const _sessionKey = 'mayo_market_session';

  Future<String?> read() async =>
      (await SharedPreferences.getInstance()).getString(_sessionKey);

  Future<void> write(String token) async =>
      (await SharedPreferences.getInstance()).setString(_sessionKey, token);

  Future<void> clear() async =>
      (await SharedPreferences.getInstance()).remove(_sessionKey);

  Future<bool> hasCompletedOnboarding(String app) async =>
      (await SharedPreferences.getInstance()).getBool('onboarding_$app') ??
      false;

  Future<void> completeOnboarding(String app) async =>
      (await SharedPreferences.getInstance()).setBool('onboarding_$app', true);
}

abstract final class ArabicFormat {
  static final _currency = NumberFormat.currency(
    locale: 'ar_EG',
    symbol: 'ج.م',
    decimalDigits: 2,
  );
  static final _date = DateFormat('d/M، h:mm a');

  static String money(Object? decimal) {
    final value = decimal is num
        ? decimal
        : num.tryParse(decimal?.toString() ?? '') ?? 0;
    return _currency.format(value);
  }

  static String date(DateTime value) => _date.format(value.toLocal());

  static String distance(Object? meters) {
    final value = meters is num
        ? meters
        : num.tryParse(meters?.toString() ?? '') ?? 0;
    return value < 1000
        ? '${value.round()} متر'
        : '${(value / 1000).toStringAsFixed(1)} كم';
  }

  static String duration(Object? seconds) {
    final value = seconds is num
        ? seconds.round()
        : int.tryParse(seconds?.toString() ?? '') ?? 0;
    return '${(value / 60).ceil()} دقيقة';
  }
}

abstract final class ArabicLabels {
  static const orderStatus = <String, String>{
    'DRAFT': 'مسودة',
    'QUOTED': 'تم حساب التكلفة',
    'AWAITING_PAYMENT': 'مستني الدفع',
    'PAYMENT_CONFIRMED': 'تم الدفع',
    'SEARCHING_FOR_RUNNER': 'بندور على مندوب',
    'ASSIGNED': 'تم إسناد مندوب',
    'IN_PROGRESS': 'جاري التنفيذ',
    'COMPLETED': 'تم التوصيل',
    'CANCELLED': 'ملغي',
    'FAILED': 'محتاج مراجعة',
  };

  static const progress = <String, String>{
    'WAITING_FOR_PAYMENT': 'مستني الدفع',
    'SEARCHING_FOR_RUNNER': 'بندور على مندوب',
    'RUNNER_ASSIGNED': 'المندوب استلم الطلب',
    'IN_PROGRESS': 'جاري تنفيذ الطلب',
    'COMPLETED': 'الطلب اكتمل',
    'CANCELLED': 'الطلب اتقفل',
  };

  static const taskType = <String, String>{
    'PURCHASE': 'شراء من مكان',
    'PICKUP': 'استلام وتوصيل',
    'DOCUMENT': 'مستندات',
    'PERSON_TO_PERSON': 'من شخص لشخص',
  };

  static const stopStatus = <String, String>{
    'PENDING': 'لسه',
    'ARRIVED': 'المندوب وصل',
    'COMPLETED': 'اكتملت',
  };

  static String status(String value) => orderStatus[value] ?? 'محتاج مراجعة';
  static String progressLabel(String value) => progress[value] ?? status(value);
  static String task(String value) => taskType[value] ?? 'مشوار';
  static String stop(String value) => stopStatus[value] ?? 'محتاج مراجعة';
}

String ltrIsolate(Object? value) => '\u2066${value ?? ''}\u2069';

String apiErrorMessage(Object error) {
  final value = error.toString().toUpperCase();
  if (value.contains('401')) return 'الجلسة انتهت، سجل دخول من جديد';
  if (value.contains('403')) return 'الحساب غير مصرح له بتنفيذ الخطوة دي';
  if (value.contains('404')) return 'البيانات المطلوبة مش موجودة';
  if (value.contains('409')) {
    return 'البيانات اتغيرت، حدث الصفحة وجرب تاني';
  }
  if (value.contains('422') || value.contains('400')) {
    return 'راجع البيانات المطلوبة وحاول تاني';
  }
  if (value.contains('TIMEOUT') || value.contains('NETWORK')) {
    return 'الاتصال بالخدمة مش مستقر. جرب تاني';
  }
  if (value.contains('SERVICE') || value.contains('COVERAGE')) {
    return 'العنوان خارج نطاق الخدمة';
  }
  if (value.contains('EXPIRED')) return 'العرض انتهى';
  return 'حصلت مشكلة مؤقتة. جرب تاني بعد شوية';
}

@Deprecated('Use apiErrorMessage')
String arabicError(Object error) => apiErrorMessage(error);

typedef PollRequest<T> = Future<T> Function();
typedef PollResult<T> = void Function(T value);
typedef PollFailure = void Function(Object error);

/// A bounded timer that never overlaps requests and ignores late results.
class SerialPoller<T> {
  SerialPoller({
    required this.request,
    required this.onData,
    required this.isTerminal,
    this.onError,
    this.interval = const Duration(seconds: 8),
    this.maximumBackoff = const Duration(seconds: 30),
  });

  final PollRequest<T> request;
  final PollResult<T> onData;
  final bool Function(T value) isTerminal;
  final PollFailure? onError;
  final Duration interval;
  final Duration maximumBackoff;

  Timer? _timer;
  bool _running = false;
  bool _disposed = false;
  int _failures = 0;

  bool get isRunning => _running || _timer != null;

  void start({bool immediately = true}) {
    if (_disposed || isRunning) return;
    if (immediately) {
      unawaited(_tick());
    } else {
      _schedule(interval);
    }
  }

  void pause() {
    _timer?.cancel();
    _timer = null;
  }

  void resume() => start();

  Future<void> refresh() async {
    pause();
    await _tick();
  }

  Future<void> _tick() async {
    if (_disposed || _running) return;
    _running = true;
    try {
      final value = await request();
      if (_disposed) return;
      _failures = 0;
      onData(value);
      if (!isTerminal(value)) _schedule(interval);
    } catch (error) {
      if (_disposed) return;
      _failures++;
      onError?.call(error);
      final multiplier = 1 << (_failures.clamp(1, 3) - 1);
      final candidate = interval * multiplier;
      _schedule(candidate > maximumBackoff ? maximumBackoff : candidate);
    } finally {
      _running = false;
    }
  }

  void _schedule(Duration delay) {
    if (_disposed) return;
    _timer?.cancel();
    _timer = Timer(delay, _tick);
  }

  void dispose() {
    _disposed = true;
    pause();
  }
}
