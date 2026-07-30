import type { Prisma } from '../generated/prisma/client';
import type { VerifiedIdentity } from './token-verifier';

export const authenticatedUserSelect = {
  id: true,
  phone: true,
  role: true,
  status: true,
  createdAt: true,
  customerProfile: {
    select: {
      id: true,
      fullName: true,
      rating: true,
    },
  },
  runnerProfile: {
    select: {
      id: true,
      fullName: true,
      approvalStatus: true,
      availabilityStatus: true,
      rating: true,
    },
  },
} as const satisfies Prisma.UserSelect;

export type AuthenticatedUser = Prisma.UserGetPayload<{
  select: typeof authenticatedUserSelect;
}>;

export interface AuthenticationRequest {
  headers: {
    authorization?: string | string[];
  };
  verifiedIdentity?: VerifiedIdentity;
  currentUser?: AuthenticatedUser;
}
