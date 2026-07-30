import { Roles } from './roles.decorator';

export const CustomerSelfService = (): MethodDecorator & ClassDecorator =>
  Roles('CUSTOMER', 'RUNNER');
