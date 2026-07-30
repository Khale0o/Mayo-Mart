import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

import type { AuthenticationRequest } from '../auth/auth.types';

@Injectable()
export class ApprovedRunnerGuard implements CanActivate {
  public canActivate(context: ExecutionContext): boolean {
    const user = context.switchToHttp().getRequest<AuthenticationRequest>().currentUser;
    if (
      user?.role !== 'RUNNER' ||
      user.status !== 'ACTIVE' ||
      user.runnerProfile?.approvalStatus !== 'APPROVED'
    ) {
      throw new ForbiddenException('Approved runner access required');
    }
    return true;
  }
}
