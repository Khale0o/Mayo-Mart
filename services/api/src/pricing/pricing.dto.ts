import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

const trim = (value: unknown): unknown => (typeof value === 'string' ? value.trim() : value);

export class CreatePricingRuleDto {
  @Transform(({ value }: { value: unknown }) => trim(value))
  @IsString()
  @Length(1, 160)
  public name!: string;

  @IsInt()
  @Min(1)
  public version!: number;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(3, 3)
  public currency!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  public baseFee!: number;

  @IsInt()
  @Min(0)
  public includedDistanceMeters!: number;

  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  public perKilometerFee!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  public additionalStopFee!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  public shoppingServiceFee!: number;

  @IsInt()
  @Min(0)
  public freeWaitingMinutes!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  public perWaitingMinuteFee!: number;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(1)
  @Max(10)
  public routeDistanceMultiplier!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  public minimumCustomerTotal!: number;

  @IsDateString()
  public effectiveFrom!: string;

  @IsOptional()
  @IsDateString()
  public effectiveTo?: string;
}

export class UpdatePricingRuleDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trim(value))
  @IsString()
  @Length(1, 160)
  public name?: string;
  @IsOptional() @IsInt() @Min(1) public version?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) public baseFee?: number;
  @IsOptional() @IsInt() @Min(0) public includedDistanceMeters?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) public perKilometerFee?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) public additionalStopFee?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) public shoppingServiceFee?: number;
  @IsOptional() @IsInt() @Min(0) public freeWaitingMinutes?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) public perWaitingMinuteFee?: number;
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(1)
  @Max(10)
  public routeDistanceMultiplier?: number;
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  public minimumCustomerTotal?: number;
  @IsOptional() @IsDateString() public effectiveFrom?: string;
  @IsOptional() @IsDateString() public effectiveTo?: string;
}

export class EmptyPricingActionDto {}
