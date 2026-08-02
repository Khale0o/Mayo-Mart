import { config as loadEnvironment } from 'dotenv';
import pg from 'pg';

loadEnvironment({ path: new URL('../../../.env', import.meta.url) });

if (process.env.APP_ENV !== 'development' || process.env.NODE_ENV === 'production') {
  throw new Error('Development merchant/catalog seed requires APP_ENV=development outside production');
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
try {
  await client.query('BEGIN');
  await client.query(`
    INSERT INTO categories (id, code, name_ar, name_en, normalized_search, search_aliases, sort_position, updated_at)
    VALUES
      ('51000000-0000-4000-8000-000000000001', 'RESTAURANTS', 'مطاعم', 'Restaurants', 'مطاعم مطعم اكل', ARRAY['مطعم','اكل'], 10, CURRENT_TIMESTAMP),
      ('51000000-0000-4000-8000-000000000002', 'SUPERMARKETS', 'سوبر ماركت', 'Supermarkets', 'سوبر ماركت بقاله', ARRAY['بقالة'], 20, CURRENT_TIMESTAMP),
      ('51000000-0000-4000-8000-000000000003', 'PHARMACIES', 'صيدليات', 'Pharmacies', 'صيدليات صيدليه', ARRAY['صيدلية'], 30, CURRENT_TIMESTAMP),
      ('51000000-0000-4000-8000-000000000004', 'BAKERIES', 'مخابز', 'Bakeries', 'مخابز مخبز', ARRAY['مخبز'], 40, CURRENT_TIMESTAMP),
      ('51000000-0000-4000-8000-000000000005', 'DESSERTS', 'حلويات', 'Desserts', 'حلويات حلو', ARRAY['حلو'], 50, CURRENT_TIMESTAMP),
      ('51000000-0000-4000-8000-000000000006', 'CAFES', 'كافيهات', 'Cafes', 'كافيهات كافيه قهوه', ARRAY['كافيه','قهوة'], 60, CURRENT_TIMESTAMP),
      ('51000000-0000-4000-8000-000000000007', 'LOCAL_SHOPS', 'محلات مختارة', 'Local shops', 'محلات مختاره متجر', ARRAY['متجر'], 70, CURRENT_TIMESTAMP)
    ON CONFLICT (code) DO UPDATE SET
      name_ar = EXCLUDED.name_ar, name_en = EXCLUDED.name_en,
      normalized_search = EXCLUDED.normalized_search, search_aliases = EXCLUDED.search_aliases,
      sort_position = EXCLUDED.sort_position, is_active = true, updated_at = CURRENT_TIMESTAMP;

    INSERT INTO merchants (
      id, name_ar, normalized_search, name_en, description, primary_category_id,
      verification_classification, state, discovery_priority, verified_at, updated_at
    ) VALUES (
      '52000000-0000-4000-8000-000000000001',
      'متجر مايو التجريبي', 'متجر مايو التجريبي demo mayo shop', 'Mayo Demo Shop',
      'سجل اصطناعي واضح لاختبار كتالوج مايو ماركت محليًا فقط.',
      (SELECT id FROM categories WHERE code = 'LOCAL_SHOPS'),
      'DEMO', 'ACTIVE', 100, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    ) ON CONFLICT (id) DO UPDATE SET
      name_ar = EXCLUDED.name_ar, normalized_search = EXCLUDED.normalized_search,
      description = EXCLUDED.description, verification_classification = 'DEMO', state = 'ACTIVE',
      verified_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP;

    INSERT INTO merchant_discovery_categories (merchant_id, category_id)
    VALUES
      ('52000000-0000-4000-8000-000000000001', (SELECT id FROM categories WHERE code = 'LOCAL_SHOPS')),
      ('52000000-0000-4000-8000-000000000001', (SELECT id FROM categories WHERE code = 'CAFES'))
    ON CONFLICT DO NOTHING;

    INSERT INTO merchant_branches (
      id, merchant_id, name_ar, normalized_search, branch_code, city_code, phase_code,
      neighborhood_code, address_display_ar, latitude, longitude, availability_state,
      minimum_order_minor, preparation_min_minutes, preparation_max_minutes,
      schedule_verified_at, verified_at, catalog_version, updated_at
    ) VALUES
      ('53000000-0000-4000-8000-000000000001', '52000000-0000-4000-8000-000000000001',
       'فرع الاختبار الأول', 'فرع الاختبار الاول demo branch one', 'DEMO-ONE', 'MAYO_15',
       'DEMO_PHASE', 'DEMO_NEIGHBORHOOD', 'عنوان اصطناعي داخل منطقة التغطية التجريبية',
       31.000000, 31.000000, 'OPEN', 2500, 15, 25, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP,
       'demo-v1', CURRENT_TIMESTAMP),
      ('53000000-0000-4000-8000-000000000002', '52000000-0000-4000-8000-000000000001',
       'فرع الاختبار المشغول', 'فرع الاختبار المشغول demo busy branch', 'DEMO-BUSY', 'MAYO_15',
       'DEMO_PHASE', 'DEMO_NEIGHBORHOOD', 'عنوان اصطناعي ثان داخل منطقة التغطية التجريبية',
       31.010000, 31.010000, 'BUSY', 3000, 20, 35, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP,
       'demo-v1', CURRENT_TIMESTAMP)
    ON CONFLICT (id) DO UPDATE SET
      availability_state = EXCLUDED.availability_state, minimum_order_minor = EXCLUDED.minimum_order_minor,
      schedule_verified_at = CURRENT_TIMESTAMP, verified_at = CURRENT_TIMESTAMP,
      catalog_version = EXCLUDED.catalog_version, updated_at = CURRENT_TIMESTAMP;

    INSERT INTO branch_service_zones (branch_id, service_zone_id)
    SELECT branch.id, zone.id
    FROM merchant_branches branch CROSS JOIN service_zones zone
    WHERE branch.id IN ('53000000-0000-4000-8000-000000000001', '53000000-0000-4000-8000-000000000002')
      AND zone.code = 'DEMO_AVAILABLE_ZONE'
    ON CONFLICT DO NOTHING;

    DELETE FROM branch_opening_intervals
    WHERE branch_id IN ('53000000-0000-4000-8000-000000000001', '53000000-0000-4000-8000-000000000002');
    INSERT INTO branch_opening_intervals (branch_id, day_of_week, opens_at_minute, closes_at_minute, is_overnight, updated_at)
    SELECT branch_id, day_number, 0, 1440, false, CURRENT_TIMESTAMP
    FROM (VALUES
      ('53000000-0000-4000-8000-000000000001'::uuid),
      ('53000000-0000-4000-8000-000000000002'::uuid)
    ) branches(branch_id) CROSS JOIN generate_series(0, 6) day_number;

    INSERT INTO branch_hours_exceptions (id, branch_id, local_date, is_closed, updated_at)
    VALUES ('53500000-0000-4000-8000-000000000001', '53000000-0000-4000-8000-000000000001', DATE '2099-01-01', true, CURRENT_TIMESTAMP)
    ON CONFLICT (id) DO UPDATE SET local_date = EXCLUDED.local_date, is_closed = true,
      updated_at = CURRENT_TIMESTAMP;

    INSERT INTO catalog_sections (id, branch_id, name_ar, description, sort_position, is_active, updated_at)
    VALUES
      ('54000000-0000-4000-8000-000000000001', '53000000-0000-4000-8000-000000000001', 'مشروبات تجريبية', 'أمثلة اصطناعية ثابتة الوحدة.', 10, true, CURRENT_TIMESTAMP),
      ('54000000-0000-4000-8000-000000000002', '53000000-0000-4000-8000-000000000001', 'منتجات يومية تجريبية', NULL, 20, true, CURRENT_TIMESTAMP)
    ON CONFLICT (id) DO UPDATE SET name_ar = EXCLUDED.name_ar, description = EXCLUDED.description,
      sort_position = EXCLUDED.sort_position, is_active = true, updated_at = CURRENT_TIMESTAMP;

    INSERT INTO products (id, merchant_id, category_id, name_ar, normalized_search, name_en, description, state, updated_at)
    VALUES
      ('55000000-0000-4000-8000-000000000001', '52000000-0000-4000-8000-000000000001',
       (SELECT id FROM categories WHERE code = 'CAFES'), 'عصير اختبار برتقال', 'عصير اختبار برتقال عصاير',
       'Demo orange drink', 'مشروب اصطناعي ثابت الوحدة للاختبار فقط.', 'ACTIVE', CURRENT_TIMESTAMP),
      ('55000000-0000-4000-8000-000000000002', '52000000-0000-4000-8000-000000000001',
       (SELECT id FROM categories WHERE code = 'LOCAL_SHOPS'), 'حقيبة قماش تجريبية', 'حقيبه قماش تجريبيه شنطه',
       'Demo fabric bag', 'منتج اصطناعي ثابت السعر والوحدة.', 'ACTIVE', CURRENT_TIMESTAMP),
      ('55000000-0000-4000-8000-000000000003', '52000000-0000-4000-8000-000000000001',
       (SELECT id FROM categories WHERE code = 'LOCAL_SHOPS'), 'منتج مخفي تجريبي', 'منتج مخفي تجريبي',
       NULL, 'يستخدم لاختبار الاستبعاد فقط.', 'ACTIVE', CURRENT_TIMESTAMP)
    ON CONFLICT (id) DO UPDATE SET name_ar = EXCLUDED.name_ar, normalized_search = EXCLUDED.normalized_search,
      description = EXCLUDED.description, state = EXCLUDED.state, updated_at = CURRENT_TIMESTAMP;

    INSERT INTO branch_product_listings (
      id, branch_id, product_id, section_id, price_minor, currency, state,
      catalog_version, sort_position, verified_at, updated_at
    ) VALUES
      ('56000000-0000-4000-8000-000000000001', '53000000-0000-4000-8000-000000000001',
       '55000000-0000-4000-8000-000000000001', '54000000-0000-4000-8000-000000000001',
       4500, 'EGP', 'AVAILABLE', 'demo-v1', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
      ('56000000-0000-4000-8000-000000000002', '53000000-0000-4000-8000-000000000001',
       '55000000-0000-4000-8000-000000000002', '54000000-0000-4000-8000-000000000002',
       7500, 'EGP', 'SOLD_OUT', 'demo-v1', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
      ('56000000-0000-4000-8000-000000000003', '53000000-0000-4000-8000-000000000001',
       '55000000-0000-4000-8000-000000000003', '54000000-0000-4000-8000-000000000002',
       1000, 'EGP', 'HIDDEN', 'demo-v1', 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    ON CONFLICT (id) DO UPDATE SET price_minor = EXCLUDED.price_minor, state = EXCLUDED.state,
      catalog_version = EXCLUDED.catalog_version, verified_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP;

    INSERT INTO product_option_groups (
      id, product_id, name_ar, selection_type, minimum_selections, maximum_selections,
      is_required, sort_position, is_active, updated_at
    ) VALUES (
      '57000000-0000-4000-8000-000000000001', '55000000-0000-4000-8000-000000000001',
      'الحجم التجريبي', 'SINGLE', 1, 1, true, 10, true, CURRENT_TIMESTAMP
    ) ON CONFLICT (id) DO UPDATE SET minimum_selections = 1, maximum_selections = 1,
      is_required = true, is_active = true, updated_at = CURRENT_TIMESTAMP;

    INSERT INTO product_options (id, group_id, name_ar, price_delta_minor, availability, sort_position, updated_at)
    VALUES
      ('58000000-0000-4000-8000-000000000001', '57000000-0000-4000-8000-000000000001', 'صغير تجريبي', 0, 'AVAILABLE', 10, CURRENT_TIMESTAMP),
      ('58000000-0000-4000-8000-000000000002', '57000000-0000-4000-8000-000000000001', 'كبير تجريبي', 1500, 'AVAILABLE', 20, CURRENT_TIMESTAMP)
    ON CONFLICT (id) DO UPDATE SET price_delta_minor = EXCLUDED.price_delta_minor,
      availability = EXCLUDED.availability, updated_at = CURRENT_TIMESTAMP;

    INSERT INTO branch_product_option_overrides (branch_id, option_id, price_delta_minor, availability, updated_at)
    VALUES ('53000000-0000-4000-8000-000000000001', '58000000-0000-4000-8000-000000000002', 1200, 'AVAILABLE', CURRENT_TIMESTAMP)
    ON CONFLICT (branch_id, option_id) DO UPDATE SET price_delta_minor = EXCLUDED.price_delta_minor,
      availability = EXCLUDED.availability, updated_at = CURRENT_TIMESTAMP;
  `);
  await client.query('COMMIT');
  process.stdout.write('Seeded isolated synthetic DEMO merchant/catalog records.\n');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
