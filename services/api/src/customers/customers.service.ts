import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';

export interface CustomerProfileResponse {
  id: string;
  fullName: string;
  rating: number;
  createdAt: Date;
  updatedAt: Date;
}

const profileSelect = {
  id: true,
  fullName: true,
  rating: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class CustomersService {
  public constructor(private readonly prisma: PrismaService) {}

  public async getProfile(userId: string): Promise<CustomerProfileResponse> {
    const profile = await this.prisma.customerProfile.findUnique({
      where: { userId },
      select: profileSelect,
    });
    if (!profile) {
      throw new NotFoundException('Customer profile has not been created');
    }
    return this.toResponse(profile);
  }

  public async putProfile(userId: string, fullName: string): Promise<CustomerProfileResponse> {
    const profile = await this.prisma.customerProfile.upsert({
      where: { userId },
      create: { userId, fullName },
      update: { fullName },
      select: profileSelect,
    });
    return this.toResponse(profile);
  }

  private toResponse(profile: {
    id: string;
    fullName: string;
    rating: { toNumber(): number };
    createdAt: Date;
    updatedAt: Date;
  }): CustomerProfileResponse {
    return {
      ...profile,
      rating: profile.rating.toNumber(),
    };
  }
}
