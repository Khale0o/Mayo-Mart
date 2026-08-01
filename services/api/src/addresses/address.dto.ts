import { Transform } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

export enum AddressLabelInput {
  HOME = 'HOME',
  WORK = 'WORK',
  FAMILY = 'FAMILY',
  OTHER = 'OTHER',
}

const normalizeText = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : value;
const safeText = /^[^\p{Cc}<>{}]*$/u;
const localityCode = /^[A-Z0-9][A-Z0-9_-]{1,39}$/;
const providerCode = /^[A-Z0-9][A-Z0-9_-]{1,39}$/;

const text = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => normalizeText(value));

export class CreateAddressDto {
  @IsEnum(AddressLabelInput)
  public label!: AddressLabelInput;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 40)
  @Matches(safeText)
  public customLabel?: string;

  @text()
  @IsString()
  @Matches(localityCode)
  public cityCode!: string;

  @text()
  @IsString()
  @Matches(localityCode)
  public phaseCode!: string;

  @text()
  @IsString()
  @Matches(localityCode)
  public neighborhoodCode!: string;

  @text()
  @IsString()
  @Length(2, 160)
  @Matches(safeText)
  public streetOrMarket!: string;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 40)
  @Matches(safeText)
  public building?: string;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 40)
  @Matches(safeText)
  public plot?: string;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 30)
  @Matches(safeText)
  public floor?: string;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 30)
  @Matches(safeText)
  public apartment?: string;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 160)
  @Matches(safeText)
  public landmark?: string;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 500)
  @Matches(safeText)
  public deliveryInstructions?: string;

  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 6 })
  @Min(-90)
  @Max(90)
  public latitude!: number;

  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 6 })
  @Min(-180)
  @Max(180)
  public longitude!: number;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 240)
  @Matches(safeText)
  public placeId?: string;

  @IsOptional()
  @text()
  @IsString()
  @Matches(providerCode)
  public placeProvider?: string;

  @IsOptional()
  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  public pinAccuracyMeters?: number;
}

export class UpdateAddressDto {
  @IsOptional()
  @IsEnum(AddressLabelInput)
  public label?: AddressLabelInput;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 40)
  @Matches(safeText)
  public customLabel?: string;

  @IsOptional()
  @text()
  @IsString()
  @Matches(localityCode)
  public cityCode?: string;

  @IsOptional()
  @text()
  @IsString()
  @Matches(localityCode)
  public phaseCode?: string;

  @IsOptional()
  @text()
  @IsString()
  @Matches(localityCode)
  public neighborhoodCode?: string;

  @IsOptional()
  @text()
  @IsString()
  @Length(2, 160)
  @Matches(safeText)
  public streetOrMarket?: string;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 40)
  @Matches(safeText)
  public building?: string;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 40)
  @Matches(safeText)
  public plot?: string;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 30)
  @Matches(safeText)
  public floor?: string;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 30)
  @Matches(safeText)
  public apartment?: string;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 160)
  @Matches(safeText)
  public landmark?: string;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 500)
  @Matches(safeText)
  public deliveryInstructions?: string;

  @IsOptional()
  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 6 })
  @Min(-90)
  @Max(90)
  public latitude?: number;

  @IsOptional()
  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 6 })
  @Min(-180)
  @Max(180)
  public longitude?: number;

  @IsOptional()
  @text()
  @IsString()
  @Length(1, 240)
  @Matches(safeText)
  public placeId?: string;

  @IsOptional()
  @text()
  @IsString()
  @Matches(providerCode)
  public placeProvider?: string;

  @IsOptional()
  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  public pinAccuracyMeters?: number;
}

export class CoverageCheckDto {
  @text()
  @IsString()
  @Matches(localityCode)
  public cityCode!: string;

  @text()
  @IsString()
  @Matches(localityCode)
  public phaseCode!: string;

  @text()
  @IsString()
  @Matches(localityCode)
  public neighborhoodCode!: string;

  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 6 })
  @Min(-90)
  @Max(90)
  public latitude!: number;

  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 6 })
  @Min(-180)
  @Max(180)
  public longitude!: number;
}
