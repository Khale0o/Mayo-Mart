import { Transform } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';

export class EmptyPaymentDto {}

export enum FakePaymentScenario {
  SUCCESS = 'SUCCESS',
  FAILURE = 'FAILURE',
  PROCESSING = 'PROCESSING',
  REQUIRES_ACTION = 'REQUIRES_ACTION',
}

export class SimulatePaymentDto {
  @IsEnum(FakePaymentScenario)
  public scenario!: FakePaymentScenario;

  @IsOptional()
  @IsUUID('4')
  public eventId?: string;
}

export class CreateRefundDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  public amount!: number;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : value,
  )
  @IsString()
  @Length(3, 500)
  public reason!: string;
}
