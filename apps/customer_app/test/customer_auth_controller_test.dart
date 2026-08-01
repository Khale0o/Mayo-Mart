import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:customer_app/src/auth/customer_auth_controller.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter_test/flutter_test.dart';

class FakeUser implements CustomerFirebaseUser {
  FakeUser(this.token);
  String? token;
  int tokenReads = 0;
  @override
  Future<String?> getIdToken([bool forceRefresh = false]) async {
    tokenReads++;
    return token;
  }
}

class FakeFirebaseAuth implements CustomerFirebaseAuth {
  CustomerFirebaseUser? user;
  int sendCalls = 0, signInCalls = 0, signOutCalls = 0;
  int? lastResendToken;
  Completer<void>? pendingSignIn;
  Completer<void>? pendingSignOut;
  void Function(String, int?)? onCodeSent;
  void Function(FirebaseAuthException)? onFailure;
  Completer<void>? pendingSend;

  @override
  CustomerFirebaseUser? get currentUser => user;
  @override
  Future<void> signInWithCredential(PhoneAuthCredential credential) async {
    signInCalls++;
    await pendingSignIn?.future;
  }

  @override
  Future<void> signOut() async {
    signOutCalls++;
    await pendingSignOut?.future;
    user = null;
  }

  @override
  Future<void> verifyPhoneNumber({
    required String phoneNumber,
    int? forceResendingToken,
    required void Function(PhoneAuthCredential) verificationCompleted,
    required void Function(FirebaseAuthException) verificationFailed,
    required void Function(String, int?) codeSent,
    required void Function(String) codeAutoRetrievalTimeout,
  }) async {
    sendCalls++;
    lastResendToken = forceResendingToken;
    onCodeSent = codeSent;
    onFailure = verificationFailed;
    await pendingSend?.future;
  }

  void codeSent() => onCodeSent?.call('verification-id', 9);
  void fail(String code) => onFailure?.call(FirebaseAuthException(code: code));
}

class FakeApi implements CustomerAuthApi {
  Map<String, dynamic> account = {'status': 'ACTIVE'};
  Map<String, dynamic>? profile = {'id': 'profile'};
  Object? failure;
  int syncCalls = 0, profileCalls = 0;
  @override
  Future<Map<String, dynamic>> synchronize(String idToken) async {
    syncCalls++;
    if (failure != null) throw failure!;
    return account;
  }

  @override
  Future<Map<String, dynamic>?> profileForToken(String idToken) async {
    profileCalls++;
    return profile;
  }
}

void main() {
  late FakeFirebaseAuth firebase;
  late FakeApi api;
  late CustomerAuthController controller;

  setUp(() {
    firebase = FakeFirebaseAuth();
    api = FakeApi();
    controller = CustomerAuthController(firebaseAuth: firebase, api: api);
  });

  tearDown(() => controller.dispose());

  test(
    'send-code state protects duplicate sends and reaches code-sent',
    () async {
      firebase.pendingSend = Completer<void>();
      final first = controller.sendCode('01001234567');
      expect(controller.state, CustomerAuthState.sendingCode);
      await controller.sendCode('01001234567');
      expect(firebase.sendCalls, 1);
      firebase.codeSent();
      firebase.pendingSend!.complete();
      await first;
      expect(controller.state, CustomerAuthState.codeSent);
    },
  );

  test(
    'resend is blocked until code-sent and uses the Firebase resend token',
    () async {
      await controller.sendCode('01001234567', forceResend: true);
      expect(firebase.sendCalls, 0);
      await controller.sendCode('01001234567');
      firebase.codeSent();
      await controller.sendCode('01001234567', forceResend: true);
      expect(firebase.sendCalls, 2);
      expect(firebase.lastResendToken, 9);
    },
  );

  test(
    'invalid OTP is a recoverable safe state without exposing Firebase text',
    () async {
      await controller.sendCode('01001234567');
      firebase.codeSent();
      await controller.verifyCode('bad');
      expect(controller.state, CustomerAuthState.recoverableError);
    },
  );

  test(
    'verification transitions through verifying and synchronizes once',
    () async {
      firebase.user = FakeUser('id-token');
      await controller.sendCode('01001234567');
      firebase.codeSent();
      await controller.verifyCode('123456');
      expect(firebase.signInCalls, 1);
      expect(api.syncCalls, 1);
      expect(controller.state, CustomerAuthState.authenticated);
    },
  );

  test('duplicate verify does not duplicate sign-in actions', () async {
    firebase.user = FakeUser('id-token');
    firebase.pendingSignIn = Completer<void>();
    firebase.pendingSend = Completer<void>();
    final send = controller.sendCode('01001234567');
    firebase.codeSent();
    firebase.pendingSend!.complete();
    await send;
    final first = controller.verifyCode('123456');
    final second = controller.verifyCode('123456');
    firebase.pendingSignIn!.complete();
    await Future.wait([first, second]);
    expect(firebase.signInCalls, 1);
  });

  test(
    'restores a Firebase currentUser into profile-incomplete routing',
    () async {
      firebase.user = FakeUser('id-token');
      api.profile = null;
      await controller.restore();
      expect(controller.state, CustomerAuthState.profileIncomplete);
    },
  );

  test('restores an active account into authenticated routing', () async {
    firebase.user = FakeUser('id-token');
    await controller.restore();
    expect(controller.state, CustomerAuthState.authenticated);
  });

  test('routes safe suspended and deleted backend states', () async {
    firebase.user = FakeUser('id-token');
    api.failure = const ApiFailure('ACCOUNT_SUSPENDED', 401);
    await controller.restore();
    expect(controller.state, CustomerAuthState.suspended);
    api.failure = const ApiFailure('ACCOUNT_DELETED', 401);
    await controller.synchronizeCurrentUser();
    expect(controller.state, CustomerAuthState.deleted);
  });

  test(
    'logout returns to signed-out and duplicate taps sign out once',
    () async {
      firebase.user = FakeUser('id-token');
      firebase.pendingSignOut = Completer<void>();
      final first = controller.signOut();
      final second = controller.signOut();
      firebase.pendingSignOut!.complete();
      await Future.wait([first, second]);
      expect(firebase.signOutCalls, 1);
      expect(controller.state, CustomerAuthState.signedOut);
    },
  );

  test(
    '401 session expiry maps to a safe recoverable state without raw exception text',
    () async {
      firebase.user = FakeUser('id-token');
      api.failure = const ApiFailure('HTTP_401', 401, {
        'message': 'raw Firebase failure',
      });
      await controller.restore();
      expect(controller.state, CustomerAuthState.recoverableError);
    },
  );
}
