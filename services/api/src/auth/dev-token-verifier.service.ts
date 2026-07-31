import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { TokenIdentity, TokenVerifier } from './token-verifier';
import { verifyDevelopmentToken } from './dev-token';

@Injectable()
export class DevTokenVerifier implements TokenVerifier {
  public constructor(private readonly config: ConfigService) {}

  public verify(token: string): Promise<TokenIdentity> {
    return Promise.resolve().then(() => {
      if (
        this.config.get<string>('NODE_ENV') === 'production' ||
        this.config.get<string>('AUTH_VERIFIER') !== 'DEV' ||
        !this.config.get<boolean>('DEV_TOOLS_ENABLED')
      ) {
        throw new Error('Development verifier unavailable');
      }
      return verifyDevelopmentToken(token, this.config.getOrThrow<string>('DEV_AUTH_SECRET'));
    });
  }
}
