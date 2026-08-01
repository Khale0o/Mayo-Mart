import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import { authenticatedUserSelect, type AuthenticatedUser } from './auth.types';
import type { VerifiedIdentity } from './token-verifier';

const MAX_TRANSACTION_ATTEMPTS = 5;

@Injectable()
export class AuthService {
  public constructor(private readonly prisma: PrismaService) {}

  public async synchronize(identity: VerifiedIdentity): Promise<AuthenticatedUser> {
    for (let attempt = 1; attempt <= MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
      try {
        return await this.synchronizeOnce(identity);
      } catch (error) {
        if (this.isRetryableDatabaseError(error) && attempt < MAX_TRANSACTION_ATTEMPTS) {
          continue;
        }
        if (this.isRetryableDatabaseError(error)) {
          throw new ConflictException('Authentication synchronization conflict');
        }
        throw error;
      }
    }

    throw new ConflictException('Authentication synchronization conflict');
  }

  private async synchronizeOnce(identity: VerifiedIdentity): Promise<AuthenticatedUser> {
    return this.prisma.$transaction(
      async (transaction) => {
        const identityUser = await transaction.user.findUnique({
          where: {
            authProvider_authSubject: {
              authProvider: identity.provider,
              authSubject: identity.subject,
            },
          },
          select: authenticatedUserSelect,
        });

        if (identityUser) {
          if (identityUser.phone !== identity.phoneNumber) {
            throw new ConflictException('Authentication identity is linked to a different phone');
          }
          this.assertActive(identityUser);
          return identityUser;
        }

        const phoneUser = await transaction.user.findUnique({
          where: { phone: identity.phoneNumber },
          select: {
            ...authenticatedUserSelect,
            authProvider: true,
            authSubject: true,
          },
        });

        if (phoneUser) {
          this.assertActive(phoneUser);
          if (phoneUser.authProvider || phoneUser.authSubject) {
            throw new ConflictException('Phone is linked to a different authentication identity');
          }

          const linked = await transaction.user.updateMany({
            where: {
              id: phoneUser.id,
              authProvider: null,
              authSubject: null,
            },
            data: {
              authProvider: identity.provider,
              authSubject: identity.subject,
            },
          });
          if (linked.count !== 1) {
            throw new ConflictException('Phone is linked to a different authentication identity');
          }

          return transaction.user.findUniqueOrThrow({
            where: { id: phoneUser.id },
            select: authenticatedUserSelect,
          });
        }

        return transaction.user.create({
          data: {
            phone: identity.phoneNumber,
            authProvider: identity.provider,
            authSubject: identity.subject,
            role: 'CUSTOMER',
            status: 'ACTIVE',
          },
          select: authenticatedUserSelect,
        });
      },
      { isolationLevel: 'Serializable' },
    );
  }

  private assertActive(user: Pick<AuthenticatedUser, 'status'>): void {
    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException({
        code: user.status === 'SUSPENDED' ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_DELETED',
        message: 'Authentication required',
      });
    }
  }

  private isRetryableDatabaseError(error: unknown): boolean {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? (error as Prisma.PrismaClientKnownRequestError).code
        : undefined;
    return code === 'P2002' || code === 'P2034';
  }
}
