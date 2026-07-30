import { Transform } from 'class-transformer';
import { IsString, Length, Matches } from 'class-validator';

const normalizeText = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : value;

export class PutCustomerProfileDto {
  @Transform(({ value }: { value: unknown }) => normalizeText(value))
  @IsString()
  @Length(2, 160)
  @Matches(/^\P{Cc}+$/u, {
    message: 'fullName must not contain control characters',
  })
  public fullName!: string;
}
