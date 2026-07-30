import { randomUUID } from 'node:crypto';

import { ConfigService } from '@nestjs/config';

import { PrismaService } from '../src/database/prisma.service';
import type { User } from '../src/generated/prisma/client';

interface SpatialColumn {
  formatted_type: string;
  srid: number;
}

interface IndexDefinition {
  indexname: string;
  indexdef: string;
}

describe('database foundation', () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required for database integration tests');
  }

  const prisma = new PrismaService(
    new ConfigService({
      DATABASE_URL: databaseUrl,
    }),
  );
  const userIds = new Set<string>();
  const serviceZoneIds = new Set<string>();
  let phoneSequence = 0;

  const createUser = async (
    role:
      | 'CUSTOMER'
      | 'RUNNER'
      | 'DISPATCHER'
      | 'SUPPORT'
      | 'FINANCE'
      | 'ADMIN'
      | 'SUPER_ADMIN' = 'CUSTOMER',
  ): Promise<User> => {
    phoneSequence += 1;
    const phone = `+1999${Date.now().toString().slice(-8)}${phoneSequence}`;
    const user = await prisma.user.create({
      data: { phone, role },
    });
    userIds.add(user.id);
    return user;
  };

  beforeAll(async () => {
    await prisma.onModuleInit();
  });

  afterEach(async () => {
    const ids = [...userIds];
    if (ids.length > 0) {
      await prisma.vehicle.deleteMany({
        where: { runner: { userId: { in: ids } } },
      });
      await prisma.address.deleteMany({
        where: { customer: { userId: { in: ids } } },
      });
      await prisma.customerProfile.deleteMany({
        where: { userId: { in: ids } },
      });
      await prisma.runnerProfile.deleteMany({
        where: { userId: { in: ids } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: ids } },
      });
      userIds.clear();
    }

    for (const zoneId of serviceZoneIds) {
      await prisma.$executeRaw`DELETE FROM "service_zones" WHERE "id" = ${zoneId}::uuid`;
    }
    serviceZoneIds.clear();
  });

  afterAll(async () => {
    await prisma.onApplicationShutdown();
  });

  it('connects through the Prisma lifecycle service', async () => {
    const rows = await prisma.$queryRaw<Array<{ connected: number }>>`SELECT 1 AS connected`;

    expect(rows).toEqual([{ connected: 1 }]);
  });

  it('contains every required foundation table', async () => {
    const rows = await prisma.$queryRaw<Array<{ table_name: string }>>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN (
          'users',
          'customer_profiles',
          'runner_profiles',
          'vehicles',
          'addresses',
          'service_zones',
          'audit_logs'
        )
      ORDER BY table_name
    `;

    expect(rows.map((row) => row.table_name)).toEqual([
      'addresses',
      'audit_logs',
      'customer_profiles',
      'runner_profiles',
      'service_zones',
      'users',
      'vehicles',
    ]);
  });

  it('enforces unique phone numbers', async () => {
    const user = await createUser();

    await expect(
      prisma.user.create({
        data: { phone: user.phone },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('enforces at most one customer profile per user', async () => {
    const user = await createUser();
    await prisma.customerProfile.create({
      data: { userId: user.id, fullName: 'Test Customer' },
    });

    await expect(
      prisma.customerProfile.create({
        data: { userId: user.id, fullName: 'Duplicate Customer' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('enforces at most one runner profile per user', async () => {
    const user = await createUser('RUNNER');
    await prisma.runnerProfile.create({
      data: { userId: user.id, fullName: 'Test Runner' },
    });

    await expect(
      prisma.runnerProfile.create({
        data: { userId: user.id, fullName: 'Duplicate Runner' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('persists the vehicle-to-runner relation', async () => {
    const user = await createUser('RUNNER');
    const runner = await prisma.runnerProfile.create({
      data: { userId: user.id, fullName: 'Vehicle Runner' },
    });
    const plateNumber = `TEST-${randomUUID().slice(0, 8).toUpperCase()}`;
    const vehicle = await prisma.vehicle.create({
      data: {
        runnerId: runner.id,
        type: 'MOTORCYCLE',
        plateNumber,
        maximumWeightKg: 25,
      },
      include: { runner: true },
    });

    expect(vehicle.runner.id).toBe(runner.id);
    expect(vehicle.plateNumber).toBe(plateNumber);
  });

  it('has PostGIS enabled', async () => {
    const rows = await prisma.$queryRaw<Array<{ extversion: string }>>`
      SELECT extversion
      FROM pg_extension
      WHERE extname = 'postgis'
    `;

    expect(rows).toHaveLength(1);
    expect(rows[0]?.extversion).toMatch(/^3\./u);
  });

  it('stores address points at SRID 4326 with a GiST index', async () => {
    const columns = await prisma.$queryRaw<SpatialColumn[]>`
      SELECT
        format_type(attribute.atttypid, attribute.atttypmod) AS formatted_type,
        postgis_typmod_srid(attribute.atttypmod)::integer AS srid
      FROM pg_attribute AS attribute
      JOIN pg_class AS relation ON relation.oid = attribute.attrelid
      JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
      WHERE namespace.nspname = 'public'
        AND relation.relname = 'addresses'
        AND attribute.attname = 'location'
        AND NOT attribute.attisdropped
    `;
    const indexes = await prisma.$queryRaw<IndexDefinition[]>`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'addresses'
        AND indexname = 'addresses_location_gist_idx'
    `;
    const user = await createUser();
    const customer = await prisma.customerProfile.create({
      data: { userId: user.id, fullName: 'Spatial Customer' },
    });
    const address = await prisma.address.create({
      data: {
        customerId: customer.id,
        label: 'Test',
        formattedAddress: 'Integration test address',
        latitude: 30.0444,
        longitude: 31.2357,
      },
    });
    const points = await prisma.$queryRaw<Array<{ latitude: number; longitude: number }>>`
      SELECT
        ST_Y("location") AS latitude,
        ST_X("location") AS longitude
      FROM "addresses"
      WHERE "id" = ${address.id}::uuid
    `;

    expect(columns).toEqual([{ formatted_type: 'geometry(Point,4326)', srid: 4326 }]);
    expect(indexes).toHaveLength(1);
    expect(indexes[0]?.indexdef.toLowerCase()).toContain('using gist');
    expect(points[0]?.latitude).toBeCloseTo(30.0444, 4);
    expect(points[0]?.longitude).toBeCloseTo(31.2357, 4);
  });

  it('stores service-zone multipolygons at SRID 4326 with a GiST index', async () => {
    const columns = await prisma.$queryRaw<SpatialColumn[]>`
      SELECT
        format_type(attribute.atttypid, attribute.atttypmod) AS formatted_type,
        postgis_typmod_srid(attribute.atttypmod)::integer AS srid
      FROM pg_attribute AS attribute
      JOIN pg_class AS relation ON relation.oid = attribute.attrelid
      JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
      WHERE namespace.nspname = 'public'
        AND relation.relname = 'service_zones'
        AND attribute.attname = 'boundary'
        AND NOT attribute.attisdropped
    `;
    const indexes = await prisma.$queryRaw<IndexDefinition[]>`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'service_zones'
        AND indexname = 'service_zones_boundary_gist_idx'
    `;
    const zoneId = randomUUID();
    serviceZoneIds.add(zoneId);
    await prisma.$executeRaw`
      INSERT INTO "service_zones" ("id", "name", "boundary", "updated_at")
      VALUES (
        ${zoneId}::uuid,
        ${`Test Zone ${zoneId}`},
        ST_Multi(ST_GeomFromText('POLYGON((31 30, 32 30, 32 31, 31 31, 31 30))', 4326)),
        CURRENT_TIMESTAMP
      )
    `;
    const boundaries = await prisma.$queryRaw<Array<{ srid: number; type: string }>>`
      SELECT ST_SRID("boundary")::integer AS srid, GeometryType("boundary") AS type
      FROM "service_zones"
      WHERE "id" = ${zoneId}::uuid
    `;

    expect(columns).toEqual([{ formatted_type: 'geometry(MultiPolygon,4326)', srid: 4326 }]);
    expect(indexes).toHaveLength(1);
    expect(indexes[0]?.indexdef.toLowerCase()).toContain('using gist');
    expect(boundaries).toEqual([{ srid: 4326, type: 'MULTIPOLYGON' }]);
  });
});
