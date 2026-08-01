import { createHash } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { LocationsService, type LocalitySelection } from '../locations/locations.service';
import {
  ServiceCoverageService,
  type CoverageResponse,
} from '../service-coverage/service-coverage.service';
import { type CoverageCheckDto, type CreateAddressDto, type UpdateAddressDto } from './address.dto';

const addressSelect = {
  id: true,
  label: true,
  labelKind: true,
  customLabel: true,
  cityCode: true,
  cityNameAr: true,
  phaseCode: true,
  phaseNameAr: true,
  neighborhoodCode: true,
  neighborhoodNameAr: true,
  streetOrMarket: true,
  building: true,
  plot: true,
  floor: true,
  apartment: true,
  landmark: true,
  deliveryInstructions: true,
  formattedAddress: true,
  latitude: true,
  longitude: true,
  placeId: true,
  placeProvider: true,
  pinAccuracyMeters: true,
  coverageState: true,
  isDefault: true,
  lastValidatedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.AddressSelect;

type SelectedAddress = Prisma.AddressGetPayload<{ select: typeof addressSelect }>;

export interface AddressResponse {
  id: string;
  label: string;
  customLabel: string | null;
  cityCode: string | null;
  cityNameAr: string | null;
  phaseCode: string | null;
  phaseNameAr: string | null;
  neighborhoodCode: string | null;
  neighborhoodNameAr: string | null;
  streetOrMarket: string | null;
  building: string | null;
  plot: string | null;
  floor: string | null;
  apartment: string | null;
  landmark: string | null;
  deliveryInstructions: string | null;
  formattedAddress: string;
  latitude: number;
  longitude: number;
  placeId: string | null;
  placeProvider: string | null;
  pinAccuracyMeters: number | null;
  coverage: CoverageResponse | null;
  isDefault: boolean;
  lastValidatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StructuredAddress {
  label: 'HOME' | 'WORK' | 'FAMILY' | 'OTHER';
  customLabel?: string;
  cityCode: string;
  phaseCode: string;
  neighborhoodCode: string;
  streetOrMarket: string;
  building?: string;
  plot?: string;
  floor?: string;
  apartment?: string;
  landmark?: string;
  deliveryInstructions?: string;
  latitude: number;
  longitude: number;
  placeId?: string;
  placeProvider?: string;
  pinAccuracyMeters?: number;
}

@Injectable()
export class AddressesService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly coverage: ServiceCoverageService,
    private readonly locations: LocationsService,
  ) {}

  public async list(userId: string): Promise<AddressResponse[]> {
    const addresses = await this.prisma.address.findMany({
      where: { customer: { userId }, deletedAt: null },
      select: addressSelect,
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
    });
    return addresses.map((address) => this.toResponse(address));
  }

  public async get(userId: string, addressId: string): Promise<AddressResponse> {
    const address = await this.prisma.address.findFirst({
      where: { id: addressId, customer: { userId }, deletedAt: null },
      select: addressSelect,
    });
    if (!address) throw new NotFoundException('Address not found');
    return this.toResponse(address);
  }

  public async create(
    userId: string,
    idempotencyKey: string,
    body: CreateAddressDto,
  ): Promise<AddressResponse> {
    this.assertIdempotencyKey(idempotencyKey);
    this.assertStructured(body);
    const fingerprint = this.fingerprint(body);
    return this.prisma.$transaction(
      async (transaction) => {
        const customerId = await this.lockCustomer(transaction, userId);
        const replay = await transaction.address.findUnique({
          where: { customerId_idempotencyKey: { customerId, idempotencyKey } },
          select: { ...addressSelect, requestFingerprint: true, deletedAt: true },
        });
        if (replay) {
          if (replay.requestFingerprint !== fingerprint || replay.deletedAt) {
            throw new ConflictException('Idempotency key was already used');
          }
          return this.toResponse(replay);
        }

        const locality = await this.locations.validateSelection(
          body.cityCode,
          body.phaseCode,
          body.neighborhoodCode,
          transaction,
        );
        const coverage = await this.coverage.check(body.latitude, body.longitude, transaction);
        const activeCount = await transaction.address.count({
          where: { customerId, deletedAt: null },
        });
        const now = new Date();
        const address = await transaction.address.create({
          data: {
            customerId,
            label: body.label,
            labelKind: body.label,
            customLabel: body.customLabel,
            ...locality,
            streetOrMarket: body.streetOrMarket,
            building: body.building,
            plot: body.plot,
            floor: body.floor,
            apartment: body.apartment,
            landmark: body.landmark,
            deliveryInstructions: body.deliveryInstructions,
            formattedAddress: this.formatAddress(body, locality),
            latitude: body.latitude,
            longitude: body.longitude,
            placeId: body.placeId,
            placeProvider: body.placeProvider,
            pinAccuracyMeters: body.pinAccuracyMeters,
            coverageState: coverage.state,
            isDefault: activeCount === 0,
            idempotencyKey,
            requestFingerprint: fingerprint,
            lastValidatedAt: now,
          },
          select: addressSelect,
        });
        return this.toResponse(address);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  public async update(
    userId: string,
    addressId: string,
    body: UpdateAddressDto,
  ): Promise<AddressResponse> {
    if (Object.values(body).every((value) => value === undefined)) {
      throw new BadRequestException('At least one address field is required');
    }
    return this.prisma.$transaction(
      async (transaction) => {
        const customerId = await this.lockCustomer(transaction, userId);
        const existing = await transaction.address.findFirst({
          where: { id: addressId, customerId, deletedAt: null },
          select: addressSelect,
        });
        if (!existing) throw new NotFoundException('Address not found');
        const merged = this.merge(existing, body);
        this.assertStructured(merged);
        const locality = await this.locations.validateSelection(
          merged.cityCode,
          merged.phaseCode,
          merged.neighborhoodCode,
          transaction,
        );
        const mustRevalidate =
          body.latitude !== undefined ||
          body.longitude !== undefined ||
          body.cityCode !== undefined ||
          body.phaseCode !== undefined ||
          body.neighborhoodCode !== undefined;
        const checked = mustRevalidate
          ? await this.coverage.check(merged.latitude, merged.longitude, transaction)
          : null;
        const address = await transaction.address.update({
          where: { id: existing.id },
          data: {
            label: merged.label,
            labelKind: merged.label,
            customLabel: merged.customLabel,
            ...locality,
            streetOrMarket: merged.streetOrMarket,
            building: merged.building,
            plot: merged.plot,
            floor: merged.floor,
            apartment: merged.apartment,
            landmark: merged.landmark,
            deliveryInstructions: merged.deliveryInstructions,
            formattedAddress: this.formatAddress(merged, locality),
            latitude: merged.latitude,
            longitude: merged.longitude,
            placeId: merged.placeId,
            placeProvider: merged.placeProvider,
            pinAccuracyMeters: merged.pinAccuracyMeters,
            ...(checked ? { coverageState: checked.state, lastValidatedAt: new Date() } : {}),
          },
          select: addressSelect,
        });
        return this.toResponse(address);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  public async setDefault(userId: string, addressId: string): Promise<AddressResponse> {
    return this.prisma.$transaction(
      async (transaction) => {
        const customerId = await this.lockCustomer(transaction, userId);
        const target = await transaction.address.findFirst({
          where: { id: addressId, customerId, deletedAt: null },
          select: addressSelect,
        });
        if (!target) throw new NotFoundException('Address not found');
        if (target.isDefault) return this.toResponse(target);
        await transaction.address.updateMany({
          where: { customerId, deletedAt: null, isDefault: true },
          data: { isDefault: false },
        });
        return this.toResponse(
          await transaction.address.update({
            where: { id: target.id },
            data: { isDefault: true },
            select: addressSelect,
          }),
        );
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  public async remove(userId: string, addressId: string): Promise<void> {
    await this.prisma.$transaction(
      async (transaction) => {
        const customerId = await this.lockCustomer(transaction, userId);
        const existing = await transaction.address.findFirst({
          where: { id: addressId, customerId, deletedAt: null },
          select: { id: true, isDefault: true },
        });
        if (!existing) throw new NotFoundException('Address not found');
        await transaction.address.update({
          where: { id: existing.id },
          data: { deletedAt: new Date(), isDefault: false },
        });
        if (existing.isDefault) {
          const replacement = await transaction.address.findFirst({
            where: { customerId, deletedAt: null },
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            select: { id: true },
          });
          if (replacement) {
            await transaction.address.update({
              where: { id: replacement.id },
              data: { isDefault: true },
            });
          }
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  public async checkCoverage(body: CoverageCheckDto): Promise<CoverageResponse> {
    await this.locations.validateSelection(body.cityCode, body.phaseCode, body.neighborhoodCode);
    return this.coverage.check(body.latitude, body.longitude);
  }

  private async lockCustomer(
    transaction: Prisma.TransactionClient,
    userId: string,
  ): Promise<string> {
    const profiles = await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "customer_profiles" WHERE "user_id" = ${userId}::uuid FOR UPDATE
    `;
    const customerId = profiles[0]?.id;
    if (!customerId) {
      throw new BadRequestException('Create a customer profile before saving an address');
    }
    return customerId;
  }

  private assertStructured(body: StructuredAddress): void {
    if (body.label === 'OTHER' ? !body.customLabel : body.customLabel !== undefined) {
      throw new BadRequestException({
        code: 'ADDRESS_CUSTOM_LABEL_INVALID',
        field: 'customLabel',
        message: 'Custom label is valid only with OTHER',
      });
    }
    if (!body.building && !body.plot) {
      throw new BadRequestException({
        code: 'ADDRESS_BUILDING_OR_PLOT_REQUIRED',
        field: 'building',
        message: 'Building or plot is required',
      });
    }
    if (body.placeId && !body.placeProvider) {
      throw new BadRequestException({
        code: 'ADDRESS_PLACE_PROVIDER_REQUIRED',
        field: 'placeProvider',
        message: 'Place provider is required with place ID',
      });
    }
  }

  private merge(existing: SelectedAddress, body: UpdateAddressDto): StructuredAddress {
    const required = <T>(value: T | null, field: string): T => {
      if (value === null) {
        throw new BadRequestException({
          code: 'LEGACY_ADDRESS_REQUIRES_STRUCTURED_UPGRADE',
          field,
          message: 'Legacy address must be upgraded with all structured fields',
        });
      }
      return value;
    };
    return {
      label: body.label ?? required(existing.labelKind, 'label'),
      customLabel: body.customLabel ?? existing.customLabel ?? undefined,
      cityCode: body.cityCode ?? required(existing.cityCode, 'cityCode'),
      phaseCode: body.phaseCode ?? required(existing.phaseCode, 'phaseCode'),
      neighborhoodCode:
        body.neighborhoodCode ?? required(existing.neighborhoodCode, 'neighborhoodCode'),
      streetOrMarket: body.streetOrMarket ?? required(existing.streetOrMarket, 'streetOrMarket'),
      building: body.building ?? existing.building ?? undefined,
      plot: body.plot ?? existing.plot ?? undefined,
      floor: body.floor ?? existing.floor ?? undefined,
      apartment: body.apartment ?? existing.apartment ?? undefined,
      landmark: body.landmark ?? existing.landmark ?? undefined,
      deliveryInstructions: body.deliveryInstructions ?? existing.deliveryInstructions ?? undefined,
      latitude: body.latitude ?? existing.latitude.toNumber(),
      longitude: body.longitude ?? existing.longitude.toNumber(),
      placeId: body.placeId ?? existing.placeId ?? undefined,
      placeProvider: body.placeProvider ?? existing.placeProvider ?? undefined,
      pinAccuracyMeters:
        body.pinAccuracyMeters ?? existing.pinAccuracyMeters?.toNumber() ?? undefined,
    };
  }

  private formatAddress(body: StructuredAddress, locality: LocalitySelection): string {
    return [
      locality.cityNameAr,
      locality.phaseNameAr,
      locality.neighborhoodNameAr,
      body.streetOrMarket,
      body.building ? `مبنى ${body.building}` : undefined,
      body.plot ? `قطعة ${body.plot}` : undefined,
      body.floor ? `الدور ${body.floor}` : undefined,
      body.apartment ? `شقة ${body.apartment}` : undefined,
      body.landmark,
    ]
      .filter((part): part is string => Boolean(part))
      .join('، ');
  }

  private fingerprint(body: CreateAddressDto): string {
    return createHash('sha256')
      .update(
        JSON.stringify([
          body.label,
          body.customLabel,
          body.cityCode,
          body.phaseCode,
          body.neighborhoodCode,
          body.streetOrMarket,
          body.building,
          body.plot,
          body.floor,
          body.apartment,
          body.landmark,
          body.deliveryInstructions,
          body.latitude,
          body.longitude,
          body.placeId,
          body.placeProvider,
          body.pinAccuracyMeters,
        ]),
      )
      .digest('hex');
  }

  private assertIdempotencyKey(key: string): void {
    if (!/^[\w.:-]{8,160}$/u.test(key)) {
      throw new BadRequestException('Idempotency-Key must contain 8 to 160 safe characters');
    }
  }

  private toResponse(address: SelectedAddress): AddressResponse {
    return {
      id: address.id,
      label: address.labelKind ?? address.label,
      customLabel: address.customLabel,
      cityCode: address.cityCode,
      cityNameAr: address.cityNameAr,
      phaseCode: address.phaseCode,
      phaseNameAr: address.phaseNameAr,
      neighborhoodCode: address.neighborhoodCode,
      neighborhoodNameAr: address.neighborhoodNameAr,
      streetOrMarket: address.streetOrMarket,
      building: address.building,
      plot: address.plot,
      floor: address.floor,
      apartment: address.apartment,
      landmark: address.landmark,
      deliveryInstructions: address.deliveryInstructions,
      formattedAddress: address.formattedAddress,
      latitude: address.latitude.toNumber(),
      longitude: address.longitude.toNumber(),
      placeId: address.placeId,
      placeProvider: address.placeProvider,
      pinAccuracyMeters: address.pinAccuracyMeters?.toNumber() ?? null,
      coverage: address.coverageState
        ? { state: address.coverageState, reasonCode: this.coverageReason(address.coverageState) }
        : null,
      isDefault: address.isDefault,
      lastValidatedAt: address.lastValidatedAt,
      createdAt: address.createdAt,
      updatedAt: address.updatedAt,
    };
  }

  private coverageReason(
    state: NonNullable<SelectedAddress['coverageState']>,
  ): CoverageResponse['reasonCode'] {
    if (state === 'AVAILABLE') return 'COVERAGE_AVAILABLE';
    if (state === 'COMING_SOON') return 'COVERAGE_COMING_SOON';
    if (state === 'TEMPORARILY_UNAVAILABLE') return 'COVERAGE_TEMPORARILY_UNAVAILABLE';
    return 'COVERAGE_OUTSIDE_SERVICE_AREA';
  }
}
