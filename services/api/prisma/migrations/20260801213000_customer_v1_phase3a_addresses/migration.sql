-- Additive Customer V1 Phase 3A locality, structured-address, and coverage foundation.
CREATE TYPE "locality_status" AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE "locality_data_classification" AS ENUM ('VERIFIED', 'LEGACY', 'DEMO', 'TEST');
CREATE TYPE "address_label" AS ENUM ('HOME', 'WORK', 'FAMILY', 'OTHER');
CREATE TYPE "coverage_state" AS ENUM (
  'AVAILABLE',
  'COMING_SOON',
  'OUTSIDE_SERVICE_AREA',
  'TEMPORARILY_UNAVAILABLE'
);

CREATE TABLE "cities" (
  "code" VARCHAR(40) NOT NULL,
  "name_ar" VARCHAR(120) NOT NULL,
  "status" "locality_status" NOT NULL DEFAULT 'ACTIVE',
  "classification" "locality_data_classification" NOT NULL DEFAULT 'VERIFIED',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "cities_pkey" PRIMARY KEY ("code"),
  CONSTRAINT "cities_name_ar_check" CHECK (length(btrim("name_ar")) > 0)
);

-- The launch city is an approved product constant. No phase, neighborhood, or polygon facts
-- are inserted by this production migration.
INSERT INTO "cities" ("code", "name_ar", "status", "classification", "updated_at")
VALUES ('MAYO_15', 'مدينة 15 مايو', 'ACTIVE', 'VERIFIED', CURRENT_TIMESTAMP);

CREATE TABLE "phases" (
  "code" VARCHAR(40) NOT NULL,
  "city_code" VARCHAR(40) NOT NULL,
  "name_ar" VARCHAR(120) NOT NULL,
  "aliases" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" "locality_status" NOT NULL DEFAULT 'ACTIVE',
  "classification" "locality_data_classification" NOT NULL DEFAULT 'VERIFIED',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "phases_pkey" PRIMARY KEY ("code"),
  CONSTRAINT "phases_name_ar_check" CHECK (length(btrim("name_ar")) > 0),
  CONSTRAINT "phases_city_code_fkey" FOREIGN KEY ("city_code") REFERENCES "cities"("code") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "neighborhoods" (
  "code" VARCHAR(40) NOT NULL,
  "phase_code" VARCHAR(40) NOT NULL,
  "name_ar" VARCHAR(120) NOT NULL,
  "aliases" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" "locality_status" NOT NULL DEFAULT 'ACTIVE',
  "classification" "locality_data_classification" NOT NULL DEFAULT 'VERIFIED',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "neighborhoods_pkey" PRIMARY KEY ("code"),
  CONSTRAINT "neighborhoods_name_ar_check" CHECK (length(btrim("name_ar")) > 0),
  CONSTRAINT "neighborhoods_phase_code_fkey" FOREIGN KEY ("phase_code") REFERENCES "phases"("code") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "phases_city_status_idx" ON "phases"("city_code", "status");
CREATE INDEX "neighborhoods_phase_status_idx" ON "neighborhoods"("phase_code", "status");

ALTER TABLE "addresses"
  ADD COLUMN "label_kind" "address_label",
  ADD COLUMN "custom_label" VARCHAR(40),
  ADD COLUMN "city_code" VARCHAR(40),
  ADD COLUMN "city_name_ar" VARCHAR(120),
  ADD COLUMN "phase_code" VARCHAR(40),
  ADD COLUMN "phase_name_ar" VARCHAR(120),
  ADD COLUMN "neighborhood_code" VARCHAR(40),
  ADD COLUMN "neighborhood_name_ar" VARCHAR(120),
  ADD COLUMN "street_or_market" VARCHAR(160),
  ADD COLUMN "building" VARCHAR(40),
  ADD COLUMN "plot" VARCHAR(40),
  ADD COLUMN "floor" VARCHAR(30),
  ADD COLUMN "apartment" VARCHAR(30),
  ADD COLUMN "landmark" VARCHAR(160),
  ADD COLUMN "delivery_instructions" VARCHAR(500),
  ADD COLUMN "place_id" VARCHAR(240),
  ADD COLUMN "place_provider" VARCHAR(40),
  ADD COLUMN "pin_accuracy_meters" DECIMAL(10,2),
  ADD COLUMN "coverage_state" "coverage_state",
  ADD COLUMN "is_default" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "idempotency_key" VARCHAR(160),
  ADD COLUMN "request_fingerprint" VARCHAR(64),
  ADD COLUMN "last_validated_at" TIMESTAMPTZ(3),
  ADD COLUMN "deleted_at" TIMESTAMPTZ(3);

-- Existing simple addresses remain legacy-readable. Give each existing customer exactly one
-- deterministic default without fabricating structured locality or coordinate data.
WITH ranked AS (
  SELECT "id", row_number() OVER (PARTITION BY "customer_id" ORDER BY "created_at", "id") AS position
  FROM "addresses"
)
UPDATE "addresses" AS address
SET "is_default" = true
FROM ranked
WHERE address."id" = ranked."id" AND ranked.position = 1;

ALTER TABLE "addresses"
  ADD CONSTRAINT "addresses_city_code_fkey" FOREIGN KEY ("city_code") REFERENCES "cities"("code") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "addresses_phase_code_fkey" FOREIGN KEY ("phase_code") REFERENCES "phases"("code") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "addresses_neighborhood_code_fkey" FOREIGN KEY ("neighborhood_code") REFERENCES "neighborhoods"("code") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "addresses_structured_fields_check" CHECK (
    "city_code" IS NULL OR (
      "label_kind" IS NOT NULL AND
      "city_name_ar" IS NOT NULL AND
      "phase_code" IS NOT NULL AND "phase_name_ar" IS NOT NULL AND
      "neighborhood_code" IS NOT NULL AND "neighborhood_name_ar" IS NOT NULL AND
      "street_or_market" IS NOT NULL AND
      ("building" IS NOT NULL OR "plot" IS NOT NULL)
    )
  ),
  ADD CONSTRAINT "addresses_custom_label_check" CHECK (
    "label_kind" IS NULL OR
    ("label_kind" = 'OTHER' AND "custom_label" IS NOT NULL AND length(btrim("custom_label")) > 0) OR
    ("label_kind" <> 'OTHER' AND "custom_label" IS NULL)
  ),
  ADD CONSTRAINT "addresses_place_provider_check" CHECK ("place_id" IS NULL OR "place_provider" IS NOT NULL),
  ADD CONSTRAINT "addresses_pin_accuracy_check" CHECK ("pin_accuracy_meters" IS NULL OR "pin_accuracy_meters" >= 0);

CREATE UNIQUE INDEX "addresses_customer_active_default_key"
  ON "addresses"("customer_id") WHERE "is_default" = true AND "deleted_at" IS NULL;
CREATE UNIQUE INDEX "addresses_customer_idempotency_key" ON "addresses"("customer_id", "idempotency_key");
CREATE INDEX "addresses_city_code_idx" ON "addresses"("city_code");
CREATE INDEX "addresses_phase_code_idx" ON "addresses"("phase_code");
CREATE INDEX "addresses_neighborhood_code_idx" ON "addresses"("neighborhood_code");

ALTER TABLE "service_zones"
  ADD COLUMN "code" VARCHAR(80),
  ADD COLUMN "city_code" VARCHAR(40),
  ADD COLUMN "coverage_state" "coverage_state" NOT NULL DEFAULT 'AVAILABLE',
  ADD COLUMN "priority" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "classification" "locality_data_classification" NOT NULL DEFAULT 'LEGACY';

UPDATE "service_zones" SET "city_code" = 'MAYO_15' WHERE "city_code" IS NULL;
ALTER TABLE "service_zones" ALTER COLUMN "city_code" SET NOT NULL;
ALTER TABLE "service_zones"
  ADD CONSTRAINT "service_zones_city_code_fkey" FOREIGN KEY ("city_code") REFERENCES "cities"("code") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "service_zones_customer_state_check" CHECK ("coverage_state" <> 'OUTSIDE_SERVICE_AREA'),
  ADD CONSTRAINT "service_zones_boundary_srid_check" CHECK (ST_SRID("boundary") = 4326);

CREATE UNIQUE INDEX "service_zones_code_key" ON "service_zones"("code");
CREATE INDEX "service_zones_city_status_idx" ON "service_zones"("city_code", "status");
