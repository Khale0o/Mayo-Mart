export interface RunnerApplicationResponse {
  id: string;
  userId: string;
  fullName: string;
  approvalStatus: string;
  availabilityStatus: string;
  submittedAt: Date;
  reviewedAt: Date | null;
  reviewReason: string | null;
  vehicle: {
    id: string;
    type: string;
    plateNumber: string;
    maximumWeightKg: number | null;
    status: string;
  };
}
