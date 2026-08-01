import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppOptions } from 'firebase-admin/app';
import type { Auth, DecodedIdToken } from 'firebase-admin/auth';

import type { TokenIdentity, TokenVerifier } from './token-verifier';

const FIREBASE_APP_NAME = 'city-runner-api';
const MAYO_MARKET_PROJECT_ID = 'mayo-market';

export const FIREBASE_ADMIN_AUTH_FACTORY = Symbol('FIREBASE_ADMIN_AUTH_FACTORY');
export type FirebaseAdminAuth = Pick<Auth, 'verifyIdToken'>;
export type FirebaseAdminAuthFactory = () => Promise<FirebaseAdminAuth>;

@Injectable()
export class FirebaseTokenVerifier implements TokenVerifier {
  private readonly projectId: string | undefined;
  private readonly authEmulatorHost: string | undefined;
  private readonly emulatorModeEnabled: boolean;
  private readonly logger = new Logger(FirebaseTokenVerifier.name);
  private authPromise: Promise<FirebaseAdminAuth> | undefined;

  public constructor(
    config: ConfigService,
    @Optional()
    @Inject(FIREBASE_ADMIN_AUTH_FACTORY)
    private readonly authFactory?: FirebaseAdminAuthFactory,
  ) {
    this.projectId = config.get<string>('FIREBASE_PROJECT_ID');
    this.authEmulatorHost = config.get<string>('FIREBASE_AUTH_EMULATOR_HOST');
    this.emulatorModeEnabled =
      config.get<string>('NODE_ENV', 'development') !== 'production' &&
      config.get<string>('APP_ENV') === 'development' &&
      Boolean(this.authEmulatorHost) &&
      this.projectId === MAYO_MARKET_PROJECT_ID;

    if (this.emulatorModeEnabled && this.authEmulatorHost) {
      process.env.FIREBASE_AUTH_EMULATOR_HOST = this.authEmulatorHost;
    }
  }

  public async verify(token: string): Promise<TokenIdentity> {
    let decodedToken: DecodedIdToken;
    try {
      const auth = await this.getAuth();
      decodedToken = await auth.verifyIdToken(token);
    } catch (error) {
      this.logger.warn({
        stage: 'verify_id_token',
        emulatorModeEnabled: this.emulatorModeEnabled,
        projectId: this.projectId,
        firebaseAdminErrorCode: getFirebaseAdminErrorCode(error),
      });
      throw error;
    }

    if (typeof decodedToken.phone_number !== 'string' || !decodedToken.phone_number) {
      this.logger.warn({
        stage: 'verified_phone_identity',
        emulatorModeEnabled: this.emulatorModeEnabled,
        projectId: this.projectId,
        firebaseAdminErrorCode: 'auth/missing-phone-number',
      });
      throw new Error('Verified Firebase identity has no phone number');
    }

    return {
      provider: 'FIREBASE',
      subject: decodedToken.sub,
      phoneNumber: decodedToken.phone_number,
    };
  }

  private getAuth(): Promise<FirebaseAdminAuth> {
    this.authPromise ??= this.authFactory?.() ?? this.initializeFirebase();
    return this.authPromise;
  }

  private async initializeFirebase(): Promise<FirebaseAdminAuth> {
    const { applicationDefault, getApps, initializeApp } = await import('firebase-admin/app');
    const { getAuth } = await import('firebase-admin/auth');
    const existingApp = getApps().find((app) => app.name === FIREBASE_APP_NAME);
    if (existingApp) {
      if (existingApp.options.projectId !== this.projectId) {
        throw Object.assign(new Error('Firebase Admin project configuration mismatch'), {
          code: 'auth/project-id-mismatch',
        });
      }
      return getAuth(existingApp);
    }

    const options: AppOptions = {
      credential: applicationDefault(),
      ...(this.projectId ? { projectId: this.projectId } : {}),
    };

    return getAuth(initializeApp(options, FIREBASE_APP_NAME));
  }
}

function getFirebaseAdminErrorCode(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    return error.code;
  }
  return 'unknown';
}
