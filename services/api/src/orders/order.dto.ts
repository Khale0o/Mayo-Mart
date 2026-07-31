import { Type, Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

import { OrderStatus, StopTaskType, SubstitutionPolicy } from '../generated/prisma/enums';

const text = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : value;

export class StopItemInputDto {
  @Transform(({ value }: { value: unknown }) => text(value))
  @IsString()
  @Length(1, 200)
  public name!: string;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  public quantity!: number;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => text(value))
  @IsString()
  @Length(1, 500)
  public notes?: string;

  @IsOptional()
  @IsEnum(SubstitutionPolicy)
  public substitutionPolicy?: SubstitutionPolicy;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  public estimatedAmount?: number;
}

export class OrderStopInputDto {
  @IsInt()
  @Min(1)
  @Max(3)
  public sequence!: number;

  @IsEnum(StopTaskType)
  public taskType!: StopTaskType;

  @Transform(({ value }: { value: unknown }) => text(value))
  @IsString()
  @Length(1, 160)
  public title!: string;

  @Transform(({ value }: { value: unknown }) => text(value))
  @IsString()
  @Length(1, 500)
  public formattedAddress!: string;

  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-90)
  @Max(90)
  public latitude!: number;

  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-180)
  @Max(180)
  public longitude!: number;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => text(value))
  @IsString()
  @Length(1, 1000)
  public customerInstructions?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  public estimatedPurchaseAmount?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StopItemInputDto)
  public items?: StopItemInputDto[];
}

export class OrderDraftDto {
  @IsOptional()
  @IsUUID('4')
  public deliveryAddressId?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => text(value))
  @IsString()
  @Length(1, 500)
  public deliveryFormattedAddress?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-90)
  @Max(90)
  public deliveryLatitude?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-180)
  @Max(180)
  public deliveryLongitude?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => OrderStopInputDto)
  public stops!: OrderStopInputDto[];
}

export class CancelOrderDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => text(value))
  @IsString()
  @Length(1, 500)
  public reason?: string;
}

export class OrderListQueryDto {
  @IsOptional()
  @IsEnum(OrderStatus)
  public status?: OrderStatus;

  @IsOptional()
  @IsUUID('4')
  public cursor?: string;
}

export class EmptyQuoteDto {}
