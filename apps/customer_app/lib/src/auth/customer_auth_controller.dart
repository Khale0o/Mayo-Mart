import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:firebase_auth/firebase_auth.dart';

import 'phone_number.dart';

enum CustomerAuthState {
  bootstrapping,
  signedOut,
  sendingCode,
  codeSent,
  verifyingCode,
  syncingAccount,
  profileIncomplete,
  authenticated,
  suspended,
  deleted,
  recoverableError,
}

abstract interface class CustomerAuthApi {
  Future<Map<String, dynamic>> synchronize(String idToken);
  Future<Map<String, dynamic>?> profileForToken(String idToken);
}

class CustomerAuthController {
  CustomerAuthController({
    required FirebaseAuth firebaseAuth,
    required CustomerAuthApi api,
  }) : _firebaseAuth = firebaseAuth,
       _api = api;

  final FirebaseAuth _firebaseAuth;
  final CustomerAuthApi _api;
  final StreamController<CustomerAuthState> _states =
      StreamController<CustomerAuthState>.broadcast();
  CustomerAuthState _state = CustomerAuthState.bootstrapping;
  String? _verificationId;
  int? _resendToken;
  bool _busy = false;

  CustomerAuthState get state => _state;
  Stream<CustomerAuthState> get states => _states.stream;
  bool get canResend => _resendToken != null && !_busy;

  Future<void> restore() async {
    if (_firebaseAuth.currentUser == null) {
      return _set(CustomerAuthState.signedOut);
    }
    await synchronizeCurrentUser();
  }

  Future<void> sendCode(String rawPhone, {bool forceResend = false}) async {
    if (_busy || (forceResend && _resendToken == null)) return;
    final phone = normalizeEgyptianPhone(rawPhone);
    _busy = true;
    _set(CustomerAuthState.sendingCode);
    try {
      await _firebaseAuth.verifyPhoneNumber(
        phoneNumber: phone,
        forceResendingToken: forceResend ? _resendToken : null,
        verificationCompleted: (credential) =>
            unawaited(_completeCredential(credential)),
        verificationFailed: (error) => _set(CustomerAuthState.recoverableError),
        codeSent: (verificationId, resendToken) {
          _verificationId = verificationId;
          _resendToken = resendToken;
          _set(CustomerAuthState.codeSent);
        },
        codeAutoRetrievalTimeout: (verificationId) {
          _verificationId = verificationId;
        },
      );
    } finally {
      _busy = false;
    }
  }

  Future<void> verifyCode(String code) async {
    final verificationId = _verificationId;
    if (_busy || verificationId == null || !RegExp(r'^\d{6}$').hasMatch(code)) {
      return _set(CustomerAuthState.recoverableError);
    }
    _busy = true;
    _set(CustomerAuthState.verifyingCode);
    try {
      final credential = PhoneAuthProvider.credential(
        verificationId: verificationId,
        smsCode: code,
      );
      await _completeCredential(credential);
    } on FirebaseAuthException {
      _set(CustomerAuthState.recoverableError);
    } finally {
      _busy = false;
    }
  }

  Future<void> _completeCredential(PhoneAuthCredential credential) async {
    await _firebaseAuth.signInWithCredential(credential);
    await synchronizeCurrentUser();
  }

  Future<void> synchronizeCurrentUser() async {
    final user = _firebaseAuth.currentUser;
    if (user == null) return _set(CustomerAuthState.signedOut);
    _set(CustomerAuthState.syncingAccount);
    try {
      final token = await user.getIdToken();
      if (token == null) {
        throw FirebaseAuthException(code: 'missing-token');
      }
      final account = await _api.synchronize(token);
      final status = account['status']?.toString();
      if (status == 'SUSPENDED') return _set(CustomerAuthState.suspended);
      if (status == 'DELETED') return _set(CustomerAuthState.deleted);
      final profile = await _api.profileForToken(token);
      _set(
        profile == null
            ? CustomerAuthState.profileIncomplete
            : CustomerAuthState.authenticated,
      );
    } on ApiFailure catch (error) {
      if (error.code == 'ACCOUNT_SUSPENDED') {
        return _set(CustomerAuthState.suspended);
      }
      if (error.code == 'ACCOUNT_DELETED') {
        return _set(CustomerAuthState.deleted);
      }
      _set(CustomerAuthState.recoverableError);
    } catch (_) {
      _set(CustomerAuthState.recoverableError);
    }
  }

  Future<String?> freshIdToken({bool forceRefresh = false}) async =>
      _firebaseAuth.currentUser?.getIdToken(forceRefresh);

  Future<void> signOut() async {
    _verificationId = null;
    _resendToken = null;
    await _firebaseAuth.signOut();
    _set(CustomerAuthState.signedOut);
  }

  void _set(CustomerAuthState value) {
    _state = value;
    if (!_states.isClosed) _states.add(value);
  }

  Future<void> dispose() => _states.close();
}
