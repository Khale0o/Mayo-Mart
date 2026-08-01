import 'package:customer_app/customer_app.dart';
import 'package:customer_app/firebase_options.dart';
import 'package:customer_app/src/app/firebase_bootstrap.dart';
import 'package:flutter/widgets.dart';

export 'package:customer_app/customer_app.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await CustomerFirebaseBootstrap.initialize(
    DefaultFirebaseOptions.currentPlatform,
  );
  runApp(const CustomerApp());
}
