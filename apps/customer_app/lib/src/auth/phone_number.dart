String normalizeEgyptianPhone(String input) {
  final digits = input.replaceAll(RegExp(r'[^0-9]'), '');
  late final String national;
  if (digits.startsWith('0020')) {
    national = digits.substring(4);
  } else if (digits.startsWith('20')) {
    national = digits.substring(2);
  } else if (digits.startsWith('0')) {
    national = digits.substring(1);
  } else {
    national = digits;
  }
  if (!RegExp(r'^1[0125][0-9]{8}$').hasMatch(national)) {
    throw const FormatException('INVALID_EGYPTIAN_PHONE');
  }
  return '+20$national';
}
