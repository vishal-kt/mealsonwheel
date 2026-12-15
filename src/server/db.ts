import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  Category,
  Coupon,
  CustomizationGroup,
  DeliveryZone,
  OrderRecord,
  Product,
  RestaurantSettings,
} from '../shared/types.ts';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const configuredPath = process.env.SQLITE_DB_PATH || './data/meals-of-wheels.sqlite';
  const dbPath = path.resolve(process.cwd(), configuredPath);
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  runMigrations(db);
  seedDevelopmentDataIfEmpty(db);

  dbInstance = db;
  return db;
}

function runMigrations(db: DatabaseSync): void {
  const migrationPath = path.resolve(process.cwd(), 'migrations', '001_initial.sql');
  const sql = fs.readFileSync(migrationPath, 'utf8');
  db.exec(sql);
}

function seedDevelopmentDataIfEmpty(db: DatabaseSync): void {
  const settingsRow = db
    .prepare('SELECT id FROM restaurant_settings WHERE id = 1')
    .get();
  if (!settingsRow) {
    db.prepare(
      `INSERT INTO restaurant_settings (
        id, brand_name, tagline, phone, whatsapp_number, email, address_text,
        opening_hours_text, is_open, allow_preorders, allow_guest_checkout,
        delivery_enabled, pickup_enabled, cod_enabled, tax_rate_bps, currency,
        default_prep_minutes, operational_notice, about_copy, privacy_policy,
        terms_policy, refund_policy
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      1,
      'Meals of Wheels',
      'Small-batch kitchen dishes crafted fresh to order and delivered warm.',
      '',
      '',
      '',
      'Kitchen address pending owner configuration (update in Admin -> Store Settings)',
      'Operating hours pending owner configuration (update in Admin -> Store Settings)',
      1,
      0,
      1,
      1,
      1,
      1,
      500,
      'INR',
      25,
      'Sample Development Catalog active — customize menu, prices, hours, and payment keys in Admin.',
      'Meals of Wheels brings freshly prepared, customizable meals directly from our kitchen to your table for delivery or pickup. Update this brand story anytime from the Admin Store Settings panel.',
      'We collect only the contact and delivery details needed to prepare, fulfil, and provide support for your orders. We never store raw payment card numbers. Replace this placeholder with your approved Privacy Policy in Admin Store Settings.',
      'All orders are subject to kitchen availability and delivery service-zone verification. Prices are displayed in configured currency and validated on the server at checkout. Replace this placeholder with your approved Terms of Service in Admin Store Settings.',
      'If an item is missing or an order is cancelled prior to kitchen preparation, refunds are handled according to the payment method used. Replace this placeholder with your approved Refund & Cancellation Policy in Admin Store Settings.',
    );
  }

  const zoneCount = db
    .prepare('SELECT COUNT(*) as count FROM delivery_zones')
    .get() as { count: number };
  if (zoneCount.count === 0) {
    const insertZone = db.prepare(
      `INSERT INTO delivery_zones (
        name, postal_codes_json, delivery_fee_paise, minimum_order_paise,
        free_delivery_threshold_paise, estimated_minutes, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, 1)`,
    );
    insertZone.run(
      'Central Kitchen Zone (Sample)',
      JSON.stringify(['560001', '560002', '560025', '560038', '400001', '110001']),
      3900,
      20000,
      79900,
      30,
    );
    insertZone.run(
      'Extended Metro Zone (Sample)',
      JSON.stringify(['560034', '560078', '560102', '400050', '110016']),
      6900,
      35000,
      119900,
      45,
    );
  }

  const couponCount = db
    .prepare('SELECT COUNT(*) as count FROM coupons')
    .get() as { count: number };
  if (couponCount.count === 0) {
    const insertCoupon = db.prepare(
      `INSERT INTO coupons (
        code, description, discount_type, discount_value, minimum_subtotal_paise,
        maximum_discount_paise, starts_at, expires_at, usage_limit, per_customer_limit, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    insertCoupon.run(
      'WELCOME15',
      'Sample Offer: 15% off orders above ₹400 (max ₹150 discount)',
      'percentage',
      15,
      40000,
      15000,
      '2025-01-01T00:00:00Z',
      '2030-12-31T23:59:59Z',
      500,
      2,
      1,
    );
    insertCoupon.run(
      'FLAT100',
      'Sample Offer: Flat ₹100 off on orders above ₹650',
      'fixed',
      10000,
      65000,
      null,
      '2025-01-01T00:00:00Z',
      '2030-12-31T23:59:59Z',
      300,
      3,
      1,
    );
    insertCoupon.run(
      'EXPIRED50',
      'Expired sample promo (for validation testing)',
      'fixed',
      5000,
      20000,
      null,
      '2024-01-01T00:00:00Z',
      '2025-01-01T00:00:00Z',
      50,
      1,
      1,
    );
  }

  const catCount = db
    .prepare('SELECT COUNT(*) as count FROM categories')
    .get() as { count: number };
  if (catCount.count > 0) return;

  const insertCat = db.prepare(
    `INSERT INTO categories (name, slug, description, image_url, is_active, sort_order)
     VALUES (?, ?, ?, ?, 1, ?)`,
  );

  const cBurgers = Number(
    insertCat.run(
      'Artisanal Burgers & Wraps',
      'burgers-wraps',
      'Griddled brioche burgers and flaky hand-rolled kathi wraps.',
      '/src/assets/images/dish_truffle_smash_burger_1797328754096.jpg',
      1,
    ).lastInsertRowid,
  );
  const cBowls = Number(
    insertCat.run(
      'Clay-Pot Rice & Bowls',
      'rice-bowls',
      'Slow-cooked fragrant biryanis and hearty spiced kitchen bowls.',
      '/src/assets/images/dish_saffron_biryani_bowl_1797328753894.jpg',
      2,
    ).lastInsertRowid,
  );
  const cWok = Number(
    insertCat.run(
      'Wok & Street Plates',
      'wok-plates',
      'High-heat wok-tossed noodles and smoky char-grilled starters.',
      '/src/assets/images/dish_charred_garlic_noodles_1797328757157.jpg',
      3,
    ).lastInsertRowid,
  );
  const cDesserts = Number(
    insertCat.run(
      'Patisserie & Cold Brews',
      'desserts-brews',
      'Small-batch tarts and slow-steeped house beverages.',
      '/src/assets/images/dish_cardamom_chocolate_tart_1797328756390.jpg',
      4,
    ).lastInsertRowid,
  );

  const insertProduct = db.prepare(
    `INSERT INTO products (
      category_id, name, slug, description, base_price_paise, sale_price_paise,
      food_type, is_available, is_featured, is_bestseller, preparation_minutes,
      image_url, image_alt, is_sample_data
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
  );
  const insertVariant = db.prepare(
    `INSERT INTO product_variants (product_id, name, price_delta_paise, is_active, sort_order)
     VALUES (?, ?, ?, 1, ?)`,
  );
  const insertGroup = db.prepare(
    `INSERT INTO customization_groups (product_id, name, min_selections, max_selections, is_required, sort_order)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const insertOption = db.prepare(
    `INSERT INTO customization_options (group_id, name, price_delta_paise, is_active, sort_order)
     VALUES (?, ?, ?, 1, ?)`,
  );

  // Product 1: Double-Seared Brioche Smash Burger
  const p1 = Number(
    insertProduct.run(
      cBurgers,
      'Double-Seared Brioche Burger',
      'double-seared-brioche-burger',
      'Sample dish: Seared spiced patty, aged cheddar, caramelized onions, and roasted herb aioli on a toasted sesame brioche bun.',
      38900,
      34900,
      'non_veg',
      1,
      1,
      1,
      20,
      '/src/assets/images/dish_truffle_smash_burger_1797328754096.jpg',
      'Double-seared gourmet burger on toasted brioche bun with herb aioli',
    ).lastInsertRowid,
  );
  insertVariant.run(p1, 'Single Patty', 0, 1);
  insertVariant.run(p1, 'Double Patty', 9000, 2);
  const g1a = Number(insertGroup.run(p1, 'Choose Your Dip', 1, 1, 1, 1).lastInsertRowid);
  insertOption.run(g1a, 'Roasted Garlic Herb Aioli', 0, 1);
  insertOption.run(g1a, 'Smoked Chili Relish', 0, 2);
  insertOption.run(g1a, 'Truffle Pepper Mayo', 3500, 3);
  const g1b = Number(insertGroup.run(p1, 'Optional Add-ons', 0, 3, 0, 2).lastInsertRowid);
  insertOption.run(g1b, 'Extra Aged Cheddar', 4500, 1);
  insertOption.run(g1b, 'Crisp Sea-Salt Fries', 8900, 2);
  insertOption.run(g1b, 'Pickled Jalapenos', 2500, 3);

  // Product 2: Saffron Clay-Pot Dum Biryani
  const p2 = Number(
    insertProduct.run(
      cBowls,
      'Saffron Clay-Pot Dum Biryani',
      'saffron-clay-pot-dum-biryani',
      'Sample dish: Slow-sealed fragrant long-grain rice layered with caramelized shallots, mint, toasted cashews, and house cucumber raita.',
      44900,
      null,
      'non_veg',
      1,
      1,
      1,
      25,
      '/src/assets/images/dish_saffron_biryani_bowl_1797328753894.jpg',
      'Saffron clay-pot biryani garnished with crispy shallots and served with raita',
    ).lastInsertRowid,
  );
  insertVariant.run(p2, 'Individual Pot (500g)', 0, 1);
  insertVariant.run(p2, 'Sharing Pot (900g)', 26000, 2);
  const g2a = Number(insertGroup.run(p2, 'Spice Preference', 1, 1, 1, 1).lastInsertRowid);
  insertOption.run(g2a, 'Balanced House Spice', 0, 1);
  insertOption.run(g2a, 'Mild & Aromatic', 0, 2);
  insertOption.run(g2a, 'Fiery Peppercorn', 0, 3);
  const g2b = Number(insertGroup.run(p2, 'Accompaniments', 0, 2, 0, 2).lastInsertRowid);
  insertOption.run(g2b, 'Extra Mint Raita', 3500, 1);
  insertOption.run(g2b, 'Mirchi Ka Salan', 5500, 2);

  // Product 3: Charred Paneer Tikka Kathi Roll
  const p3 = Number(
    insertProduct.run(
      cBurgers,
      'Charred Paneer Tikka Roll',
      'charred-paneer-tikka-roll',
      'Sample dish: Tandoor-charred cottage cheese skewers, pickled red onions, and fresh cilantro chutney rolled inside flaky griddled parotta.',
      28900,
      null,
      'veg',
      1,
      1,
      1,
      18,
      '/src/assets/images/dish_paneer_tikka_wrap_1797328754944.jpg',
      'Charred paneer tikka kathi rolls sliced diagonally with mint chutney',
    ).lastInsertRowid,
  );
  insertVariant.run(p3, 'Regular Roll', 0, 1);
  insertVariant.run(p3, 'Double Filling Roll', 7500, 2);
  const g3a = Number(insertGroup.run(p3, 'Wrap Base', 1, 1, 1, 1).lastInsertRowid);
  insertOption.run(g3a, 'Flaky Malabar Parotta', 0, 1);
  insertOption.run(g3a, 'Whole Wheat Lachha', 1500, 2);
  const g3b = Number(insertGroup.run(p3, 'Add-ons', 0, 2, 0, 2).lastInsertRowid);
  insertOption.run(g3b, 'Extra Mint Chutney', 2000, 1);
  insertOption.run(g3b, 'Roasted Garlic Yogurt Dip', 3000, 2);

  // Product 4: Wok-Seared Chili Garlic Noodles
  const p4 = Number(
    insertProduct.run(
      cWok,
      'Wok-Seared Chili Garlic Noodles',
      'wok-seared-chili-garlic-noodles',
      'Sample dish: Hand-tossed smoky wheat noodles with blistered bok choy, crispy golden tofu, toasted sesame, and house chili crisp oil.',
      31900,
      29900,
      'vegan',
      1,
      1,
      0,
      18,
      '/src/assets/images/dish_charred_garlic_noodles_1797328757157.jpg',
      'Wok-seared chili garlic noodles with charred bok choy and crispy tofu',
    ).lastInsertRowid,
  );
  insertVariant.run(p4, 'Regular Bowl', 0, 1);
  insertVariant.run(p4, 'Large Bowl', 8500, 2);
  const g4a = Number(insertGroup.run(p4, 'Chili Crisp Level', 1, 1, 1, 1).lastInsertRowid);
  insertOption.run(g4a, 'Light Chili Oil', 0, 1);
  insertOption.run(g4a, 'Classic Wok Heat', 0, 2);
  insertOption.run(g4a, 'Extra House Chili Crisp', 3000, 3);

  // Product 5: Dark Chocolate Cardamom Tart & Cold Brew
  const p5 = Number(
    insertProduct.run(
      cDesserts,
      'Dark Chocolate Cardamom Tart',
      'dark-chocolate-cardamom-tart',
      'Sample dish: Single-origin dark chocolate ganache infused with roasted green cardamom, topped with crushed pistachios and sea salt.',
      24900,
      null,
      'veg',
      1,
      1,
      1,
      10,
      '/src/assets/images/dish_cardamom_chocolate_tart_1797328756390.jpg',
      'Glossy dark chocolate cardamom tart with pistachios next to spiced cold brew',
    ).lastInsertRowid,
  );
  insertVariant.run(p5, 'Single Tart Slice', 0, 1);
  insertVariant.run(p5, 'Tart + Spiced Cold Brew Pairing', 14000, 2);

  // Product 6: Hearth-Charred Flatbread & Curry Feast
  const p6 = Number(
    insertProduct.run(
      cBowls,
      'Hearth Flatbread & Spiced Curry Box',
      'hearth-flatbread-curry-box',
      'Sample dish: Slow-simmered roasted chickpea and seasonal vegetable curry paired with blistered garlic flatbreads and pickled shallots.',
      37900,
      null,
      'veg',
      1,
      1,
      0,
      25,
      '/src/assets/images/hero_meals_feast_1797328754152.jpg',
      'Charred flatbreads, spiced curry bowls, pickled shallots and herb chutney',
    ).lastInsertRowid,
  );
  insertVariant.run(p6, 'Solo Meal Box', 0, 1);
  insertVariant.run(p6, 'Feast for Two', 32000, 2);

  // Product 7: Seasonal Sold-Out Example (verifies unavailable enforcement)
  insertProduct.run(
    cWok,
    'Smoked Tamarind Glazed Skewers (Sold Out Today)',
    'smoked-tamarind-glazed-skewers',
    'Sample dish demonstrating unavailable item state: currently marked sold out in catalog.',
    29900,
    null,
    'non_veg',
    0,
    0,
    0,
    20,
    '/src/assets/images/hero_meals_feast_1797328754152.jpg',
    'Char-grilled skewers with lime wedges and fresh herbs',
  );
}

export function mapSettings(row: Record<string, unknown>): RestaurantSettings {
  return {
    brandName: String(row.brand_name ?? 'Meals of Wheels'),
    tagline: String(row.tagline ?? ''),
    phone: String(row.phone ?? ''),
    whatsappNumber: String(row.whatsapp_number ?? ''),
    email: String(row.email ?? ''),
    addressText: String(row.address_text ?? ''),
    openingHoursText: String(row.opening_hours_text ?? ''),
    isOpen: Boolean(row.is_open),
    allowPreorders: Boolean(row.allow_preorders),
    allowGuestCheckout: Boolean(row.allow_guest_checkout),
    deliveryEnabled: Boolean(row.delivery_enabled),
    pickupEnabled: Boolean(row.pickup_enabled),
    codEnabled: Boolean(row.cod_enabled),
    taxRateBps: Number(row.tax_rate_bps ?? 0),
    currency: String(row.currency ?? 'INR'),
    defaultPrepMinutes: Number(row.default_prep_minutes ?? 25),
    operationalNotice: String(row.operational_notice ?? ''),
    aboutCopy: String(row.about_copy ?? ''),
    privacyPolicy: String(row.privacy_policy ?? ''),
    termsPolicy: String(row.terms_policy ?? ''),
    refundPolicy: String(row.refund_policy ?? ''),
  };
}

export function getSettings(db: DatabaseSync): RestaurantSettings {
  const row = db
    .prepare('SELECT * FROM restaurant_settings WHERE id = 1')
    .get() as Record<string, unknown>;
  return mapSettings(row);
}

export function mapDeliveryZone(row: Record<string, unknown>): DeliveryZone {
  let postalCodes: string[] = [];
  try {
    const parsed = JSON.parse(String(row.postal_codes_json ?? '[]'));
    if (Array.isArray(parsed)) {
      postalCodes = parsed.map((c) => String(c).trim()).filter(Boolean);
    }
  } catch {
    postalCodes = [];
  }
  return {
    id: Number(row.id),
    name: String(row.name),
    postalCodes,
    deliveryFeePaise: Number(row.delivery_fee_paise),
    minimumOrderPaise: Number(row.minimum_order_paise),
    freeDeliveryThresholdPaise:
      row.free_delivery_threshold_paise === null ||
      row.free_delivery_threshold_paise === undefined
        ? null
        : Number(row.free_delivery_threshold_paise),
    estimatedMinutes: Number(row.estimated_minutes),
    isActive: Boolean(row.is_active),
  };
}

export function mapCoupon(row: Record<string, unknown>): Coupon {
  return {
    id: Number(row.id),
    code: String(row.code),
    description: String(row.description ?? ''),
    discountType: row.discount_type === 'fixed' ? 'fixed' : 'percentage',
    discountValue: Number(row.discount_value),
    minimumSubtotalPaise: Number(row.minimum_subtotal_paise ?? 0),
    maximumDiscountPaise:
      row.maximum_discount_paise === null || row.maximum_discount_paise === undefined
        ? null
        : Number(row.maximum_discount_paise),
    startsAt: row.starts_at ? String(row.starts_at) : null,
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    usageLimit:
      row.usage_limit === null || row.usage_limit === undefined
        ? null
        : Number(row.usage_limit),
    usageCount: Number(row.usage_count ?? 0),
    perCustomerLimit:
      row.per_customer_limit === null || row.per_customer_limit === undefined
        ? null
        : Number(row.per_customer_limit),
    isActive: Boolean(row.is_active),
  };
}

export function mapCategory(row: Record<string, unknown>): Category {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description ?? ''),
    imageUrl: String(row.image_url ?? ''),
    isActive: Boolean(row.is_active),
    sortOrder: Number(row.sort_order ?? 0),
    productCount:
      row.product_count !== undefined ? Number(row.product_count) : undefined,
  };
}

export function hydrateProducts(
  db: DatabaseSync,
  productRows: Array<Record<string, unknown>>,
): Product[] {
  if (productRows.length === 0) return [];
  const ids = productRows.map((r) => Number(r.id));
  const placeholders = ids.map(() => '?').join(',');

  const variantRows = db
    .prepare(
      `SELECT * FROM product_variants WHERE product_id IN (${placeholders}) ORDER BY sort_order ASC, id ASC`,
    )
    .all(...ids) as Array<Record<string, unknown>>;

  const groupRows = db
    .prepare(
      `SELECT * FROM customization_groups WHERE product_id IN (${placeholders}) ORDER BY sort_order ASC, id ASC`,
    )
    .all(...ids) as Array<Record<string, unknown>>;

  const groupIds = groupRows.map((g) => Number(g.id));
  const optionRows =
    groupIds.length > 0
      ? (db
          .prepare(
            `SELECT * FROM customization_options WHERE group_id IN (${groupIds.map(() => '?').join(',')}) ORDER BY sort_order ASC, id ASC`,
          )
          .all(...groupIds) as Array<Record<string, unknown>>)
      : [];

  const optionsByGroup = new Map<number, CustomizationGroup['options']>();
  for (const o of optionRows) {
    const gid = Number(o.group_id);
    const list = optionsByGroup.get(gid) ?? [];
    list.push({
      id: Number(o.id),
      groupId: gid,
      name: String(o.name),
      priceDeltaPaise: Number(o.price_delta_paise),
      isActive: Boolean(o.is_active),
      sortOrder: Number(o.sort_order),
    });
    optionsByGroup.set(gid, list);
  }

  const groupsByProduct = new Map<number, CustomizationGroup[]>();
  for (const g of groupRows) {
    const pid = Number(g.product_id);
    const gid = Number(g.id);
    const list = groupsByProduct.get(pid) ?? [];
    list.push({
      id: gid,
      productId: pid,
      name: String(g.name),
      minSelections: Number(g.min_selections),
      maxSelections: Number(g.max_selections),
      isRequired: Boolean(g.is_required),
      sortOrder: Number(g.sort_order),
      options: optionsByGroup.get(gid) ?? [],
    });
    groupsByProduct.set(pid, list);
  }

  const variantsByProduct = new Map<number, Product['variants']>();
  for (const v of variantRows) {
    const pid = Number(v.product_id);
    const list = variantsByProduct.get(pid) ?? [];
    list.push({
      id: Number(v.id),
      productId: pid,
      name: String(v.name),
      priceDeltaPaise: Number(v.price_delta_paise),
      isActive: Boolean(v.is_active),
      sortOrder: Number(v.sort_order),
    });
    variantsByProduct.set(pid, list);
  }

  return productRows.map((row) => {
    const pid = Number(row.id);
    return {
      id: pid,
      categoryId: Number(row.category_id),
      categoryName: row.category_name ? String(row.category_name) : undefined,
      categorySlug: row.category_slug ? String(row.category_slug) : undefined,
      name: String(row.name),
      slug: String(row.slug),
      description: String(row.description ?? ''),
      basePricePaise: Number(row.base_price_paise),
      salePricePaise:
        row.sale_price_paise === null || row.sale_price_paise === undefined
          ? null
          : Number(row.sale_price_paise),
      foodType: String(row.food_type ?? 'unspecified') as Product['foodType'],
      isAvailable: Boolean(row.is_available),
      isFeatured: Boolean(row.is_featured),
      isBestseller: Boolean(row.is_bestseller),
      preparationMinutes:
        row.preparation_minutes === null || row.preparation_minutes === undefined
          ? null
          : Number(row.preparation_minutes),
      imageUrl: String(row.image_url ?? ''),
      imageAlt: String(row.image_alt ?? row.name ?? ''),
      isSampleData: Boolean(row.is_sample_data),
      archivedAt: row.archived_at ? String(row.archived_at) : null,
      variants: variantsByProduct.get(pid) ?? [],
      customizationGroups: groupsByProduct.get(pid) ?? [],
    };
  });
}

export function hydrateOrder(
  db: DatabaseSync,
  orderRow: Record<string, unknown>,
): OrderRecord {
  const orderId = Number(orderRow.id);
  const itemRows = db
    .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC')
    .all(orderId) as Array<Record<string, unknown>>;

  const eventRows = db
    .prepare('SELECT * FROM order_status_events WHERE order_id = ? ORDER BY id ASC')
    .all(orderId) as Array<Record<string, unknown>>;

  const paymentRows = db
    .prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC')
    .all(orderId) as Array<Record<string, unknown>>;

  let deliveryAddress = null;
  if (orderRow.delivery_address_json) {
    try {
      deliveryAddress = JSON.parse(String(orderRow.delivery_address_json));
    } catch {
      deliveryAddress = null;
    }
  }

  return {
    id: orderId,
    orderReference: String(orderRow.order_reference),
    userId:
      orderRow.user_id === null || orderRow.user_id === undefined
        ? null
        : Number(orderRow.user_id),
    guestName: String(orderRow.guest_name),
    guestEmail: String(orderRow.guest_email),
    guestPhone: String(orderRow.guest_phone),
    fulfilmentType: String(orderRow.fulfilment_type) as OrderRecord['fulfilmentType'],
    deliveryAddress,
    status: String(orderRow.status) as OrderRecord['status'],
    paymentStatus: String(orderRow.payment_status) as OrderRecord['paymentStatus'],
    paymentMethod: String(orderRow.payment_method) as OrderRecord['paymentMethod'],
    currency: String(orderRow.currency ?? 'INR'),
    subtotalPaise: Number(orderRow.subtotal_paise),
    discountTotalPaise: Number(orderRow.discount_total_paise),
    deliveryFeePaise: Number(orderRow.delivery_fee_paise),
    taxTotalPaise: Number(orderRow.tax_total_paise),
    grandTotalPaise: Number(orderRow.grand_total_paise),
    couponCodeSnapshot: orderRow.coupon_code_snapshot
      ? String(orderRow.coupon_code_snapshot)
      : null,
    customerNotes: String(orderRow.customer_notes ?? ''),
    cancellationReason: String(orderRow.cancellation_reason ?? ''),
    createdAt: String(orderRow.created_at),
    updatedAt: String(orderRow.updated_at),
    items: itemRows.map((i) => ({
      id: Number(i.id),
      productId:
        i.product_id === null || i.product_id === undefined
          ? null
          : Number(i.product_id),
      productNameSnapshot: String(i.product_name_snapshot),
      variantSnapshot: i.variant_snapshot_json
        ? JSON.parse(String(i.variant_snapshot_json))
        : null,
      customizationsSnapshot: i.customizations_snapshot_json
        ? JSON.parse(String(i.customizations_snapshot_json))
        : [],
      unitPricePaise: Number(i.unit_price_paise),
      quantity: Number(i.quantity),
      lineTotalPaise: Number(i.line_total_paise),
      itemNotes: String(i.item_notes ?? ''),
    })),
    events: eventRows.map((e) => ({
      id: Number(e.id),
      fromStatus: e.from_status ? (String(e.from_status) as OrderRecord['status']) : null,
      toStatus: String(e.to_status) as OrderRecord['status'],
      changedByLabel: String(e.changed_by_label),
      note: String(e.note ?? ''),
      createdAt: String(e.created_at),
    })),
    payments: paymentRows.map((p) => ({
      id: Number(p.id),
      provider: String(p.provider) as 'razorpay' | 'demo' | 'cod',
      providerOrderId: String(p.provider_order_id),
      providerPaymentId: p.provider_payment_id ? String(p.provider_payment_id) : null,
      amountPaise: Number(p.amount_paise),
      currency: String(p.currency ?? 'INR'),
      status: String(p.status) as 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded',
      isDemo: Boolean(p.is_demo),
      createdAt: String(p.created_at),
    })),
  };
}
