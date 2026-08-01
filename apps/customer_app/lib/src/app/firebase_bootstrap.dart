import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:mobile_core/mobile_core.dart';

abstract final class CustomerFirebaseBootstrap {
  static Future<void> initialize(FirebaseOptions options) async {
    AppEnvironment.validateFirebaseSafety();
    await Firebase.initializeApp(options: options);
    if (!AppEnvironment.useFirebaseEmulators) return;

    final configuredHost = AppEnvironment.firebaseEmulatorHost.trim();
    final host = configuredHost.isNotEmpty
        ? configuredHost
        : kIsWeb
        ? '127.0.0.1'
        : defaultTargetPlatform == TargetPlatform.android
        ? '10.0.2.2'
        : '127.0.0.1';
    await FirebaseAuth.instance.useAuthEmulator(host, 9099);
    FirebaseFirestore.instance.useFirestoreEmulator(host, 8082);
    FirebaseFunctions.instanceFor(
      region: 'us-central1',
    ).useFunctionsEmulator(host, 5001);
  }
}
