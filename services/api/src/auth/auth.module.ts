import { Module } from '@nestjs/common';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthenticationGuard } from './authentication.guard';
import { FirebaseTokenVerifier } from './firebase-token-verifier.service';
import { RolesGuard } from './roles.guard';
import { TOKEN_VERIFIER } from './token-verifier';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthenticationGuard,
    RolesGuard,
    FirebaseTokenVerifier,
    {
      provide: TOKEN_VERIFIER,
      useExisting: FirebaseTokenVerifier,
    },
  ],
  exports: [AuthenticationGuard, RolesGuard, TOKEN_VERIFIER],
})
export class AuthModule {}
