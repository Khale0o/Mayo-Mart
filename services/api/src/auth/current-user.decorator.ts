import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type { AuthenticatedUser, AuthenticationRequest } from './auth.types';

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser | undefined =>
    context.switchToHttp().getRequest<AuthenticationRequest>().currentUser,
);
