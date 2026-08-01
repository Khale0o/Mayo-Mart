import 'package:flutter/widgets.dart';
import 'package:runner_app/firebase_options.dart';
import 'package:runner_app/runner_app.dart';
import 'package:runner_app/src/app/firebase_bootstrap.dart';

export 'package:runner_app/runner_app.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await RunnerFirebaseBootstrap.initialize(DefaultFirebaseOptions.currentPlatform);
  runApp(const RunnerApp());
}
