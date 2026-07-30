import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type { AuthenticationRequest } from './auth.types';
import type { VerifiedIdentity } from './token-verifier';

export const CurrentIdentity = createParamDecorator(
  (_data: unknown, context: ExecutionContext): VerifiedIdentity | undefined =>
    context.switchToHttp().getRequest<AuthenticationRequest>().verifiedIdentity,
);
