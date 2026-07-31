import 'package:intl/intl.dart';
import 'package:shared_preferences/shared_preferences.dart';

abstract final class CityRunnerApp {
  static const customerName = 'مشاوير';
  static const runnerName = 'مشاوير للمندوب';
}

abstract final class AppEnvironment {
  static const apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://localhost:3000/v1',
  );
  static const developmentTools = bool.fromEnvironment('DEV_TOOLS_ENABLED');
}

class SessionStore {
  static const _key = 'city_runner_session';
  Future<String?> read() async =>
      (await SharedPreferences.getInstance()).getString(_key);
  Future<void> write(String token) async =>
      (await SharedPreferences.getInstance()).setString(_key, token);
  Future<void> clear() async =>
      (await SharedPreferences.getInstance()).remove(_key);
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
  static final _date = DateFormat('d MMM، h:mm a', 'ar_EG');
  static String money(num value) => _currency.format(value);
  static String date(DateTime value) => _date.format(value.toLocal());
  static String distance(num meters) => meters < 1000
      ? '${meters.round()} متر'
      : '${(meters / 1000).toStringAsFixed(1)} كم';
}

abstract final class ArabicLabels {
  static const orderStatus = <String, String>{
    'DRAFT': 'مسودة',
    'QUOTED': 'جاري حساب التكلفة',
    'AWAITING_PAYMENT': 'مستني الدفع',
    'PAYMENT_CONFIRMED': 'تم الدفع',
    'SEARCHING_FOR_RUNNER': 'بندور على مندوب',
    'ASSIGNED': 'تم اسناد مندوب',
    'IN_PROGRESS': 'جاري التنفيذ',
    'OUT_FOR_DELIVERY': 'في الطريق للتوصيل',
    'DELIVERED': 'تم التسليم',
    'CANCELLED': 'ملغي',
    'FAILED': 'محتاج مراجعة',
    'REFUND_PENDING': 'جاري مراجعة الاسترجاع',
    'PARTIALLY_REFUNDED': 'تم استرجاع جزء',
    'REFUNDED': 'تم استرجاع المبلغ',
  };
  static const taskType = <String, String>{
    'PURCHASE': 'شراء احتياجات',
    'PICKUP': 'استلام طلب',
    'DOCUMENT': 'توصيل ورق',
    'PERSON_TO_PERSON': 'توصيل من شخص لشخص',
  };
  static String status(String value) => orderStatus[value] ?? 'محتاج مراجعة';
  static String task(String value) => taskType[value] ?? 'مشوار';
}

String arabicError(Object error) {
  final value = error.toString();
  if (value.contains('401')) return 'الجلسة انتهت، سجل دخول من جديد';
  if (value.contains('TIMEOUT') || value.contains('NETWORK')) {
    return 'مش قادرين نوصل للخدمة دلوقتي. جرب تاني';
  }
  if (value.contains('SERVICE') || value.contains('COVERAGE')) {
    return 'العنوان خارج نطاق الخدمة';
  }
  if (value.contains('EXPIRED')) return 'العرض انتهى';
  if (value.contains('409')) return 'البيانات اتغيرت، حدث الصفحة وجرب تاني';
  return 'حصلت مشكلة. جرب تاني بعد شوية';
}
