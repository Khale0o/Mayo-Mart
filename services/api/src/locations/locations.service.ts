import { BadRequestException, Injectable } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import type { Prisma } from '../generated/prisma/client';

export const MAYO_15_CITY_CODE = 'MAYO_15';

type LocalityClient = Pick<Prisma.TransactionClient, 'city' | 'phase' | 'neighborhood'>;

export interface LocalityResponse {
  code: string;
  nameAr: string;
  classification: string;
}

export interface LocalitySelection {
  cityCode: string;
  cityNameAr: string;
  phaseCode: string;
  phaseNameAr: string;
  neighborhoodCode: string;
  neighborhoodNameAr: string;
}

@Injectable()
export class LocationsService {
  public constructor(private readonly prisma: PrismaService) {}

  public listPhases(): Promise<LocalityResponse[]> {
    return this.prisma.phase.findMany({
      where: { cityCode: MAYO_15_CITY_CODE, status: 'ACTIVE' },
      select: { code: true, nameAr: true, classification: true },
      orderBy: [{ nameAr: 'asc' }, { code: 'asc' }],
    });
  }

  public async listNeighborhoods(phaseCode: string): Promise<LocalityResponse[]> {
    const phase = await this.prisma.phase.findFirst({
      where: { code: phaseCode, cityCode: MAYO_15_CITY_CODE, status: 'ACTIVE' },
      select: { code: true },
    });
    if (!phase) this.invalid('phaseCode');
    return this.prisma.neighborhood.findMany({
      where: { phaseCode, status: 'ACTIVE' },
      select: { code: true, nameAr: true, classification: true },
      orderBy: [{ nameAr: 'asc' }, { code: 'asc' }],
    });
  }

  public async validateSelection(
    cityCode: string,
    phaseCode: string,
    neighborhoodCode: string,
    transaction?: LocalityClient,
  ): Promise<LocalitySelection> {
    if (cityCode !== MAYO_15_CITY_CODE) this.invalid('cityCode');
    const database = transaction ?? this.prisma;
    const city = await database.city.findFirst({
      where: { code: cityCode, status: 'ACTIVE' },
      select: { code: true, nameAr: true },
    });
    if (!city) this.invalid('cityCode');
    const phase = await database.phase.findFirst({
      where: { code: phaseCode, cityCode, status: 'ACTIVE' },
      select: { code: true, nameAr: true },
    });
    if (!phase) this.invalid('phaseCode');
    const neighborhood = await database.neighborhood.findFirst({
      where: { code: neighborhoodCode, phaseCode, status: 'ACTIVE' },
      select: { code: true, nameAr: true },
    });
    if (!neighborhood) this.invalid('neighborhoodCode');
    return {
      cityCode: city.code,
      cityNameAr: city.nameAr,
      phaseCode: phase.code,
      phaseNameAr: phase.nameAr,
      neighborhoodCode: neighborhood.code,
      neighborhoodNameAr: neighborhood.nameAr,
    };
  }

  private invalid(field: string): never {
    throw new BadRequestException({
      code: 'ADDRESS_LOCALITY_INVALID',
      field,
      message: 'Selected locality is unavailable',
    });
  }
}
