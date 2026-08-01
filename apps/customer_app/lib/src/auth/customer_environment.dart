import 'package:flutter/foundation.dart';

abstract final class CustomerEnvironment {
  static const appEnv = String.fromEnvironment(
    'APP_ENV',
    defaultValue: 'development',
  );
  static const apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://localhost:3000/v1',
  );
  static const useAuthEmulatorRequested = bool.fromEnvironment(
    'FIREBASE_USE_AUTH_EMULATOR',
  );
  static const authEmulatorHost = String.fromEnvironment(
    'FIREBASE_AUTH_EMULATOR_HOST',
  );

  static bool get isDevelopment => appEnv == 'development';
  static bool get useAuthEmulator => isDevelopment && useAuthEmulatorRequested;

  static void validate() {
    if (!{'development', 'staging', 'production'}.contains(appEnv)) {
      throw StateError('APP_ENV must be development, staging, or production.');
    }
    if (!isDevelopment && useAuthEmulatorRequested) {
      throw StateError(
        'The Firebase Authentication Emulator is development-only.',
      );
    }
  }

  static String get resolvedAuthEmulatorHost {
    if (authEmulatorHost.trim().isNotEmpty) return authEmulatorHost.trim();
    if (kIsWeb) return '127.0.0.1';
    return defaultTargetPlatform == TargetPlatform.android
        ? '10.0.2.2'
        : '127.0.0.1';
  }
}
