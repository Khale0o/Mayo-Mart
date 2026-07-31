import { IsEnum, IsOptional, IsUUID } from 'class-validator';

export enum OfferRejectionReason {
  NOT_AVAILABLE = 'NOT_AVAILABLE',
  TOO_FAR = 'TOO_FAR',
  OTHER = 'OTHER',
}

export class RejectOfferDto {
  @IsEnum(OfferRejectionReason)
  public reasonCode!: OfferRejectionReason;
}

export class ManualAssignmentDto {
  @IsUUID('4')
  public runnerId!: string;
}

export enum AdminDispatchStatus {
  SEARCHING = 'SEARCHING',
  MANUAL_REVIEW = 'MANUAL_REVIEW',
  ASSIGNED = 'ASSIGNED',
}

export class AdminDispatchQueryDto {
  @IsOptional()
  @IsEnum(AdminDispatchStatus)
  public status?: AdminDispatchStatus;
}
