import { Module } from '@nestjs/common';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthenticationGuard } from './authentication.guard';
import { FirebaseTokenVerifier } from './firebase-token-verifier.service';
import { ConfigService } from '@nestjs/config';
import { DevSessionController } from './dev-session.controller';
import { DevTokenVerifier } from './dev-token-verifier.service';
import { RolesGuard } from './roles.guard';
import { TOKEN_VERIFIER, type TokenVerifier } from './token-verifier';

@Module({
  controllers: [AuthController, DevSessionController],
  providers: [
    AuthService,
    AuthenticationGuard,
    RolesGuard,
    FirebaseTokenVerifier,
    DevTokenVerifier,
    {
      provide: TOKEN_VERIFIER,
      inject: [ConfigService, FirebaseTokenVerifier, DevTokenVerifier],
      useFactory: (
        config: ConfigService,
        firebase: FirebaseTokenVerifier,
        development: DevTokenVerifier,
      ): TokenVerifier =>
        config.get<string>('AUTH_VERIFIER', 'FIREBASE') === 'DEV' ? development : firebase,
    },
  ],
  exports: [AuthenticationGuard, RolesGuard, TOKEN_VERIFIER],
})
export class AuthModule {}
