import { SetMetadata } from '@nestjs/common';

import { ALLOW_UNLINKED_IDENTITY_KEY } from './auth.constants';

export const AllowUnlinkedIdentity = (): MethodDecorator =>
  SetMetadata(ALLOW_UNLINKED_IDENTITY_KEY, true);
