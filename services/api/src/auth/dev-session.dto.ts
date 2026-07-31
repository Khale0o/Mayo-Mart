import { IsEnum } from 'class-validator';

import type { DevelopmentPersona } from './dev-token';

export enum DevelopmentPersonaValue {
  CUSTOMER = 'CUSTOMER',
  RUNNER = 'RUNNER',
  ADMIN = 'ADMIN',
}

export class DevelopmentSessionDto {
  @IsEnum(DevelopmentPersonaValue)
  public persona!: DevelopmentPersona;
}
