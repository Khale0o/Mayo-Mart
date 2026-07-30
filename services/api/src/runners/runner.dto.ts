import { Transform } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

import { RunnerApprovalStatus, VehicleType } from '../generated/prisma/enums';

const normalizeText = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : value;
const normalizePlate = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ').toUpperCase() : value;

export class CreateRunnerApplicationDto {
  @Transform(({ value }: { value: unknown }) => normalizeText(value))
  @IsString()
  @Length(2, 160)
  @Matches(/^\P{Cc}+$/u)
  public fullName!: string;

  @IsEnum(VehicleType)
  public vehicleType!: VehicleType;

  @Transform(({ value }: { value: unknown }) => normalizePlate(value))
  @IsString()
  @Length(2, 32)
  @Matches(/^[A-Z0-9 -]+$/u)
  public plateNumber!: string;

  @IsOptional()
  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(999999.99)
  public maximumWeightKg?: number;
}

export class UpdateRunnerApplicationDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => normalizeText(value))
  @IsString()
  @Length(2, 160)
  @Matches(/^\P{Cc}+$/u)
  public fullName?: string;

  @IsOptional()
  @IsEnum(VehicleType)
  public vehicleType?: VehicleType;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => normalizePlate(value))
  @IsString()
  @Length(2, 32)
  @Matches(/^[A-Z0-9 -]+$/u)
  public plateNumber?: string;

  @IsOptional()
  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(999999.99)
  public maximumWeightKg?: number;
}

export class ReviewReasonDto {
  @Transform(({ value }: { value: unknown }) => normalizeText(value))
  @IsString()
  @Length(5, 500)
  @Matches(/^\P{Cc}+$/u)
  public reason!: string;
}

export class EmptyDecisionDto {}

export class RunnerApplicationFilterDto {
  @IsOptional()
  @IsEnum(RunnerApprovalStatus)
  public status?: RunnerApprovalStatus;
}
