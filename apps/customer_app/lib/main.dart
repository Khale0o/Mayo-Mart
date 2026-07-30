import 'package:flutter/material.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

void main() {
  runApp(const CustomerApp());
}

class CustomerApp extends StatelessWidget {
  const CustomerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: CityRunnerApp.customerName,
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF44546A)),
        useMaterial3: true,
      ),
      home: const FoundationPlaceholder(
        title: CityRunnerApp.customerName,
        message: 'Customer application foundation is ready.',
      ),
    );
  }
}
