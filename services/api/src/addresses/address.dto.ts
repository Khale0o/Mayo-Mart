import { Transform } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

const normalizeText = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : value;
const noControlCharacters = /^\P{Cc}+$/u;

export class CreateAddressDto {
  @Transform(({ value }: { value: unknown }) => normalizeText(value))
  @IsString()
  @Length(1, 80)
  @Matches(noControlCharacters)
  public label!: string;

  @Transform(({ value }: { value: unknown }) => normalizeText(value))
  @IsString()
  @Length(1, 500)
  @Matches(noControlCharacters)
  public formattedAddress!: string;

  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 6 })
  @Min(-90)
  @Max(90)
  public latitude!: number;

  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 6 })
  @Min(-180)
  @Max(180)
  public longitude!: number;
}

export class UpdateAddressDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => normalizeText(value))
  @IsString()
  @Length(1, 80)
  @Matches(noControlCharacters)
  public label?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => normalizeText(value))
  @IsString()
  @Length(1, 500)
  @Matches(noControlCharacters)
  public formattedAddress?: string;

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
}
