import { Buffer } from 'node:buffer';

import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { PrismaService } from '../database/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { BranchHoursService } from './branch-hours.service';
import { normalizeCatalogSearch } from './catalog-search';
import type {
  CatalogQueryDto,
  DiscoveryQueryDto,
  SearchQueryDto,
  SearchResultType,
} from './customer-catalog.dto';

const categorySelect = {
  id: true,
  code: true,
  nameAr: true,
  nameEn: true,
  sortPosition: true,
  iconMediaRef: true,
  parentId: true,
} satisfies Prisma.CategorySelect;

const hoursSelect = {
  timeZone: true,
  temporaryClosedFrom: true,
  temporaryClosedUntil: true,
  scheduleVerifiedAt: true,
  openingIntervals: {
    select: {
      dayOfWeek: true,
      opensAtMinute: true,
      closesAtMinute: true,
      isOvernight: true,
    },
  },
  hoursExceptions: {
    select: {
      localDate: true,
      isClosed: true,
      intervals: {
        select: { opensAtMinute: true, closesAtMinute: true, isOvernight: true },
      },
    },
  },
} satisfies Prisma.MerchantBranchSelect;

const branchSelect = {
  id: true,
  merchantId: true,
  nameAr: true,
  branchCode: true,
  addressDisplayAr: true,
  availabilityState: true,
  minimumOrderMinor: true,
  preparationMinMinutes: true,
  preparationMaxMinutes: true,
  temporaryClosureReasonCode: true,
  supportedOrderChannels: true,
  verifiedAt: true,
  catalogVersion: true,
  merchant: {
    select: {
      id: true,
      nameAr: true,
      nameEn: true,
      description: true,
      logoMediaRef: true,
      verificationClassification: true,
      primaryCategory: { select: categorySelect },
    },
  },
  ...hoursSelect,
} satisfies Prisma.MerchantBranchSelect;

type SelectedBranch = Prisma.MerchantBranchGetPayload<{ select: typeof branchSelect }>;

interface SearchItem {
  type: SearchResultType;
  id: string;
  nameAr: string;
  categoryCode?: string;
  merchantId?: string;
  branchId?: string;
  priceMinor?: number;
  currency?: 'EGP';
}

interface CatalogSectionResponse {
  id: string;
  nameAr: string;
  description: string | null;
  products: object[];
}

@Injectable()
export class CustomerCatalogService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly hours: BranchHoursService,
  ) {}

  public async categories(): Promise<object[]> {
    const categories = await this.prisma.category.findMany({
      where: { isActive: true },
      select: categorySelect,
      orderBy: [{ sortPosition: 'asc' }, { code: 'asc' }],
      take: 100,
    });
    return categories.map((category) => this.categoryResponse(category));
  }

  public async discovery(userId: string, query: DiscoveryQueryDto): Promise<object> {
    const serviceableBranchIds = await this.serviceableBranchIds(userId, query.addressId);
    if (serviceableBranchIds.length === 0) {
      return { categories: await this.categories(), branches: [], nextCursor: null };
    }
    const branches = await this.prisma.merchantBranch.findMany({
      where: {
        id: { in: serviceableBranchIds },
        availabilityState: { not: 'INACTIVE' },
        verifiedAt: { not: null },
        supportedOrderChannels: { has: 'DELIVERY' },
        merchant: this.merchantVisibility(),
      },
      select: branchSelect,
      orderBy: [
        { merchant: { discoveryPriority: 'desc' } },
        { merchant: { createdAt: 'desc' } },
        { id: 'asc' },
      ],
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const hasMore = branches.length > query.limit;
    const page = branches.slice(0, query.limit);
    return {
      categories: await this.categories(),
      branches: page.map((branch) => this.branchResponse(branch, true)),
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    };
  }

  public async merchant(userId: string, merchantId: string, addressId: string): Promise<object> {
    const serviceable = new Set(await this.serviceableBranchIds(userId, addressId));
    const merchant = await this.prisma.merchant.findFirst({
      where: { id: merchantId, ...this.merchantVisibility() },
      select: {
        id: true,
        nameAr: true,
        nameEn: true,
        description: true,
        logoMediaRef: true,
        primaryCategory: { select: categorySelect },
        discoveryCategories: {
          select: { category: { select: categorySelect } },
          orderBy: { category: { sortPosition: 'asc' } },
        },
        branches: {
          where: { availabilityState: { not: 'INACTIVE' }, verifiedAt: { not: null } },
          select: branchSelect,
          orderBy: [{ nameAr: 'asc' }, { id: 'asc' }],
          take: 50,
        },
      },
    });
    if (!merchant) throw new NotFoundException('Merchant not found');
    return {
      id: merchant.id,
      nameAr: merchant.nameAr,
      nameEn: merchant.nameEn,
      description: merchant.description,
      logoMediaRef: this.safeMedia(merchant.logoMediaRef),
      primaryCategory: this.categoryResponse(merchant.primaryCategory),
      categories: merchant.discoveryCategories.map(({ category }) =>
        this.categoryResponse(category),
      ),
      branches: merchant.branches.map((branch) =>
        this.branchResponse(branch, serviceable.has(branch.id)),
      ),
    };
  }

  public async catalog(userId: string, branchId: string, query: CatalogQueryDto): Promise<object> {
    const serviceable = new Set(await this.serviceableBranchIds(userId, query.addressId));
    const branch = await this.prisma.merchantBranch.findFirst({
      where: { id: branchId, verifiedAt: { not: null }, merchant: this.merchantVisibility() },
      select: branchSelect,
    });
    if (!branch) throw new NotFoundException('Branch not found');
    const now = new Date();
    const listings = await this.prisma.branchProductListing.findMany({
      where: {
        branchId,
        state: { in: ['AVAILABLE', 'SOLD_OUT'] },
        verifiedAt: { not: null },
        product: { state: 'ACTIVE' },
        section: {
          isActive: true,
          AND: [
            { OR: [{ activeFrom: null }, { activeFrom: { lte: now } }] },
            { OR: [{ activeUntil: null }, { activeUntil: { gt: now } }] },
          ],
        },
      },
      select: {
        id: true,
        priceMinor: true,
        currency: true,
        state: true,
        catalogVersion: true,
        sortPosition: true,
        section: {
          select: { id: true, nameAr: true, description: true, sortPosition: true },
        },
        product: {
          select: {
            id: true,
            nameAr: true,
            nameEn: true,
            description: true,
            mediaRef: true,
            category: { select: categorySelect },
          },
        },
      },
      orderBy: [{ section: { sortPosition: 'asc' } }, { sortPosition: 'asc' }, { id: 'asc' }],
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const hasMore = listings.length > query.limit;
    const page = listings.slice(0, query.limit);
    const sections = new Map<string, CatalogSectionResponse>();
    for (const listing of page) {
      let section = sections.get(listing.section.id);
      if (!section) {
        section = {
          id: listing.section.id,
          nameAr: listing.section.nameAr,
          description: listing.section.description,
          products: [],
        };
        sections.set(listing.section.id, section);
      }
      section.products.push({
        id: listing.product.id,
        listingId: listing.id,
        nameAr: listing.product.nameAr,
        nameEn: listing.product.nameEn,
        description: listing.product.description,
        mediaRef: this.safeMedia(listing.product.mediaRef),
        category: this.categoryResponse(listing.product.category),
        listingState: listing.state,
        priceMinor: listing.priceMinor,
        currency: listing.currency,
      });
    }
    return {
      branch: this.branchResponse(branch, serviceable.has(branch.id)),
      catalogVersion: branch.catalogVersion,
      sections: [...sections.values()],
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    };
  }

  public async product(productId: string, branchId: string): Promise<object> {
    const listing = await this.prisma.branchProductListing.findFirst({
      where: {
        branchId,
        productId,
        state: { in: ['AVAILABLE', 'SOLD_OUT'] },
        verifiedAt: { not: null },
        branch: { verifiedAt: { not: null }, merchant: this.merchantVisibility() },
        product: { state: 'ACTIVE' },
      },
      select: {
        id: true,
        priceMinor: true,
        currency: true,
        state: true,
        catalogVersion: true,
        product: {
          select: {
            id: true,
            nameAr: true,
            nameEn: true,
            description: true,
            mediaRef: true,
            category: { select: categorySelect },
            optionGroups: {
              where: { isActive: true },
              orderBy: [{ sortPosition: 'asc' }, { id: 'asc' }],
              select: {
                id: true,
                nameAr: true,
                selectionType: true,
                minimumSelections: true,
                maximumSelections: true,
                isRequired: true,
                options: {
                  where: { availability: { not: 'INACTIVE' } },
                  orderBy: [{ sortPosition: 'asc' }, { id: 'asc' }],
                  select: {
                    id: true,
                    nameAr: true,
                    priceDeltaMinor: true,
                    availability: true,
                    branchOverrides: {
                      where: { branchId },
                      select: { priceDeltaMinor: true, availability: true },
                      take: 1,
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!listing) throw new NotFoundException('Product not found');
    return {
      id: listing.product.id,
      listingId: listing.id,
      branchId,
      nameAr: listing.product.nameAr,
      nameEn: listing.product.nameEn,
      description: listing.product.description,
      mediaRef: this.safeMedia(listing.product.mediaRef),
      category: this.categoryResponse(listing.product.category),
      listingState: listing.state,
      priceMinor: listing.priceMinor,
      currency: listing.currency,
      catalogVersion: listing.catalogVersion,
      optionGroups: listing.product.optionGroups.map((group) => ({
        id: group.id,
        nameAr: group.nameAr,
        selectionType: group.selectionType,
        minimumSelections: group.minimumSelections,
        maximumSelections: group.maximumSelections,
        required: group.isRequired,
        options: group.options
          .map((option) => {
            const override = option.branchOverrides[0];
            return {
              id: option.id,
              nameAr: option.nameAr,
              priceDeltaMinor: override?.priceDeltaMinor ?? option.priceDeltaMinor,
              availability: override?.availability ?? option.availability,
            };
          })
          .filter((option) => option.availability !== 'INACTIVE'),
      })),
    };
  }

  public async search(userId: string, query: SearchQueryDto): Promise<object> {
    const normalized = normalizeCatalogSearch(query.q);
    if (normalized.length < 2 || normalized.length > 80) {
      throw new BadRequestException('Search query must contain 2 to 80 normalized characters');
    }
    const serviceableBranchIds = await this.serviceableBranchIds(userId, query.addressId);
    if (serviceableBranchIds.length === 0) return { results: [], nextCursor: null };
    const types = new Set(query.types ?? ['MERCHANT', 'PRODUCT', 'CATEGORY']);
    const candidates: SearchItem[] = [];

    if (types.has('MERCHANT')) {
      const merchants = await this.prisma.merchant.findMany({
        where: {
          ...this.merchantVisibility(),
          normalizedSearch: { contains: normalized, mode: 'insensitive' },
          branches: {
            some: { id: { in: serviceableBranchIds }, availabilityState: { not: 'INACTIVE' } },
          },
        },
        select: {
          id: true,
          nameAr: true,
          primaryCategory: { select: { code: true } },
          branches: { where: { id: { in: serviceableBranchIds } }, select: { id: true }, take: 1 },
        },
        orderBy: [{ normalizedSearch: 'asc' }, { id: 'asc' }],
        take: 51,
      });
      candidates.push(
        ...merchants.map((merchant) => ({
          type: 'MERCHANT' as const,
          id: merchant.id,
          nameAr: merchant.nameAr,
          categoryCode: merchant.primaryCategory.code,
          branchId: merchant.branches[0]?.id,
        })),
      );
    }
    if (types.has('PRODUCT')) {
      const listings = await this.prisma.branchProductListing.findMany({
        where: {
          branchId: { in: serviceableBranchIds },
          state: { in: ['AVAILABLE', 'SOLD_OUT'] },
          verifiedAt: { not: null },
          branch: { merchant: this.merchantVisibility() },
          product: {
            state: 'ACTIVE',
            normalizedSearch: { contains: normalized, mode: 'insensitive' },
          },
        },
        select: {
          branchId: true,
          priceMinor: true,
          currency: true,
          product: {
            select: {
              id: true,
              merchantId: true,
              nameAr: true,
              category: { select: { code: true } },
            },
          },
        },
        orderBy: [{ product: { normalizedSearch: 'asc' } }, { id: 'asc' }],
        take: 51,
      });
      candidates.push(
        ...listings.map((listing) => ({
          type: 'PRODUCT' as const,
          id: listing.product.id,
          nameAr: listing.product.nameAr,
          merchantId: listing.product.merchantId,
          branchId: listing.branchId,
          categoryCode: listing.product.category.code,
          priceMinor: listing.priceMinor,
          currency: listing.currency as 'EGP',
        })),
      );
    }
    if (types.has('CATEGORY')) {
      const categories = await this.prisma.category.findMany({
        where: {
          isActive: true,
          normalizedSearch: { contains: normalized, mode: 'insensitive' },
          OR: [
            {
              primaryMerchants: {
                some: {
                  ...this.merchantVisibility(),
                  branches: { some: { id: { in: serviceableBranchIds } } },
                },
              },
            },
            {
              discoveryLinks: {
                some: {
                  merchant: {
                    ...this.merchantVisibility(),
                    branches: { some: { id: { in: serviceableBranchIds } } },
                  },
                },
              },
            },
          ],
        },
        select: { id: true, code: true, nameAr: true },
        orderBy: [{ normalizedSearch: 'asc' }, { id: 'asc' }],
        take: 51,
      });
      candidates.push(
        ...categories.map((category) => ({
          type: 'CATEGORY' as const,
          id: category.id,
          nameAr: category.nameAr,
          categoryCode: category.code,
        })),
      );
    }

    const typeOrder = new Map<SearchResultType, number>([
      ['MERCHANT', 0],
      ['PRODUCT', 1],
      ['CATEGORY', 2],
    ]);
    candidates.sort(
      (left, right) =>
        normalizeCatalogSearch(left.nameAr).localeCompare(
          normalizeCatalogSearch(right.nameAr),
          'en',
        ) ||
        (typeOrder.get(left.type) ?? 9) - (typeOrder.get(right.type) ?? 9) ||
        left.id.localeCompare(right.id),
    );
    const after = query.cursor ? this.decodeSearchCursor(query.cursor) : null;
    const filtered = after ? candidates.filter((item) => this.searchKey(item) > after) : candidates;
    const page = filtered.slice(0, query.limit);
    return {
      results: page,
      nextCursor:
        filtered.length > query.limit && page.length > 0
          ? this.encodeSearchCursor(this.searchKey(page.at(-1)!))
          : null,
    };
  }

  private merchantVisibility(): Prisma.MerchantWhereInput {
    const demoEnabled =
      this.config.get<string>('APP_ENV') === 'development' &&
      this.config.get<boolean>('CATALOG_DEMO_DATA_ENABLED', false);
    return {
      state: 'ACTIVE',
      verificationClassification: demoEnabled ? { in: ['VERIFIED', 'DEMO'] } : 'VERIFIED',
      ...(demoEnabled ? {} : { verifiedAt: { not: null } }),
    };
  }

  private async serviceableBranchIds(userId: string, addressId: string): Promise<string[]> {
    const address = await this.prisma.address.findFirst({
      where: { id: addressId, customer: { userId }, deletedAt: null },
      select: { cityCode: true, coverageState: true, latitude: true, longitude: true },
    });
    if (!address) throw new NotFoundException('Address not found');
    if (!address.cityCode || address.coverageState !== 'AVAILABLE') return [];
    const rows = await this.prisma.$queryRaw<Array<{ branchId: string }>>(Prisma.sql`
      SELECT DISTINCT association."branch_id" AS "branchId"
      FROM "branch_service_zones" association
      JOIN "service_zones" zone ON zone."id" = association."service_zone_id"
      WHERE zone."status" = 'ACTIVE'::"service_zone_status"
        AND zone."coverage_state" = 'AVAILABLE'::"coverage_state"
        AND zone."city_code" = ${address.cityCode}
        AND ST_Covers(
          zone."boundary",
          ST_SetSRID(ST_MakePoint(${address.longitude.toNumber()}, ${address.latitude.toNumber()}), 4326)
        )
      ORDER BY association."branch_id"
    `);
    return rows.map((row) => row.branchId);
  }

  private branchResponse(branch: SelectedBranch, serviceable: boolean): object {
    const opening = this.hours.evaluate(branch);
    const orderable =
      serviceable &&
      branch.merchant.verificationClassification === 'VERIFIED' &&
      branch.availabilityState === 'OPEN' &&
      opening.openNow;
    return {
      id: branch.id,
      merchant: {
        id: branch.merchant.id,
        nameAr: branch.merchant.nameAr,
        nameEn: branch.merchant.nameEn,
        description: branch.merchant.description,
        logoMediaRef: this.safeMedia(branch.merchant.logoMediaRef),
        primaryCategory: this.categoryResponse(branch.merchant.primaryCategory),
      },
      nameAr: branch.nameAr,
      branchCode: branch.branchCode,
      addressDisplayAr: branch.addressDisplayAr,
      availabilityState: branch.availabilityState,
      openNow: opening.openNow,
      nextOpeningAt: opening.nextOpeningAt,
      serviceable,
      orderable,
      minimumOrderMinor: branch.minimumOrderMinor,
      currency: 'EGP',
      preparationMinutes: {
        minimum: branch.preparationMinMinutes,
        maximum: branch.preparationMaxMinutes,
      },
      supportedOrderChannels: branch.supportedOrderChannels,
      temporaryClosureReasonCode: branch.temporaryClosureReasonCode,
      catalogVersion: branch.catalogVersion,
    };
  }

  private categoryResponse(category: {
    id: string;
    code: string;
    nameAr: string;
    nameEn: string | null;
    sortPosition: number;
    iconMediaRef: string | null;
    parentId: string | null;
  }): object {
    return {
      id: category.id,
      code: category.code,
      nameAr: category.nameAr,
      nameEn: category.nameEn,
      parentId: category.parentId,
      sortPosition: category.sortPosition,
      iconMediaRef: this.safeMedia(category.iconMediaRef),
    };
  }

  private safeMedia(value: string | null): string | null {
    return value && /^media:\/\/approved\/[a-zA-Z0-9/_-]{1,200}$/u.test(value) ? value : null;
  }

  private searchKey(item: SearchItem): string {
    const typeRank = item.type === 'MERCHANT' ? '0' : item.type === 'PRODUCT' ? '1' : '2';
    return `${normalizeCatalogSearch(item.nameAr)}\u0000${typeRank}\u0000${item.id}`;
  }

  private encodeSearchCursor(value: string): string {
    return Buffer.from(value, 'utf8').toString('base64url');
  }

  private decodeSearchCursor(value: string): string {
    try {
      const decoded = Buffer.from(value, 'base64url').toString('utf8');
      if (!decoded.includes('\u0000') || this.encodeSearchCursor(decoded) !== value)
        throw new Error();
      return decoded;
    } catch {
      throw new BadRequestException('Invalid search cursor');
    }
  }
}
