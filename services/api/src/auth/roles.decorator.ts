import { SetMetadata } from '@nestjs/common';

import type { UserRole } from '../generated/prisma/enums';
import { REQUIRED_ROLES_KEY } from './auth.constants';

export const Roles = (...roles: UserRole[]): MethodDecorator & ClassDecorator =>
  SetMetadata(REQUIRED_ROLES_KEY, roles);
