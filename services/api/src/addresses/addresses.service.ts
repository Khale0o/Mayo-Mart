import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import { ServiceCoverageService } from '../service-coverage/service-coverage.service';
import type { CreateAddressDto, UpdateAddressDto } from './address.dto';

export interface AddressResponse {
  id: string;
  label: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
  createdAt: Date;
  updatedAt: Date;
}

const addressSelect = {
  id: true,
  label: true,
  formattedAddress: true,
  latitude: true,
  longitude: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class AddressesService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly coverage: ServiceCoverageService,
  ) {}

  public async list(userId: string): Promise<AddressResponse[]> {
    const addresses = await this.prisma.address.findMany({
      where: { customer: { userId } },
      select: addressSelect,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return addresses.map((address) => this.toResponse(address));
  }

  public async create(userId: string, body: CreateAddressDto): Promise<AddressResponse> {
    return this.prisma.$transaction(async (transaction) => {
      const profile = await transaction.customerProfile.findUnique({
        where: { userId },
        select: { id: true },
      });
      if (!profile) {
        throw new BadRequestException('Create a customer profile before saving an address');
      }
      await this.coverage.requireActiveCoverage(body.latitude, body.longitude, transaction);
      const address = await transaction.address.create({
        data: {
          customerId: profile.id,
          label: body.label,
          formattedAddress: body.formattedAddress,
          latitude: body.latitude,
          longitude: body.longitude,
        },
        select: addressSelect,
      });
      return this.toResponse(address);
    });
  }

  public async update(
    userId: string,
    addressId: string,
    body: UpdateAddressDto,
  ): Promise<AddressResponse> {
    if (Object.values(body).every((value) => value === undefined)) {
      throw new BadRequestException('At least one address field is required');
    }

    return this.prisma.$transaction(async (transaction) => {
      const existing = await transaction.address.findFirst({
        where: { id: addressId, customer: { userId } },
        select: addressSelect,
      });
      if (!existing) {
        throw new NotFoundException('Address not found');
      }

      const latitude = body.latitude ?? existing.latitude.toNumber();
      const longitude = body.longitude ?? existing.longitude.toNumber();
      await this.coverage.requireActiveCoverage(latitude, longitude, transaction);
      const address = await transaction.address.update({
        where: { id: existing.id },
        data: {
          ...(body.label !== undefined ? { label: body.label } : {}),
          ...(body.formattedAddress !== undefined
            ? { formattedAddress: body.formattedAddress }
            : {}),
          ...(body.latitude !== undefined ? { latitude: body.latitude } : {}),
          ...(body.longitude !== undefined ? { longitude: body.longitude } : {}),
        },
        select: addressSelect,
      });
      return this.toResponse(address);
    });
  }

  public async remove(userId: string, addressId: string): Promise<void> {
    const deleted = await this.prisma.address.deleteMany({
      where: { id: addressId, customer: { userId } },
    });
    if (deleted.count !== 1) {
      throw new NotFoundException('Address not found');
    }
  }

  private toResponse(address: {
    id: string;
    label: string;
    formattedAddress: string;
    latitude: { toNumber(): number };
    longitude: { toNumber(): number };
    createdAt: Date;
    updatedAt: Date;
  }): AddressResponse {
    return {
      ...address,
      latitude: address.latitude.toNumber(),
      longitude: address.longitude.toNumber(),
    };
  }
}
