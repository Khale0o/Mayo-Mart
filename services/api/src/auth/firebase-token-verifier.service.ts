import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppOptions } from 'firebase-admin/app';
import type { Auth } from 'firebase-admin/auth';

import type { TokenIdentity, TokenVerifier } from './token-verifier';

const FIREBASE_APP_NAME = 'city-runner-api';

@Injectable()
export class FirebaseTokenVerifier implements TokenVerifier {
  private readonly projectId: string | undefined;
  private readonly authEmulatorHost: string | undefined;
  private authPromise: Promise<Auth> | undefined;

  public constructor(config: ConfigService) {
    this.projectId = config.get<string>('FIREBASE_PROJECT_ID');
    this.authEmulatorHost = config.get<string>('FIREBASE_AUTH_EMULATOR_HOST');
  }

  public async verify(token: string): Promise<TokenIdentity> {
    const auth = await this.getAuth();
    const decodedToken = await auth.verifyIdToken(token);

    return {
      provider: 'FIREBASE',
      subject: decodedToken.sub,
      phoneNumber: decodedToken.phone_number,
    };
  }

  private getAuth(): Promise<Auth> {
    this.authPromise ??= this.initializeFirebase();
    return this.authPromise;
  }

  private async initializeFirebase(): Promise<Auth> {
    if (this.authEmulatorHost) {
      process.env.FIREBASE_AUTH_EMULATOR_HOST = this.authEmulatorHost;
    }
    const { applicationDefault, getApps, initializeApp } = await import('firebase-admin/app');
    const { getAuth } = await import('firebase-admin/auth');
    const existingApp = getApps().find((app) => app.name === FIREBASE_APP_NAME);
    if (existingApp) {
      return getAuth(existingApp);
    }

    const options: AppOptions = {
      credential: applicationDefault(),
      ...(this.projectId ? { projectId: this.projectId } : {}),
    };

    return getAuth(initializeApp(options, FIREBASE_APP_NAME));
  }
}
