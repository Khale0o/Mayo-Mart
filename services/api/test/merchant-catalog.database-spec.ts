import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { FirebaseTokenVerifier } from '../src/auth/firebase-token-verifier.service';
import { TOKEN_VERIFIER, type TokenIdentity, type TokenVerifier } from '../src/auth/token-verifier';
import { PrismaService } from '../src/database/prisma.service';

class FakeTokenVerifier implements TokenVerifier {
  public verify(token: string): Promise<TokenIdentity> {
    const identity = identities.get(token);
    return identity ? Promise.resolve(identity) : Promise.reject(new Error('invalid token'));
  }
}

const identities = new Map<string, TokenIdentity>();

interface TestContext {
  userId: string;
  otherUserId: string;
  token: string;
  addressId: string;
  outsideAddressId: string;
  unavailableAddressId: string;
  otherAddressId: string;
  categoryId: string;
  inactiveCategoryId: string;
  merchantId: string;
  branchId: string;
  secondBranchId: string;
  productId: string;
  soldOutProductId: string;
}

describe('merchant/catalog Customer API database integration', () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let context: TestContext;
  const suffix = randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase();
  const phaseCode = `CAT_PHASE_${suffix}`;
  const neighborhoodCode = `CAT_NEIGHBORHOOD_${suffix}`;
  const zoneId = randomUUID();
  const categoryIds: string[] = [];
  const merchantIds: string[] = [];
  const productIds: string[] = [];
  const userIds: string[] = [];

  const auth = (): { Authorization: string } => ({ Authorization: `Bearer ${context.token}` });
  const responseBody = <T>(response: request.Response): T => response.body as T;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TOKEN_VERIFIER)
      .useValue(new FakeTokenVerifier())
      .overrideProvider(FirebaseTokenVerifier)
      .useValue({})
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(
      new ValidationPipe({ forbidNonWhitelisted: true, transform: true, whitelist: true }),
    );
    await app.init();
    server = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
    context = await createFixture();
  });

  afterAll(async () => {
    if (!prisma) {
      if (app) await app.close();
      return;
    }
    await prisma.merchantBranch.deleteMany({ where: { merchantId: { in: merchantIds } } });
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
    await prisma.merchant.deleteMany({ where: { id: { in: merchantIds } } });
    await prisma.category.deleteMany({ where: { id: { in: categoryIds } } });
    await prisma.address.deleteMany({ where: { customer: { userId: { in: userIds } } } });
    await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$executeRaw`DELETE FROM "service_zones" WHERE "id" = ${zoneId}::uuid`;
    await prisma.neighborhood.delete({ where: { code: neighborhoodCode } });
    await prisma.phase.delete({ where: { code: phaseCode } });
    await app.close();
  });

  it('lists only active categories in stable operator order', async () => {
    const response = await request(server).get('/v1/customer/categories').set(auth()).expect(200);
    const categories = responseBody<Array<{ id: string; sortPosition: number }>>(response);
    expect(categories.some((category) => category.id === context.categoryId)).toBe(true);
    expect(categories.some((category) => category.id === context.inactiveCategoryId)).toBe(false);
    expect(categories.map((category) => category.sortPosition)).toEqual(
      [...categories.map((category) => category.sortPosition)].sort((a, b) => a - b),
    );
  });

  it('discovers verified active serviceable branches with bounded deterministic pagination', async () => {
    const first = await request(server)
      .get(`/v1/customer/discovery?addressId=${context.addressId}&limit=1`)
      .set(auth())
      .expect(200);
    const body = responseBody<{ branches: Array<Record<string, unknown>>; nextCursor: string }>(
      first,
    );
    expect(body.branches).toHaveLength(1);
    expect(body.nextCursor).toBeTruthy();
    const second = await request(server)
      .get(
        `/v1/customer/discovery?addressId=${context.addressId}&limit=1&cursor=${body.nextCursor}`,
      )
      .set(auth())
      .expect(200);
    expect(responseBody<{ branches: unknown[] }>(second).branches).toHaveLength(1);
  });

  it('excludes DEMO, stale-review, and inactive merchants from production-style discovery', async () => {
    const response = await request(server)
      .get(`/v1/customer/discovery?addressId=${context.addressId}&limit=50`)
      .set(auth())
      .expect(200);
    const serialized = JSON.stringify(response.body);
    expect(serialized).not.toContain('DEMO merchant');
    expect(serialized).not.toContain('STALE merchant');
    expect(serialized).not.toContain('INACTIVE merchant');
  });

  it('returns safely empty discovery for outside or unavailable addresses', async () => {
    for (const addressId of [context.outsideAddressId, context.unavailableAddressId]) {
      const response = await request(server)
        .get(`/v1/customer/discovery?addressId=${addressId}`)
        .set(auth())
        .expect(200);
      expect(responseBody<{ branches: unknown[] }>(response).branches).toEqual([]);
    }
  });

  it("rejects another Customer's selected address", async () => {
    await request(server)
      .get(`/v1/customer/discovery?addressId=${context.otherAddressId}`)
      .set(auth())
      .expect(404);
  });

  it('returns merchant branches with server-owned serviceability and no private geometry', async () => {
    const response = await request(server)
      .get(`/v1/customer/merchants/${context.merchantId}?addressId=${context.addressId}`)
      .set(auth())
      .expect(200);
    const serialized = JSON.stringify(response.body);
    expect(serialized).toContain('serviceable');
    expect(serialized).not.toContain('latitude');
    expect(serialized).not.toContain('longitude');
    expect(serialized).not.toContain('serviceZone');
    expect(serialized).not.toContain('verificationClassification');
  });

  it('orders sections, represents sold-out products, and excludes hidden listings', async () => {
    const response = await request(server)
      .get(`/v1/customer/branches/${context.branchId}/catalog?addressId=${context.addressId}`)
      .set(auth())
      .expect(200);
    const body = responseBody<{
      sections: Array<{
        nameAr: string;
        products: Array<{ listingState: string; priceMinor: number; nameAr: string }>;
      }>;
    }>(response);
    expect(body.sections.map((section) => section.nameAr)).toEqual(['القسم الأول', 'القسم الثاني']);
    const products = body.sections.flatMap((section) => section.products);
    expect(products).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ listingState: 'AVAILABLE', priceMinor: 12345 }),
        expect.objectContaining({ listingState: 'SOLD_OUT', priceMinor: 6789 }),
      ]),
    );
    expect(products.some((product) => product.nameAr === 'منتج مخفي')).toBe(false);
    expect(products.some((product) => product.nameAr === 'منتج بقائمة غير نشطة')).toBe(false);
  });

  it('returns safe option IDs and a branch-specific price override in exact EGP minor units', async () => {
    const response = await request(server)
      .get(`/v1/customer/products/${context.productId}?branchId=${context.branchId}`)
      .set(auth())
      .expect(200);
    const body = responseBody<{
      priceMinor: number;
      currency: string;
      optionGroups: Array<{
        maximumSelections: number;
        options: Array<{ priceDeltaMinor: number }>;
      }>;
    }>(response);
    expect(body.priceMinor).toBe(12345);
    expect(body.currency).toBe('EGP');
    expect(body.optionGroups[0]?.maximumSelections).toBe(1);
    expect(body.optionGroups[0]?.options.map((option) => option.priceDeltaMinor)).toContain(250);
    expect(response.body).not.toHaveProperty('merchantId');
  });

  it('searches Arabic merchant names and distinguishes result types', async () => {
    const response = await request(server)
      .get(
        `/v1/customer/search?q=${encodeURIComponent('متجر موثوق')}&addressId=${context.addressId}`,
      )
      .set(auth())
      .expect(200);
    expect(responseBody<{ results: Array<{ type: string }> }>(response).results).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: 'MERCHANT' })]),
    );
  });

  it('searches products with Arabic letter normalization', async () => {
    const response = await request(server)
      .get(
        `/v1/customer/search?q=${encodeURIComponent('إختبار')}&addressId=${context.addressId}&types=PRODUCT`,
      )
      .set(auth())
      .expect(200);
    expect(
      responseBody<{ results: Array<{ type: string; id: string }> }>(response).results,
    ).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: 'PRODUCT', id: context.productId })]),
    );
  });

  it('searches reviewed category aliases within serviceable scope', async () => {
    const response = await request(server)
      .get(
        `/v1/customer/search?q=${encodeURIComponent('طلبات يومية')}&addressId=${context.addressId}&types=CATEGORY`,
      )
      .set(auth())
      .expect(200);
    expect(
      responseBody<{ results: Array<{ type: string; id: string }> }>(response).results,
    ).toEqual([expect.objectContaining({ type: 'CATEGORY', id: context.categoryId })]);
  });

  it('paginates search and rejects invalid query lengths and cursors', async () => {
    const first = await request(server)
      .get(
        `/v1/customer/search?q=${encodeURIComponent('اختبار')}&addressId=${context.addressId}&limit=1`,
      )
      .set(auth())
      .expect(200);
    const cursor = responseBody<{ nextCursor: string }>(first).nextCursor;
    expect(cursor).toBeTruthy();
    await request(server)
      .get(
        `/v1/customer/search?q=${encodeURIComponent('اختبار')}&addressId=${context.addressId}&limit=1&cursor=${cursor}`,
      )
      .set(auth())
      .expect(200);
    await request(server)
      .get(`/v1/customer/search?q=x&addressId=${context.addressId}`)
      .set(auth())
      .expect(400);
    await request(server)
      .get(`/v1/customer/search?q=test&addressId=${context.addressId}&cursor=invalid`)
      .set(auth())
      .expect(400);
  });

  it('enforces option-group constraints in PostgreSQL', async () => {
    await expect(
      prisma.productOptionGroup.create({
        data: {
          productId: context.soldOutProductId,
          nameAr: 'مجموعة غير صالحة',
          selectionType: 'SINGLE',
          minimumSelections: 0,
          maximumSelections: 2,
        },
      }),
    ).rejects.toThrow();
  });

  async function createFixture(): Promise<TestContext> {
    const user = await createUser('catalog-token', '+15550000001');
    const other = await createUser('other-token', '+15550000002');
    await prisma.phase.create({
      data: {
        code: phaseCode,
        cityCode: 'MAYO_15',
        nameAr: 'مرحلة اختبار',
        classification: 'TEST',
      },
    });
    await prisma.neighborhood.create({
      data: { code: neighborhoodCode, phaseCode, nameAr: 'مجاورة اختبار', classification: 'TEST' },
    });
    await prisma.$executeRaw`
      INSERT INTO "service_zones" ("id", "code", "city_code", "name", "status", "coverage_state", "priority", "classification", "boundary", "updated_at")
      VALUES (${zoneId}::uuid, ${`CAT_ZONE_${suffix}`}, 'MAYO_15', ${`Catalog Zone ${suffix}`}, 'ACTIVE', 'AVAILABLE', 100, 'TEST',
        ST_Multi(ST_GeomFromText('POLYGON((30 30, 32 30, 32 32, 30 32, 30 30))', 4326)), CURRENT_TIMESTAMP)
    `;
    const addressId = await createAddress(user.profileId, 'AVAILABLE', 31, 31);
    const outsideAddressId = await createAddress(user.profileId, 'OUTSIDE_SERVICE_AREA', 29, 29);
    const unavailableAddressId = await createAddress(
      user.profileId,
      'TEMPORARILY_UNAVAILABLE',
      31,
      31,
    );
    const otherAddressId = await createAddress(other.profileId, 'AVAILABLE', 31, 31);

    const category = await prisma.category.create({
      data: {
        code: `TEST_GOODS_${suffix}`,
        nameAr: 'احتياجات يومية',
        nameEn: 'Test goods',
        normalizedSearch: 'احتياجات يوميه طلبات يوميه',
        searchAliases: ['طلبات يومية'],
        sortPosition: 1,
      },
    });
    const inactiveCategory = await prisma.category.create({
      data: {
        code: `TEST_INACTIVE_${suffix}`,
        nameAr: 'فئة غير نشطة',
        normalizedSearch: 'فئه غير نشطه',
        sortPosition: 999,
        isActive: false,
      },
    });
    categoryIds.push(category.id, inactiveCategory.id);
    const verified = await createMerchant(
      'VERIFIED',
      'ACTIVE',
      'متجر موثوق للاختبار',
      category.id,
      50,
    );
    const demo = await createMerchant('DEMO', 'ACTIVE', 'DEMO merchant', category.id, 40);
    const stale = await createMerchant(
      'STALE_REVIEW_REQUIRED',
      'ACTIVE',
      'STALE merchant',
      category.id,
      30,
    );
    const inactive = await createMerchant(
      'VERIFIED',
      'INACTIVE',
      'INACTIVE merchant',
      category.id,
      20,
    );
    const branch = await createBranch(verified.id, 'الفرع الأول', 31, 31);
    const secondBranch = await createBranch(verified.id, 'الفرع الثاني', 31.1, 31.1);
    await createBranch(demo.id, 'DEMO branch', 31, 31);
    await createBranch(stale.id, 'STALE branch', 31, 31);
    await createBranch(inactive.id, 'INACTIVE branch', 31, 31);

    const firstSection = await prisma.catalogSection.create({
      data: { branchId: branch.id, nameAr: 'القسم الأول', sortPosition: 1 },
    });
    const secondSection = await prisma.catalogSection.create({
      data: { branchId: branch.id, nameAr: 'القسم الثاني', sortPosition: 2 },
    });
    const product = await prisma.product.create({
      data: {
        merchantId: verified.id,
        categoryId: category.id,
        nameAr: 'إختبار منتج آمن',
        normalizedSearch: 'اختبار منتج امن',
        state: 'ACTIVE',
      },
    });
    const soldOut = await prisma.product.create({
      data: {
        merchantId: verified.id,
        categoryId: category.id,
        nameAr: 'منتج اختبار نافد',
        normalizedSearch: 'منتج اختبار نافد',
        state: 'ACTIVE',
      },
    });
    const hidden = await prisma.product.create({
      data: {
        merchantId: verified.id,
        categoryId: category.id,
        nameAr: 'منتج مخفي',
        normalizedSearch: 'منتج مخفي',
        state: 'ACTIVE',
      },
    });
    const inactiveListingProduct = await prisma.product.create({
      data: {
        merchantId: verified.id,
        categoryId: category.id,
        nameAr: 'منتج بقائمة غير نشطة',
        normalizedSearch: 'منتج بقائمه غير نشطه',
        state: 'ACTIVE',
      },
    });
    productIds.push(product.id, soldOut.id, hidden.id, inactiveListingProduct.id);
    await prisma.branchProductListing.createMany({
      data: [
        {
          branchId: branch.id,
          productId: product.id,
          sectionId: firstSection.id,
          priceMinor: 12345,
          currency: 'EGP',
          state: 'AVAILABLE',
          catalogVersion: 'test-v1',
          sortPosition: 1,
          verifiedAt: new Date(),
        },
        {
          branchId: branch.id,
          productId: soldOut.id,
          sectionId: secondSection.id,
          priceMinor: 6789,
          currency: 'EGP',
          state: 'SOLD_OUT',
          catalogVersion: 'test-v1',
          sortPosition: 1,
          verifiedAt: new Date(),
        },
        {
          branchId: branch.id,
          productId: hidden.id,
          sectionId: secondSection.id,
          priceMinor: 111,
          currency: 'EGP',
          state: 'HIDDEN',
          catalogVersion: 'test-v1',
          sortPosition: 2,
          verifiedAt: new Date(),
        },
        {
          branchId: branch.id,
          productId: inactiveListingProduct.id,
          sectionId: secondSection.id,
          priceMinor: 222,
          currency: 'EGP',
          state: 'INACTIVE',
          catalogVersion: 'test-v1',
          sortPosition: 3,
          verifiedAt: new Date(),
        },
      ],
    });
    const group = await prisma.$transaction(async (transaction) => {
      const created = await transaction.productOptionGroup.create({
        data: {
          productId: product.id,
          nameAr: 'اختيار واحد',
          selectionType: 'SINGLE',
          minimumSelections: 1,
          maximumSelections: 1,
          isRequired: true,
        },
      });
      await transaction.productOption.createMany({
        data: [
          { groupId: created.id, nameAr: 'عادي', priceDeltaMinor: 0, sortPosition: 1 },
          { groupId: created.id, nameAr: 'كبير', priceDeltaMinor: 300, sortPosition: 2 },
        ],
      });
      return created;
    });
    const option = await prisma.productOption.findFirstOrThrow({
      where: { groupId: group.id, nameAr: 'كبير' },
    });
    await prisma.branchProductOptionOverride.create({
      data: {
        branchId: branch.id,
        optionId: option.id,
        priceDeltaMinor: 250,
        availability: 'AVAILABLE',
      },
    });
    return {
      userId: user.userId,
      otherUserId: other.userId,
      token: 'catalog-token',
      addressId,
      outsideAddressId,
      unavailableAddressId,
      otherAddressId,
      categoryId: category.id,
      inactiveCategoryId: inactiveCategory.id,
      merchantId: verified.id,
      branchId: branch.id,
      secondBranchId: secondBranch.id,
      productId: product.id,
      soldOutProductId: soldOut.id,
    };
  }

  async function createUser(
    token: string,
    phone: string,
  ): Promise<{ userId: string; profileId: string }> {
    const subject = `catalog-${randomUUID()}`;
    const user = await prisma.user.create({
      data: { phone, authProvider: 'FIREBASE', authSubject: subject },
    });
    const profile = await prisma.customerProfile.create({
      data: { userId: user.id, fullName: 'Catalog Customer' },
    });
    identities.set(token, { provider: 'FIREBASE', subject, phoneNumber: phone });
    userIds.push(user.id);
    return { userId: user.id, profileId: profile.id };
  }

  async function createAddress(
    customerId: string,
    coverageState: 'AVAILABLE' | 'OUTSIDE_SERVICE_AREA' | 'TEMPORARILY_UNAVAILABLE',
    latitude: number,
    longitude: number,
  ): Promise<string> {
    const address = await prisma.address.create({
      data: {
        customerId,
        label: 'HOME',
        labelKind: 'HOME',
        cityCode: 'MAYO_15',
        cityNameAr: 'مدينة 15 مايو',
        phaseCode,
        phaseNameAr: 'مرحلة اختبار',
        neighborhoodCode,
        neighborhoodNameAr: 'مجاورة اختبار',
        streetOrMarket: 'شارع اختبار',
        building: '1',
        formattedAddress: 'عنوان اختبار',
        latitude,
        longitude,
        coverageState,
      },
    });
    return address.id;
  }

  async function createMerchant(
    classification: 'DEMO' | 'VERIFIED' | 'STALE_REVIEW_REQUIRED',
    state: 'ACTIVE' | 'INACTIVE',
    nameAr: string,
    categoryId: string,
    priority: number,
  ): Promise<{ id: string }> {
    const merchant = await prisma.merchant.create({
      data: {
        nameAr,
        normalizedSearch: nameAr.toLocaleLowerCase('ar'),
        primaryCategoryId: categoryId,
        verificationClassification: classification,
        state,
        discoveryPriority: priority,
        verifiedAt: classification === 'VERIFIED' ? new Date() : null,
      },
    });
    merchantIds.push(merchant.id);
    return merchant;
  }

  async function createBranch(
    merchantId: string,
    nameAr: string,
    latitude: number,
    longitude: number,
  ): Promise<{ id: string }> {
    const branch = await prisma.merchantBranch.create({
      data: {
        merchantId,
        nameAr,
        normalizedSearch: nameAr,
        cityCode: 'MAYO_15',
        phaseCode,
        neighborhoodCode,
        addressDisplayAr: 'عنوان اختبار آمن',
        latitude,
        longitude,
        availabilityState: 'OPEN',
        minimumOrderMinor: 1000,
        preparationMinMinutes: 10,
        preparationMaxMinutes: 20,
        scheduleVerifiedAt: new Date(),
        verifiedAt: new Date(),
        catalogVersion: 'test-v1',
        serviceZones: { create: { serviceZoneId: zoneId } },
        openingIntervals: {
          create: Array.from({ length: 7 }, (_, dayOfWeek) => ({
            dayOfWeek,
            opensAtMinute: 0,
            closesAtMinute: 1440,
            isOvernight: false,
          })),
        },
      },
    });
    return branch;
  }
});
