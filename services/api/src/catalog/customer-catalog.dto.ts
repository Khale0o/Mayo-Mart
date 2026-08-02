import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';

const trimmed = (value: unknown): unknown => (typeof value === 'string' ? value.trim() : value);

export class AddressScopedQueryDto {
  @IsUUID('4')
  public addressId!: string;
}

export class DiscoveryQueryDto extends AddressScopedQueryDto {
  @IsOptional()
  @IsUUID('4')
  public cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  public limit = 20;
}

export const searchResultTypes = ['MERCHANT', 'PRODUCT', 'CATEGORY'] as const;
export type SearchResultType = (typeof searchResultTypes)[number];

export class SearchQueryDto extends AddressScopedQueryDto {
  @Transform(({ value }: { value: unknown }) => trimmed(value))
  @IsString()
  @Length(2, 80)
  public q!: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((entry) => entry.trim().toUpperCase())
          .filter(Boolean)
      : value,
  )
  @IsArray()
  @IsIn(searchResultTypes, { each: true })
  public types?: SearchResultType[];

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimmed(value))
  @IsString()
  @Length(1, 500)
  public cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  public limit = 20;
}

export class CatalogQueryDto extends DiscoveryQueryDto {}

export class ProductQueryDto {
  @IsUUID('4')
  public branchId!: string;
}
