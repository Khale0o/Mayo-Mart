import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';

import '../auth/customer_environment.dart';

abstract final class CustomerFirebaseBootstrap {
  static Future<void> initialize(FirebaseOptions options) async {
    CustomerEnvironment.validate();
    if (Firebase.apps.isEmpty) await Firebase.initializeApp(options: options);
    if (CustomerEnvironment.useAuthEmulator) {
      await FirebaseAuth.instance.useAuthEmulator(
        CustomerEnvironment.resolvedAuthEmulatorHost,
        9099,
      );
    }
  }
}
