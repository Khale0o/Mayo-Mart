import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { PrismaService } from '../database/prisma.service';
import { ALLOW_UNLINKED_IDENTITY_KEY } from './auth.constants';
import { authenticatedUserSelect, type AuthenticationRequest } from './auth.types';
import { normalizeVerifiedPhone } from './phone';
import { TOKEN_VERIFIER, type TokenVerifier, type VerifiedIdentity } from './token-verifier';

@Injectable()
export class AuthenticationGuard implements CanActivate {
  public constructor(
    @Inject(TOKEN_VERIFIER) private readonly tokenVerifier: TokenVerifier,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticationRequest>();
    const token = this.extractBearerToken(request);
    const identity = await this.verifyIdentity(token);
    request.verifiedIdentity = identity;

    const allowUnlinked = this.reflector.getAllAndOverride<boolean>(ALLOW_UNLINKED_IDENTITY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (allowUnlinked) {
      return true;
    }

    const user = await this.prisma.user.findUnique({
      where: {
        authProvider_authSubject: {
          authProvider: identity.provider,
          authSubject: identity.subject,
        },
      },
      select: authenticatedUserSelect,
    });

    if (!user || user.status !== 'ACTIVE' || user.phone !== identity.phoneNumber) {
      throw new UnauthorizedException('Authentication required');
    }

    request.currentUser = user;
    return true;
  }

  private extractBearerToken(request: AuthenticationRequest): string {
    const authorization = request.headers.authorization;
    if (typeof authorization !== 'string') {
      throw new UnauthorizedException('Authentication required');
    }

    const match = /^Bearer ([^\s]+)$/u.exec(authorization);
    if (!match?.[1]) {
      throw new UnauthorizedException('Authentication required');
    }

    return match[1];
  }

  private async verifyIdentity(token: string): Promise<VerifiedIdentity> {
    try {
      const identity = await this.tokenVerifier.verify(token);
      if (
        !identity.subject ||
        identity.subject !== identity.subject.trim() ||
        identity.subject.length > 128 ||
        typeof identity.phoneNumber !== 'string'
      ) {
        throw new Error('Invalid authentication subject');
      }

      return {
        ...identity,
        phoneNumber: normalizeVerifiedPhone(identity.phoneNumber),
      };
    } catch {
      throw new UnauthorizedException('Authentication required');
    }
  }
}
