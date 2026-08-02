-- Additive Customer V1 Phase 5A merchant/catalog foundation.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Preserve pre-Phase-3A single-city inserts while keeping the launch city explicit.
ALTER TABLE "service_zones" ALTER COLUMN "city_code" SET DEFAULT 'MAYO_15';

-- CreateEnum
CREATE TYPE "merchant_verification_classification" AS ENUM ('DEMO', 'RESEARCH_REFERENCE', 'VERIFIED', 'STALE_REVIEW_REQUIRED');

-- CreateEnum
CREATE TYPE "merchant_state" AS ENUM ('ACTIVE', 'SUSPENDED', 'INACTIVE');

-- CreateEnum
CREATE TYPE "branch_availability_state" AS ENUM ('OPEN', 'CLOSED', 'BUSY', 'TEMPORARILY_UNAVAILABLE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "order_channel" AS ENUM ('DELIVERY', 'PICKUP');

-- CreateEnum
CREATE TYPE "product_state" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "listing_state" AS ENUM ('AVAILABLE', 'SOLD_OUT', 'HIDDEN', 'INACTIVE');

-- CreateEnum
CREATE TYPE "option_selection_type" AS ENUM ('SINGLE', 'MULTIPLE');

-- CreateEnum
CREATE TYPE "option_availability" AS ENUM ('AVAILABLE', 'SOLD_OUT', 'INACTIVE');

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(50) NOT NULL,
    "name_ar" VARCHAR(120) NOT NULL,
    "name_en" VARCHAR(120),
    "normalized_search" VARCHAR(240) NOT NULL,
    "search_aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "parent_id" UUID,
    "sort_position" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "icon_media_ref" VARCHAR(240),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "merchants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name_ar" VARCHAR(160) NOT NULL,
    "normalized_search" VARCHAR(320) NOT NULL,
    "name_en" VARCHAR(160),
    "description" VARCHAR(1000),
    "primary_category_id" UUID NOT NULL,
    "verification_classification" "merchant_verification_classification" NOT NULL,
    "state" "merchant_state" NOT NULL DEFAULT 'INACTIVE',
    "logo_media_ref" VARCHAR(240),
    "discovery_priority" INTEGER NOT NULL DEFAULT 0,
    "verified_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "merchants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "merchant_discovery_categories" (
    "merchant_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "merchant_discovery_categories_pkey" PRIMARY KEY ("merchant_id","category_id")
);

-- CreateTable
CREATE TABLE "merchant_branches" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "merchant_id" UUID NOT NULL,
    "name_ar" VARCHAR(160) NOT NULL,
    "normalized_search" VARCHAR(320) NOT NULL,
    "branch_code" VARCHAR(60),
    "city_code" VARCHAR(40) NOT NULL,
    "phase_code" VARCHAR(40),
    "neighborhood_code" VARCHAR(40),
    "address_display_ar" VARCHAR(500) NOT NULL,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "location" geometry(Point,4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint("longitude", "latitude"), 4326)) STORED,
    "time_zone" VARCHAR(64) NOT NULL DEFAULT 'Africa/Cairo',
    "availability_state" "branch_availability_state" NOT NULL DEFAULT 'INACTIVE',
    "minimum_order_minor" INTEGER NOT NULL DEFAULT 0,
    "preparation_min_minutes" INTEGER NOT NULL,
    "preparation_max_minutes" INTEGER NOT NULL,
    "temporary_closed_from" TIMESTAMPTZ(3),
    "temporary_closed_until" TIMESTAMPTZ(3),
    "temporary_closure_reason_code" VARCHAR(60),
    "supported_order_channels" "order_channel"[] DEFAULT ARRAY['DELIVERY']::"order_channel"[],
    "schedule_verified_at" TIMESTAMPTZ(3),
    "verified_at" TIMESTAMPTZ(3),
    "catalog_version" VARCHAR(80) NOT NULL DEFAULT '1',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "merchant_branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branch_service_zones" (
    "branch_id" UUID NOT NULL,
    "service_zone_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "branch_service_zones_pkey" PRIMARY KEY ("branch_id","service_zone_id")
);

-- CreateTable
CREATE TABLE "branch_opening_intervals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "day_of_week" INTEGER NOT NULL,
    "opens_at_minute" INTEGER NOT NULL,
    "closes_at_minute" INTEGER NOT NULL,
    "is_overnight" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "branch_opening_intervals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branch_hours_exceptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "local_date" DATE NOT NULL,
    "is_closed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "branch_hours_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branch_exception_intervals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "exception_id" UUID NOT NULL,
    "opens_at_minute" INTEGER NOT NULL,
    "closes_at_minute" INTEGER NOT NULL,
    "is_overnight" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "branch_exception_intervals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_sections" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "name_ar" VARCHAR(160) NOT NULL,
    "description" VARCHAR(500),
    "sort_position" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "active_from" TIMESTAMPTZ(3),
    "active_until" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "catalog_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "merchant_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "name_ar" VARCHAR(200) NOT NULL,
    "normalized_search" VARCHAR(400) NOT NULL,
    "name_en" VARCHAR(200),
    "description" VARCHAR(1000),
    "media_ref" VARCHAR(240),
    "state" "product_state" NOT NULL DEFAULT 'INACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branch_product_listings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "section_id" UUID NOT NULL,
    "price_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'EGP',
    "state" "listing_state" NOT NULL DEFAULT 'INACTIVE',
    "catalog_version" VARCHAR(80) NOT NULL,
    "preparation_min_minutes" INTEGER,
    "preparation_max_minutes" INTEGER,
    "sort_position" INTEGER NOT NULL DEFAULT 0,
    "verified_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "branch_product_listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_option_groups" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "name_ar" VARCHAR(160) NOT NULL,
    "selection_type" "option_selection_type" NOT NULL,
    "minimum_selections" INTEGER NOT NULL DEFAULT 0,
    "maximum_selections" INTEGER NOT NULL,
    "is_required" BOOLEAN NOT NULL DEFAULT false,
    "sort_position" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "product_option_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_options" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "group_id" UUID NOT NULL,
    "name_ar" VARCHAR(160) NOT NULL,
    "price_delta_minor" INTEGER NOT NULL DEFAULT 0,
    "availability" "option_availability" NOT NULL DEFAULT 'AVAILABLE',
    "sort_position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "product_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branch_product_option_overrides" (
    "branch_id" UUID NOT NULL,
    "option_id" UUID NOT NULL,
    "price_delta_minor" INTEGER,
    "availability" "option_availability",
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "branch_product_option_overrides_pkey" PRIMARY KEY ("branch_id","option_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "categories_code_key" ON "categories"("code");

-- CreateIndex
CREATE INDEX "categories_customer_order_idx" ON "categories"("is_active", "sort_position", "code");

-- CreateIndex
CREATE INDEX "categories_parent_id_idx" ON "categories"("parent_id");

-- CreateIndex
CREATE INDEX "merchants_discovery_idx" ON "merchants"("verification_classification", "state", "discovery_priority", "id");

-- CreateIndex
CREATE INDEX "merchants_primary_category_id_idx" ON "merchants"("primary_category_id");

-- CreateIndex
CREATE INDEX "merchant_discovery_categories_category_idx" ON "merchant_discovery_categories"("category_id", "merchant_id");

-- CreateIndex
CREATE INDEX "merchant_branches_customer_idx" ON "merchant_branches"("merchant_id", "availability_state", "id");

-- CreateIndex
CREATE INDEX "merchant_branches_city_state_idx" ON "merchant_branches"("city_code", "availability_state");

-- CreateIndex
CREATE INDEX "merchant_branches_phase_id_idx" ON "merchant_branches"("phase_code");

-- CreateIndex
CREATE INDEX "merchant_branches_neighborhood_id_idx" ON "merchant_branches"("neighborhood_code");

-- CreateIndex
CREATE UNIQUE INDEX "merchant_branches_merchant_code_key" ON "merchant_branches"("merchant_id", "branch_code");

-- CreateIndex
CREATE INDEX "branch_service_zones_zone_idx" ON "branch_service_zones"("service_zone_id", "branch_id");

-- CreateIndex
CREATE INDEX "branch_opening_intervals_lookup_idx" ON "branch_opening_intervals"("branch_id", "day_of_week", "opens_at_minute");

-- CreateIndex
CREATE UNIQUE INDEX "branch_hours_exceptions_branch_date_key" ON "branch_hours_exceptions"("branch_id", "local_date");

-- CreateIndex
CREATE INDEX "branch_exception_intervals_lookup_idx" ON "branch_exception_intervals"("exception_id", "opens_at_minute");

-- CreateIndex
CREATE INDEX "catalog_sections_customer_idx" ON "catalog_sections"("branch_id", "is_active", "sort_position", "id");

-- CreateIndex
CREATE INDEX "products_merchant_state_idx" ON "products"("merchant_id", "state", "id");

-- CreateIndex
CREATE INDEX "products_category_state_idx" ON "products"("category_id", "state");

-- CreateIndex
CREATE INDEX "branch_product_listings_customer_idx" ON "branch_product_listings"("branch_id", "state", "section_id", "sort_position", "id");

-- CreateIndex
CREATE INDEX "branch_product_listings_product_state_idx" ON "branch_product_listings"("product_id", "state");

-- CreateIndex
CREATE UNIQUE INDEX "branch_product_listings_branch_product_key" ON "branch_product_listings"("branch_id", "product_id");

-- CreateIndex
CREATE INDEX "product_option_groups_customer_idx" ON "product_option_groups"("product_id", "is_active", "sort_position", "id");

-- CreateIndex
CREATE INDEX "product_options_customer_idx" ON "product_options"("group_id", "availability", "sort_position", "id");

-- CreateIndex
CREATE INDEX "branch_product_option_overrides_option_idx" ON "branch_product_option_overrides"("option_id");

-- Indexed normalized search paths. Application writes normalize Arabic letters/diacritics and
-- Arabic/Latin digits before persistence; display values remain unchanged.
CREATE INDEX "categories_normalized_search_trgm_idx" ON "categories" USING GIN ("normalized_search" gin_trgm_ops);
CREATE INDEX "merchants_normalized_search_trgm_idx" ON "merchants" USING GIN ("normalized_search" gin_trgm_ops);
CREATE INDEX "merchant_branches_normalized_search_trgm_idx" ON "merchant_branches" USING GIN ("normalized_search" gin_trgm_ops);
CREATE INDEX "products_normalized_search_trgm_idx" ON "products" USING GIN ("normalized_search" gin_trgm_ops);
CREATE INDEX "merchant_branches_location_gist_idx" ON "merchant_branches" USING GIST ("location");

-- Domain invariants remain database-authoritative even before operator write APIs exist.
ALTER TABLE "categories"
  ADD CONSTRAINT "categories_code_format_check" CHECK ("code" ~ '^[A-Z][A-Z0-9_]{1,49}$'),
  ADD CONSTRAINT "categories_names_check" CHECK (length(btrim("name_ar")) > 0 AND length(btrim("normalized_search")) > 0),
  ADD CONSTRAINT "categories_sort_position_check" CHECK ("sort_position" >= 0),
  ADD CONSTRAINT "categories_parent_not_self_check" CHECK ("parent_id" IS NULL OR "parent_id" <> "id");

ALTER TABLE "merchants"
  ADD CONSTRAINT "merchants_names_check" CHECK (length(btrim("name_ar")) > 0 AND length(btrim("normalized_search")) > 0),
  ADD CONSTRAINT "merchants_verification_check" CHECK (("verification_classification" = 'VERIFIED' AND "verified_at" IS NOT NULL) OR "verification_classification" <> 'VERIFIED');

ALTER TABLE "merchant_branches"
  ADD CONSTRAINT "merchant_branches_names_check" CHECK (length(btrim("name_ar")) > 0 AND length(btrim("normalized_search")) > 0 AND length(btrim("address_display_ar")) > 0),
  ADD CONSTRAINT "merchant_branches_coordinates_check" CHECK ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180 AND NOT ("latitude" = 0 AND "longitude" = 0)),
  ADD CONSTRAINT "merchant_branches_timezone_check" CHECK ("time_zone" = 'Africa/Cairo'),
  ADD CONSTRAINT "merchant_branches_money_check" CHECK ("minimum_order_minor" >= 0),
  ADD CONSTRAINT "merchant_branches_preparation_check" CHECK ("preparation_min_minutes" > 0 AND "preparation_max_minutes" >= "preparation_min_minutes" AND "preparation_max_minutes" <= 1440),
  ADD CONSTRAINT "merchant_branches_temporary_closure_check" CHECK (("temporary_closed_from" IS NULL AND "temporary_closed_until" IS NULL AND "temporary_closure_reason_code" IS NULL) OR ("temporary_closed_from" IS NOT NULL AND "temporary_closed_until" IS NOT NULL AND "temporary_closed_until" > "temporary_closed_from" AND "temporary_closure_reason_code" IS NOT NULL)),
  ADD CONSTRAINT "merchant_branches_channels_check" CHECK (cardinality("supported_order_channels") > 0),
  ADD CONSTRAINT "merchant_branches_verification_check" CHECK ("availability_state" = 'INACTIVE' OR "verified_at" IS NOT NULL);

ALTER TABLE "branch_opening_intervals"
  ADD CONSTRAINT "branch_opening_intervals_day_check" CHECK ("day_of_week" BETWEEN 0 AND 6),
  ADD CONSTRAINT "branch_opening_intervals_minutes_check" CHECK ("opens_at_minute" BETWEEN 0 AND 1439 AND "closes_at_minute" BETWEEN 1 AND 1440),
  ADD CONSTRAINT "branch_opening_intervals_overnight_check" CHECK ((NOT "is_overnight" AND "closes_at_minute" > "opens_at_minute") OR ("is_overnight" AND "closes_at_minute" <= "opens_at_minute"));

ALTER TABLE "branch_exception_intervals"
  ADD CONSTRAINT "branch_exception_intervals_minutes_check" CHECK ("opens_at_minute" BETWEEN 0 AND 1439 AND "closes_at_minute" BETWEEN 1 AND 1440),
  ADD CONSTRAINT "branch_exception_intervals_overnight_check" CHECK ((NOT "is_overnight" AND "closes_at_minute" > "opens_at_minute") OR ("is_overnight" AND "closes_at_minute" <= "opens_at_minute"));

ALTER TABLE "catalog_sections"
  ADD CONSTRAINT "catalog_sections_name_check" CHECK (length(btrim("name_ar")) > 0),
  ADD CONSTRAINT "catalog_sections_sort_check" CHECK ("sort_position" >= 0),
  ADD CONSTRAINT "catalog_sections_active_interval_check" CHECK ("active_until" IS NULL OR "active_from" IS NULL OR "active_until" > "active_from");

ALTER TABLE "products"
  ADD CONSTRAINT "products_names_check" CHECK (length(btrim("name_ar")) > 0 AND length(btrim("normalized_search")) > 0);

ALTER TABLE "branch_product_listings"
  ADD CONSTRAINT "branch_product_listings_price_check" CHECK ("price_minor" >= 0 AND "currency" = 'EGP'),
  ADD CONSTRAINT "branch_product_listings_preparation_check" CHECK (("preparation_min_minutes" IS NULL AND "preparation_max_minutes" IS NULL) OR ("preparation_min_minutes" > 0 AND "preparation_max_minutes" >= "preparation_min_minutes"));

ALTER TABLE "product_option_groups"
  ADD CONSTRAINT "product_option_groups_name_check" CHECK (length(btrim("name_ar")) > 0),
  ADD CONSTRAINT "product_option_groups_selection_check" CHECK ("minimum_selections" >= 0 AND "maximum_selections" >= "minimum_selections" AND (NOT "is_required" OR "minimum_selections" >= 1) AND ("selection_type" <> 'SINGLE' OR "maximum_selections" = 1));

ALTER TABLE "product_options"
  ADD CONSTRAINT "product_options_name_check" CHECK (length(btrim("name_ar")) > 0),
  ADD CONSTRAINT "product_options_nonnegative_delta_check" CHECK ("price_delta_minor" >= 0);

ALTER TABLE "branch_product_option_overrides"
  ADD CONSTRAINT "branch_product_option_overrides_nonnegative_delta_check" CHECK ("price_delta_minor" IS NULL OR "price_delta_minor" >= 0);

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merchants" ADD CONSTRAINT "merchants_primary_category_id_fkey" FOREIGN KEY ("primary_category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merchant_discovery_categories" ADD CONSTRAINT "merchant_discovery_categories_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merchant_discovery_categories" ADD CONSTRAINT "merchant_discovery_categories_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merchant_branches" ADD CONSTRAINT "merchant_branches_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merchant_branches" ADD CONSTRAINT "merchant_branches_city_code_fkey" FOREIGN KEY ("city_code") REFERENCES "cities"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merchant_branches" ADD CONSTRAINT "merchant_branches_phase_code_fkey" FOREIGN KEY ("phase_code") REFERENCES "phases"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merchant_branches" ADD CONSTRAINT "merchant_branches_neighborhood_code_fkey" FOREIGN KEY ("neighborhood_code") REFERENCES "neighborhoods"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_service_zones" ADD CONSTRAINT "branch_service_zones_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "merchant_branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_service_zones" ADD CONSTRAINT "branch_service_zones_service_zone_id_fkey" FOREIGN KEY ("service_zone_id") REFERENCES "service_zones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_opening_intervals" ADD CONSTRAINT "branch_opening_intervals_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "merchant_branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_hours_exceptions" ADD CONSTRAINT "branch_hours_exceptions_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "merchant_branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_exception_intervals" ADD CONSTRAINT "branch_exception_intervals_exception_id_fkey" FOREIGN KEY ("exception_id") REFERENCES "branch_hours_exceptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog_sections" ADD CONSTRAINT "catalog_sections_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "merchant_branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_product_listings" ADD CONSTRAINT "branch_product_listings_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "merchant_branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_product_listings" ADD CONSTRAINT "branch_product_listings_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_product_listings" ADD CONSTRAINT "branch_product_listings_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "catalog_sections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_option_groups" ADD CONSTRAINT "product_option_groups_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_options" ADD CONSTRAINT "product_options_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "product_option_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_product_option_overrides" ADD CONSTRAINT "branch_product_option_overrides_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "merchant_branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_product_option_overrides" ADD CONSTRAINT "branch_product_option_overrides_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "product_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Cross-table catalog integrity that cannot be expressed as ordinary CHECK constraints.
CREATE FUNCTION "validate_branch_listing_integrity"()
RETURNS TRIGGER AS $$
DECLARE
  branch_merchant UUID;
  product_merchant UUID;
  section_branch UUID;
BEGIN
  SELECT "merchant_id" INTO branch_merchant FROM "merchant_branches" WHERE "id" = NEW."branch_id";
  SELECT "merchant_id" INTO product_merchant FROM "products" WHERE "id" = NEW."product_id";
  SELECT "branch_id" INTO section_branch FROM "catalog_sections" WHERE "id" = NEW."section_id";
  IF branch_merchant IS DISTINCT FROM product_merchant OR section_branch IS DISTINCT FROM NEW."branch_id" THEN
    RAISE EXCEPTION 'listing branch, product merchant, and section ownership must match';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "branch_product_listings_integrity_trigger"
BEFORE INSERT OR UPDATE ON "branch_product_listings"
FOR EACH ROW EXECUTE FUNCTION "validate_branch_listing_integrity"();

CREATE FUNCTION "validate_option_group_capacity"()
RETURNS TRIGGER AS $$
DECLARE
  target_group UUID;
  configured_max INTEGER;
  active_count INTEGER;
BEGIN
  target_group := CASE
    WHEN TG_TABLE_NAME = 'product_option_groups' THEN (to_jsonb(NEW)->>'id')::uuid
    ELSE COALESCE((to_jsonb(NEW)->>'group_id')::uuid, (to_jsonb(OLD)->>'group_id')::uuid)
  END;
  SELECT "maximum_selections" INTO configured_max FROM "product_option_groups" WHERE "id" = target_group AND "is_active";
  IF configured_max IS NULL THEN RETURN NULL; END IF;
  SELECT count(*) INTO active_count FROM "product_options" WHERE "group_id" = target_group AND "availability" <> 'INACTIVE';
  IF configured_max > active_count THEN
    RAISE EXCEPTION 'option group maximum exceeds active option count';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "product_option_groups_capacity_trigger"
AFTER INSERT OR UPDATE ON "product_option_groups"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "validate_option_group_capacity"();

CREATE CONSTRAINT TRIGGER "product_options_capacity_trigger"
AFTER INSERT OR UPDATE OR DELETE ON "product_options"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "validate_option_group_capacity"();

CREATE FUNCTION "validate_exception_intervals"()
RETURNS TRIGGER AS $$
DECLARE
  target_exception UUID;
  closed_day BOOLEAN;
  interval_count INTEGER;
BEGIN
  target_exception := CASE
    WHEN TG_TABLE_NAME = 'branch_hours_exceptions' THEN (to_jsonb(NEW)->>'id')::uuid
    ELSE COALESCE((to_jsonb(NEW)->>'exception_id')::uuid, (to_jsonb(OLD)->>'exception_id')::uuid)
  END;
  SELECT "is_closed" INTO closed_day FROM "branch_hours_exceptions" WHERE "id" = target_exception;
  SELECT count(*) INTO interval_count FROM "branch_exception_intervals" WHERE "exception_id" = target_exception;
  IF closed_day AND interval_count > 0 THEN RAISE EXCEPTION 'closed-day exception cannot contain intervals'; END IF;
  IF closed_day = false AND interval_count = 0 THEN RAISE EXCEPTION 'open-day exception requires at least one interval'; END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "branch_hours_exceptions_intervals_trigger"
AFTER INSERT OR UPDATE ON "branch_hours_exceptions"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "validate_exception_intervals"();

CREATE CONSTRAINT TRIGGER "branch_exception_intervals_parent_trigger"
AFTER INSERT OR UPDATE OR DELETE ON "branch_exception_intervals"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "validate_exception_intervals"();

CREATE FUNCTION "validate_branch_option_override"()
RETURNS TRIGGER AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "branch_product_listings" listing
    JOIN "product_option_groups" option_group ON option_group."product_id" = listing."product_id"
    JOIN "product_options" option_value ON option_value."group_id" = option_group."id"
    WHERE listing."branch_id" = NEW."branch_id" AND option_value."id" = NEW."option_id"
  ) THEN
    RAISE EXCEPTION 'branch option override requires a listing for the option product';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "branch_product_option_overrides_integrity_trigger"
BEFORE INSERT OR UPDATE ON "branch_product_option_overrides"
FOR EACH ROW EXECUTE FUNCTION "validate_branch_option_override"();
