import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import {
  getDb,
  getSettings,
  hydrateOrder,
  hydrateProducts,
  mapCategory,
  mapCoupon,
  mapDeliveryZone,
} from '../db.ts';
import {
  canTransitionOrderStatus,
  requiresReasonForStatus,
} from '../../shared/orderStateMachine.ts';
import type { FulfilmentType, OrderStatus } from '../../shared/types.ts';
import {
  hashPassword,
  isSafeImageUrl,
  requireRole,
  type AuthRequest,
} from '../security.ts';

export const adminRouter = Router();

const requireStaffOrAdmin = requireRole(['staff', 'admin']);
const requireAdminOnly = requireRole(['admin']);

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

// --- Overview & Metrics (real persisted data only) ---
adminRouter.get('/overview', requireStaffOrAdmin, (req, res) => {
  try {
    const db = getDb();
    const fromDate = String(req.query.from ?? '').trim();
    const toDate = String(req.query.to ?? '').trim();

    const dateWhere: string[] = [];
    const params: string[] = [];
    if (fromDate) {
      dateWhere.push('created_at >= ?');
      params.push(`${fromDate} 00:00:00`);
    }
    if (toDate) {
      dateWhere.push('created_at <= ?');
      params.push(`${toDate} 23:59:59`);
    }
    const whereClause = dateWhere.length > 0 ? `WHERE ${dateWhere.join(' AND ')}` : '';

    const summary = db
      .prepare(
        `SELECT
          COUNT(*) AS total_orders,
          SUM(CASE WHEN status NOT IN ('cancelled', 'rejected') AND payment_status IN ('paid', 'cod_pending') THEN grand_total_paise ELSE 0 END) AS recognized_revenue_paise,
          SUM(CASE WHEN status NOT IN ('cancelled', 'rejected') AND payment_status = 'paid' THEN grand_total_paise ELSE 0 END) AS collected_revenue_paise,
          SUM(CASE WHEN status IN ('placed', 'confirmed', 'preparing') THEN 1 ELSE 0 END) AS active_kitchen_orders,
          SUM(CASE WHEN status = 'placed' THEN 1 ELSE 0 END) AS awaiting_confirmation
         FROM orders ${whereClause}`,
      )
      .get(...params) as Record<string, unknown>;

    const recentRows = db
      .prepare(`SELECT * FROM orders ${whereClause} ORDER BY created_at DESC, id DESC LIMIT 10`)
      .all(...params) as Array<Record<string, unknown>>;

    const itemDateWhere =
      dateWhere.length > 0
        ? `AND ${dateWhere.map((c) => `o.${c}`).join(' AND ')}`
        : '';

    const bestsellers = db
      .prepare(
        `SELECT
          oi.product_name_snapshot AS product_name,
          SUM(oi.quantity) AS units_sold,
          SUM(oi.line_total_paise) AS revenue_paise
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.status NOT IN ('cancelled', 'rejected') ${itemDateWhere}
         GROUP BY oi.product_name_snapshot
         ORDER BY units_sold DESC, revenue_paise DESC
         LIMIT 5`,
      )
      .all(...params) as Array<Record<string, unknown>>;

    res.json({
      metrics: {
        totalOrders: Number(summary.total_orders ?? 0),
        recognizedRevenuePaise: Number(summary.recognized_revenue_paise ?? 0),
        collectedRevenuePaise: Number(summary.collected_revenue_paise ?? 0),
        activeKitchenOrders: Number(summary.active_kitchen_orders ?? 0),
        awaitingConfirmation: Number(summary.awaiting_confirmation ?? 0),
      },
      recentOrders: recentRows.map((r) => hydrateOrder(db, r)),
      bestsellers: bestsellers.map((b) => ({
        productName: String(b.product_name),
        unitsSold: Number(b.units_sold),
        revenuePaise: Number(b.revenue_paise),
      })),
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Unable to load dashboard metrics.' });
  }
});

// --- Orders Management ---
adminRouter.get('/orders', requireStaffOrAdmin, (req, res) => {
  try {
    const db = getDb();
    const status = String(req.query.status ?? '').trim();
    const q = String(req.query.q ?? '').trim();
    const from = String(req.query.from ?? '').trim();
    const to = String(req.query.to ?? '').trim();

    const conditions: string[] = [];
    const params: string[] = [];

    if (status && status !== 'all') {
      conditions.push('status = ?');
      params.push(status);
    }
    if (q) {
      conditions.push(
        '(LOWER(order_reference) LIKE ? OR LOWER(guest_name) LIKE ? OR LOWER(guest_phone) LIKE ?)',
      );
      const term = `%${q.toLowerCase()}%`;
      params.push(term, term, term);
    }
    if (from) {
      conditions.push('created_at >= ?');
      params.push(`${from} 00:00:00`);
    }
    if (to) {
      conditions.push('created_at <= ?');
      params.push(`${to} 23:59:59`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM orders ${where} ORDER BY created_at DESC, id DESC LIMIT 100`)
      .all(...params) as Array<Record<string, unknown>>;

    res.json({ orders: rows.map((r) => hydrateOrder(db, r)) });
  } catch (err) {
    console.error('Admin orders list error:', err);
    res.status(500).json({ error: 'Unable to load orders.' });
  }
});

adminRouter.patch('/orders/:id/status', requireStaffOrAdmin, (req: AuthRequest, res) => {
  try {
    const db = getDb();
    const orderId = Number(req.params.id);
    const nextStatus = String(req.body?.status ?? '') as OrderStatus;
    const note = String(req.body?.note ?? '').trim().slice(0, 300);

    if (!Number.isInteger(orderId)) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }

    const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const currentStatus = String(row.status) as OrderStatus;
    const fulfilmentType = String(row.fulfilment_type) as FulfilmentType;

    if (!canTransitionOrderStatus(currentStatus, nextStatus, fulfilmentType)) {
      res.status(400).json({
        error: `Invalid status transition from "${currentStatus}" to "${nextStatus}" for a ${fulfilmentType} order.`,
      });
      return;
    }

    if (requiresReasonForStatus(nextStatus) && note.length < 3) {
      res.status(400).json({
        error: `A cancellation or rejection reason is required when marking an order "${nextStatus}".`,
      });
      return;
    }

    // If COD order is delivered or picked_up, mark COD payment collected
    const markCodPaid =
      (nextStatus === 'delivered' || nextStatus === 'picked_up') &&
      String(row.payment_method) === 'cod' &&
      String(row.payment_status) === 'cod_pending';

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `UPDATE orders
         SET status = ?,
             cancellation_reason = CASE WHEN ? IN ('cancelled', 'rejected') THEN ? ELSE cancellation_reason END,
             payment_status = CASE WHEN ? = 1 THEN 'paid' ELSE payment_status END,
             updated_at = datetime('now')
         WHERE id = ?`,
      ).run(nextStatus, nextStatus, note, markCodPaid ? 1 : 0, orderId);

      if (markCodPaid) {
        db.prepare(
          `UPDATE payments SET status = 'paid', updated_at = datetime('now') WHERE order_id = ? AND provider = 'cod'`,
        ).run(orderId);
      }

      const actorLabel = `${req.authUser!.fullName} (${req.authUser!.role})`;
      db.prepare(
        `INSERT INTO order_status_events (order_id, from_status, to_status, changed_by_user_id, changed_by_label, note)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(orderId, currentStatus, nextStatus, req.authUser!.id, actorLabel, note);

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const fresh = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<
      string,
      unknown
    >;
    res.json({ order: hydrateOrder(db, fresh) });
  } catch (err) {
    console.error('Update order status error:', err);
    res.status(500).json({ error: 'Unable to update order status.' });
  }
});

// --- Categories CRUD (Admin only) ---
adminRouter.get('/categories', requireAdminOnly, (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.archived_at IS NULL) AS product_count
       FROM categories c
       ORDER BY c.sort_order ASC, c.id ASC`,
    )
    .all() as Array<Record<string, unknown>>;
  res.json({ categories: rows.map(mapCategory) });
});

adminRouter.post('/categories', requireAdminOnly, (req, res) => {
  try {
    const db = getDb();
    const name = String(req.body?.name ?? '').trim();
    const slug = slugify(String(req.body?.slug ?? '') || name);
    const description = String(req.body?.description ?? '').trim();
    const imageUrl = String(req.body?.imageUrl ?? '').trim();
    const isActive = req.body?.isActive === false ? 0 : 1;
    const sortOrder = Number(req.body?.sortOrder ?? 0) || 0;

    if (name.length < 2 || !slug) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    if (!isSafeImageUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid category image URL.' });
      return;
    }

    const result = db
      .prepare(
        `INSERT INTO categories (name, slug, description, image_url, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(name, slug, description, imageUrl, isActive, sortOrder);

    const row = db
      .prepare('SELECT * FROM categories WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as Record<string, unknown>;
    res.status(201).json({ category: mapCategory(row) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'A category with that slug already exists.' });
      return;
    }
    console.error('Create category error:', err);
    res.status(500).json({ error: 'Unable to create category.' });
  }
});

adminRouter.put('/categories/:id', requireAdminOnly, (req, res) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    const name = String(req.body?.name ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const imageUrl = String(req.body?.imageUrl ?? '').trim();
    const isActive = req.body?.isActive ? 1 : 0;
    const sortOrder = Number(req.body?.sortOrder ?? 0) || 0;

    if (!Number.isInteger(id) || name.length < 2) {
      res.status(400).json({ error: 'Valid category ID and name are required.' });
      return;
    }
    if (!isSafeImageUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid category image URL.' });
      return;
    }

    db.prepare(
      `UPDATE categories
       SET name = ?, description = ?, image_url = ?, is_active = ?, sort_order = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(name, description, imageUrl, isActive, sortOrder, id);

    const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    res.json({ category: mapCategory(row) });
  } catch (err) {
    console.error('Update category error:', err);
    res.status(500).json({ error: 'Unable to update category.' });
  }
});

// --- Products, Variants & Customizations CRUD (Admin only) ---
adminRouter.get('/products', requireAdminOnly, (req, res) => {
  const db = getDb();
  const includeArchived = req.query.includeArchived === 'true';
  const where = includeArchived ? '' : 'WHERE p.archived_at IS NULL';
  const rows = db
    .prepare(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p
       JOIN categories c ON c.id = p.category_id
       ${where}
       ORDER BY p.archived_at IS NOT NULL ASC, p.id DESC`,
    )
    .all() as Array<Record<string, unknown>>;
  res.json({ products: hydrateProducts(db, rows) });
});

function syncVariantsAndCustomizations(
  db: ReturnType<typeof getDb>,
  productId: number,
  variants: unknown,
  customizationGroups: unknown,
) {
  if (Array.isArray(variants)) {
    db.prepare('DELETE FROM product_variants WHERE product_id = ?').run(productId);
    const insVar = db.prepare(
      `INSERT INTO product_variants (product_id, name, price_delta_paise, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?)`,
    );
    variants.forEach((v: Record<string, unknown>, idx: number) => {
      const vName = String(v?.name ?? '').trim();
      if (!vName) return;
      insVar.run(
        productId,
        vName.slice(0, 80),
        Math.round(Number(v.priceDeltaPaise ?? 0)),
        v.isActive === false ? 0 : 1,
        idx,
      );
    });
  }

  if (Array.isArray(customizationGroups)) {
    db.prepare('DELETE FROM customization_groups WHERE product_id = ?').run(productId);
    const insGroup = db.prepare(
      `INSERT INTO customization_groups (product_id, name, min_selections, max_selections, is_required, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const insOpt = db.prepare(
      `INSERT INTO customization_options (group_id, name, price_delta_paise, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?)`,
    );

    customizationGroups.forEach((g: Record<string, unknown>, gIdx: number) => {
      const gName = String(g?.name ?? '').trim();
      if (!gName) return;
      const isRequired = Boolean(g.isRequired);
      const minSel = Math.max(isRequired ? 1 : 0, Math.round(Number(g.minSelections ?? 0)));
      const maxSel = Math.max(minSel, Math.max(1, Math.round(Number(g.maxSelections ?? 1))));
      const gid = Number(
        insGroup.run(productId, gName.slice(0, 80), minSel, maxSel, isRequired ? 1 : 0, gIdx)
          .lastInsertRowid,
      );
      if (Array.isArray(g.options)) {
        g.options.forEach((o: Record<string, unknown>, oIdx: number) => {
          const oName = String(o?.name ?? '').trim();
          if (!oName) return;
          insOpt.run(
            gid,
            oName.slice(0, 80),
            Math.max(0, Math.round(Number(o.priceDeltaPaise ?? 0))),
            o.isActive === false ? 0 : 1,
            oIdx,
          );
        });
      }
    });
  }
}

adminRouter.post('/products', requireAdminOnly, (req, res) => {
  try {
    const db = getDb();
    const b = req.body ?? {};
    const categoryId = Number(b.categoryId);
    const name = String(b.name ?? '').trim();
    const slug = slugify(String(b.slug ?? '') || `${name}-${Date.now().toString(36).slice(-4)}`);
    const description = String(b.description ?? '').trim();
    const basePricePaise = Math.round(Number(b.basePricePaise ?? -1));
    const salePricePaise =
      b.salePricePaise === null || b.salePricePaise === '' || b.salePricePaise === undefined
        ? null
        : Math.round(Number(b.salePricePaise));
    const foodType = ['veg', 'non_veg', 'vegan', 'egg', 'unspecified'].includes(b.foodType)
      ? b.foodType
      : 'unspecified';
    const isAvailable = b.isAvailable === false ? 0 : 1;
    const isFeatured = b.isFeatured ? 1 : 0;
    const isBestseller = b.isBestseller ? 1 : 0;
    const preparationMinutes =
      b.preparationMinutes ? Math.max(1, Math.round(Number(b.preparationMinutes))) : null;
    const imageUrl = String(b.imageUrl ?? '').trim();
    const imageAlt = String(b.imageAlt ?? name).trim();

    if (!Number.isInteger(categoryId) || name.length < 2 || basePricePaise < 0) {
      res.status(400).json({ error: 'Category, product name, and valid price are required.' });
      return;
    }
    if (!isSafeImageUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid product image URL.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    let productId: number;
    try {
      const inserted = db
        .prepare(
          `INSERT INTO products (
            category_id, name, slug, description, base_price_paise, sale_price_paise,
            food_type, is_available, is_featured, is_bestseller, preparation_minutes,
            image_url, image_alt, is_sample_data
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        )
        .run(
          categoryId,
          name.slice(0, 140),
          slug,
          description.slice(0, 1000),
          basePricePaise,
          salePricePaise,
          foodType,
          isAvailable,
          isFeatured,
          isBestseller,
          preparationMinutes,
          imageUrl,
          imageAlt.slice(0, 180),
        );
      productId = Number(inserted.lastInsertRowid);
      syncVariantsAndCustomizations(db, productId, b.variants, b.customizationGroups);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const row = db
      .prepare(
        `SELECT p.*, c.name AS category_name, c.slug AS category_slug
         FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?`,
      )
      .get(productId) as Record<string, unknown>;
    res.status(201).json({ product: hydrateProducts(db, [row])[0] });
  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Unable to create product.' });
  }
});

adminRouter.put('/products/:id', requireAdminOnly, (req, res) => {
  try {
    const db = getDb();
    const productId = Number(req.params.id);
    const b = req.body ?? {};
    const categoryId = Number(b.categoryId);
    const name = String(b.name ?? '').trim();
    const description = String(b.description ?? '').trim();
    const basePricePaise = Math.round(Number(b.basePricePaise ?? -1));
    const salePricePaise =
      b.salePricePaise === null || b.salePricePaise === '' || b.salePricePaise === undefined
        ? null
        : Math.round(Number(b.salePricePaise));
    const foodType = ['veg', 'non_veg', 'vegan', 'egg', 'unspecified'].includes(b.foodType)
      ? b.foodType
      : 'unspecified';
    const isAvailable = b.isAvailable ? 1 : 0;
    const isFeatured = b.isFeatured ? 1 : 0;
    const isBestseller = b.isBestseller ? 1 : 0;
    const preparationMinutes =
      b.preparationMinutes ? Math.max(1, Math.round(Number(b.preparationMinutes))) : null;
    const imageUrl = String(b.imageUrl ?? '').trim();
    const imageAlt = String(b.imageAlt ?? name).trim();

    if (!Number.isInteger(productId) || !Number.isInteger(categoryId) || name.length < 2 || basePricePaise < 0) {
      res.status(400).json({ error: 'Valid product details are required.' });
      return;
    }
    if (!isSafeImageUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid product image URL.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `UPDATE products SET
          category_id = ?, name = ?, description = ?, base_price_paise = ?, sale_price_paise = ?,
          food_type = ?, is_available = ?, is_featured = ?, is_bestseller = ?,
          preparation_minutes = ?, image_url = ?, image_alt = ?, is_sample_data = 0,
          updated_at = datetime('now')
         WHERE id = ?`,
      ).run(
        categoryId,
        name.slice(0, 140),
        description.slice(0, 1000),
        basePricePaise,
        salePricePaise,
        foodType,
        isAvailable,
        isFeatured,
        isBestseller,
        preparationMinutes,
        imageUrl,
        imageAlt.slice(0, 180),
        productId,
      );
      if (b.variants !== undefined || b.customizationGroups !== undefined) {
        syncVariantsAndCustomizations(db, productId, b.variants, b.customizationGroups);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const row = db
      .prepare(
        `SELECT p.*, c.name AS category_name, c.slug AS category_slug
         FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?`,
      )
      .get(productId) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ product: hydrateProducts(db, [row])[0] });
  } catch (err) {
    console.error('Update product error:', err);
    res.status(500).json({ error: 'Unable to update product.' });
  }
});

adminRouter.patch('/products/:id/toggle', requireAdminOnly, (req, res) => {
  const db = getDb();
  const productId = Number(req.params.id);
  const field = String(req.body?.field ?? '');
  const value = req.body?.value ? 1 : 0;

  if (!Number.isInteger(productId)) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }

  if (field === 'isAvailable') {
    db.prepare(
      `UPDATE products SET is_available = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(value, productId);
  } else if (field === 'isFeatured') {
    db.prepare(
      `UPDATE products SET is_featured = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(value, productId);
  } else if (field === 'archived') {
    db.prepare(
      `UPDATE products SET archived_at = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(value ? new Date().toISOString() : null, productId);
  } else {
    res.status(400).json({ error: 'Unsupported toggle field.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?`,
    )
    .get(productId) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  res.json({ product: hydrateProducts(db, [row])[0] });
});

// Safe image upload for product imagery (base64 data URI -> validated file in public/uploads/)
adminRouter.post('/uploads', requireAdminOnly, (req, res) => {
  try {
    const dataUrl = String(req.body?.dataUrl ?? '');
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Only JPEG, PNG, or WebP images are supported.' });
      return;
    }
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length === 0 || buf.length > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'Image must be under 2 MB.' });
      return;
    }

    const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const filename = `dish_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const targetPath = path.resolve(uploadsDir, filename);
    if (!targetPath.startsWith(uploadsDir + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }
    fs.writeFileSync(targetPath, buf);
    res.status(201).json({ url: `/uploads/${filename}` });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Image upload failed.' });
  }
});

// --- Coupons CRUD (Admin only) ---
adminRouter.get('/coupons', requireAdminOnly, (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM coupons ORDER BY id DESC').all() as Array<
    Record<string, unknown>
  >;
  res.json({ coupons: rows.map(mapCoupon) });
});

adminRouter.post('/coupons', requireAdminOnly, (req, res) => {
  try {
    const db = getDb();
    const b = req.body ?? {};
    const code = String(b.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const description = String(b.description ?? '').trim();
    const discountType = b.discountType === 'fixed' ? 'fixed' : 'percentage';
    const discountValue = Math.round(Number(b.discountValue ?? 0));
    const minimumSubtotalPaise = Math.max(0, Math.round(Number(b.minimumSubtotalPaise ?? 0)));
    const maximumDiscountPaise =
      b.maximumDiscountPaise !== null && b.maximumDiscountPaise !== '' && b.maximumDiscountPaise !== undefined
        ? Math.max(0, Math.round(Number(b.maximumDiscountPaise)))
        : null;
    const startsAt = b.startsAt ? String(b.startsAt) : null;
    const expiresAt = b.expiresAt ? String(b.expiresAt) : null;
    const usageLimit =
      b.usageLimit !== null && b.usageLimit !== '' && b.usageLimit !== undefined
        ? Math.max(1, Math.round(Number(b.usageLimit)))
        : null;
    const perCustomerLimit =
      b.perCustomerLimit !== null && b.perCustomerLimit !== '' && b.perCustomerLimit !== undefined
        ? Math.max(1, Math.round(Number(b.perCustomerLimit)))
        : null;
    const isActive = b.isActive === false ? 0 : 1;

    if (code.length < 3 || discountValue <= 0) {
      res.status(400).json({ error: 'Coupon code (3+ chars) and positive discount value are required.' });
      return;
    }
    if (discountType === 'percentage' && discountValue > 100) {
      res.status(400).json({ error: 'Percentage discount cannot exceed 100%.' });
      return;
    }

    const inserted = db
      .prepare(
        `INSERT INTO coupons (
          code, description, discount_type, discount_value, minimum_subtotal_paise,
          maximum_discount_paise, starts_at, expires_at, usage_limit, per_customer_limit, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        code,
        description,
        discountType,
        discountValue,
        minimumSubtotalPaise,
        maximumDiscountPaise,
        startsAt,
        expiresAt,
        usageLimit,
        perCustomerLimit,
        isActive,
      );

    const row = db
      .prepare('SELECT * FROM coupons WHERE id = ?')
      .get(Number(inserted.lastInsertRowid)) as Record<string, unknown>;
    res.status(201).json({ coupon: mapCoupon(row) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'A coupon with this code already exists.' });
      return;
    }
    console.error('Create coupon error:', err);
    res.status(500).json({ error: 'Unable to create coupon.' });
  }
});

adminRouter.patch('/coupons/:id', requireAdminOnly, (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const isActive = req.body?.isActive ? 1 : 0;
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid coupon ID.' });
    return;
  }
  db.prepare(`UPDATE coupons SET is_active = ?, updated_at = datetime('now') WHERE id = ?`).run(
    isActive,
    id,
  );
  const row = db.prepare('SELECT * FROM coupons WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Coupon not found.' });
    return;
  }
  res.json({ coupon: mapCoupon(row) });
});

adminRouter.delete('/coupons/:id', requireAdminOnly, (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid coupon ID.' });
    return;
  }
  db.prepare('DELETE FROM coupons WHERE id = ?').run(id);
  res.json({ ok: true });
});

// --- Store Settings & Delivery Zones (Admin only) ---
adminRouter.get('/settings', requireAdminOnly, (_req, res) => {
  const db = getDb();
  const zoneRows = db
    .prepare('SELECT * FROM delivery_zones ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  res.json({
    settings: getSettings(db),
    deliveryZones: zoneRows.map(mapDeliveryZone),
  });
});

adminRouter.put('/settings', requireAdminOnly, (req, res) => {
  try {
    const db = getDb();
    const b = req.body ?? {};
    const taxBps = Math.max(0, Math.min(3000, Math.round(Number(b.taxRateBps ?? 0))));
    const prepMins = Math.max(5, Math.min(180, Math.round(Number(b.defaultPrepMinutes ?? 25))));

    db.prepare(
      `UPDATE restaurant_settings SET
        brand_name = ?, tagline = ?, phone = ?, whatsapp_number = ?, email = ?,
        address_text = ?, opening_hours_text = ?, is_open = ?, allow_preorders = ?,
        allow_guest_checkout = ?, delivery_enabled = ?, pickup_enabled = ?, cod_enabled = ?,
        tax_rate_bps = ?, default_prep_minutes = ?, operational_notice = ?,
        about_copy = ?, privacy_policy = ?, terms_policy = ?, refund_policy = ?,
        updated_at = datetime('now')
       WHERE id = 1`,
    ).run(
      String(b.brandName ?? 'Meals of Wheels').trim().slice(0, 120) || 'Meals of Wheels',
      String(b.tagline ?? '').trim().slice(0, 240),
      String(b.phone ?? '').trim().slice(0, 40),
      String(b.whatsappNumber ?? '').trim().slice(0, 40),
      String(b.email ?? '').trim().slice(0, 160),
      String(b.addressText ?? '').trim().slice(0, 400),
      String(b.openingHoursText ?? '').trim().slice(0, 400),
      b.isOpen ? 1 : 0,
      b.allowPreorders ? 1 : 0,
      b.allowGuestCheckout ? 1 : 0,
      b.deliveryEnabled ? 1 : 0,
      b.pickupEnabled ? 1 : 0,
      b.codEnabled ? 1 : 0,
      taxBps,
      prepMins,
      String(b.operationalNotice ?? '').trim().slice(0, 400),
      String(b.aboutCopy ?? '').trim().slice(0, 3000),
      String(b.privacyPolicy ?? '').trim().slice(0, 4000),
      String(b.termsPolicy ?? '').trim().slice(0, 4000),
      String(b.refundPolicy ?? '').trim().slice(0, 4000),
    );

    res.json({ settings: getSettings(db) });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Unable to save store settings.' });
  }
});

adminRouter.post('/delivery-zones', requireAdminOnly, (req, res) => {
  try {
    const db = getDb();
    const b = req.body ?? {};
    const name = String(b.name ?? '').trim();
    const rawCodes = Array.isArray(b.postalCodes)
      ? b.postalCodes
      : String(b.postalCodes ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    const deliveryFeePaise = Math.max(0, Math.round(Number(b.deliveryFeePaise ?? 0)));
    const minimumOrderPaise = Math.max(0, Math.round(Number(b.minimumOrderPaise ?? 0)));
    const freeDeliveryThresholdPaise =
      b.freeDeliveryThresholdPaise !== null &&
      b.freeDeliveryThresholdPaise !== '' &&
      b.freeDeliveryThresholdPaise !== undefined
        ? Math.max(0, Math.round(Number(b.freeDeliveryThresholdPaise)))
        : null;
    const estimatedMinutes = Math.max(5, Math.round(Number(b.estimatedMinutes ?? 35)));

    if (name.length < 2 || rawCodes.length === 0) {
      res.status(400).json({ error: 'Zone name and at least one PIN code are required.' });
      return;
    }

    const inserted = db
      .prepare(
        `INSERT INTO delivery_zones (
          name, postal_codes_json, delivery_fee_paise, minimum_order_paise,
          free_delivery_threshold_paise, estimated_minutes, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, 1)`,
      )
      .run(
        name,
        JSON.stringify(rawCodes),
        deliveryFeePaise,
        minimumOrderPaise,
        freeDeliveryThresholdPaise,
        estimatedMinutes,
      );

    const row = db
      .prepare('SELECT * FROM delivery_zones WHERE id = ?')
      .get(Number(inserted.lastInsertRowid)) as Record<string, unknown>;
    res.status(201).json({ zone: mapDeliveryZone(row) });
  } catch (err) {
    console.error('Create zone error:', err);
    res.status(500).json({ error: 'Unable to create delivery zone.' });
  }
});

adminRouter.delete('/delivery-zones/:id', requireAdminOnly, (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid delivery zone ID.' });
    return;
  }
  db.prepare('DELETE FROM delivery_zones WHERE id = ?').run(id);
  res.json({ ok: true });
});

// --- Staff Accounts Management (Admin only) ---
adminRouter.get('/staff', requireAdminOnly, (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, email, full_name, phone, role, created_at FROM users WHERE role IN ('staff', 'admin') ORDER BY id ASC`,
    )
    .all() as Array<Record<string, unknown>>;
  res.json({
    staff: rows.map((r) => ({
      id: Number(r.id),
      email: String(r.email),
      fullName: String(r.full_name),
      phone: String(r.phone ?? ''),
      role: String(r.role),
      createdAt: String(r.created_at),
    })),
  });
});

adminRouter.post('/staff', requireAdminOnly, (req, res) => {
  try {
    const db = getDb();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const fullName = String(req.body?.fullName ?? '').trim();
    const password = String(req.body?.password ?? '');
    const role = req.body?.role === 'admin' ? 'admin' : 'staff';

    if (!email.includes('@') || fullName.length < 2 || password.length < 8) {
      res.status(400).json({ error: 'Valid email, name, and password (8+ chars) are required.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const inserted = db
      .prepare(
        `INSERT INTO users (email, full_name, phone, password_hash, password_salt, role)
         VALUES (?, ?, '', ?, ?, ?)`,
      )
      .run(email, fullName, hash, salt, role);

    res.status(201).json({
      member: {
        id: Number(inserted.lastInsertRowid),
        email,
        fullName,
        role,
      },
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes('UNIQUE')) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    res.status(500).json({ error: 'Unable to create team member.' });
  }
});

// --- Reports & CSV Export (Admin only, real records respecting order/payment status) ---
adminRouter.get('/reports', requireAdminOnly, (req, res) => {
  try {
    const db = getDb();
    const from = String(req.query.from ?? '').trim();
    const to = String(req.query.to ?? '').trim();

    const conditions: string[] = [];
    const params: string[] = [];
    if (from) {
      conditions.push('created_at >= ?');
      params.push(`${from} 00:00:00`);
    }
    if (to) {
      conditions.push('created_at <= ?');
      params.push(`${to} 23:59:59`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const daily = db
      .prepare(
        `SELECT
          substr(created_at, 1, 10) AS day,
          COUNT(*) AS total_orders,
          SUM(CASE WHEN status NOT IN ('cancelled', 'rejected') THEN 1 ELSE 0 END) AS valid_orders,
          SUM(CASE WHEN status NOT IN ('cancelled', 'rejected') AND payment_status IN ('paid', 'cod_pending') THEN grand_total_paise ELSE 0 END) AS revenue_paise
         FROM orders ${where}
         GROUP BY substr(created_at, 1, 10)
         ORDER BY day DESC`,
      )
      .all(...params) as Array<Record<string, unknown>>;

    const byPaymentMethod = db
      .prepare(
        `SELECT
          payment_method,
          payment_status,
          COUNT(*) AS order_count,
          SUM(grand_total_paise) AS total_paise
         FROM orders ${where}
         GROUP BY payment_method, payment_status
         ORDER BY total_paise DESC`,
      )
      .all(...params) as Array<Record<string, unknown>>;

    const itemWhere =
      conditions.length > 0
        ? `AND ${conditions.map((c) => `o.${c}`).join(' AND ')}`
        : '';

    const productPerformance = db
      .prepare(
        `SELECT
          oi.product_name_snapshot AS product_name,
          SUM(oi.quantity) AS units_sold,
          SUM(oi.line_total_paise) AS gross_paise
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.status NOT IN ('cancelled', 'rejected') ${itemWhere}
         GROUP BY oi.product_name_snapshot
         ORDER BY gross_paise DESC`,
      )
      .all(...params) as Array<Record<string, unknown>>;

    res.json({
      daily: daily.map((d) => ({
        day: String(d.day),
        totalOrders: Number(d.total_orders),
        validOrders: Number(d.valid_orders),
        revenuePaise: Number(d.revenue_paise ?? 0),
      })),
      byPaymentMethod: byPaymentMethod.map((p) => ({
        paymentMethod: String(p.payment_method),
        paymentStatus: String(p.payment_status),
        orderCount: Number(p.order_count),
        totalPaise: Number(p.total_paise ?? 0),
      })),
      productPerformance: productPerformance.map((p) => ({
        productName: String(p.product_name),
        unitsSold: Number(p.units_sold),
        grossPaise: Number(p.gross_paise ?? 0),
      })),
    });
  } catch (err) {
    console.error('Reports error:', err);
    res.status(500).json({ error: 'Unable to load reports.' });
  }
});

adminRouter.get('/reports/export.csv', requireAdminOnly, (req, res) => {
  try {
    const db = getDb();
    const from = String(req.query.from ?? '').trim();
    const to = String(req.query.to ?? '').trim();
    const conditions: string[] = [];
    const params: string[] = [];
    if (from) {
      conditions.push('created_at >= ?');
      params.push(`${from} 00:00:00`);
    }
    if (to) {
      conditions.push('created_at <= ?');
      params.push(`${to} 23:59:59`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM orders ${where} ORDER BY created_at DESC`)
      .all(...params) as Array<Record<string, unknown>>;

    const escapeCsv = (v: unknown) => {
      const s = String(v ?? '');
      // Prevent CSV formula injection
      const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };

    const header = [
      'Order Reference',
      'Created At',
      'Fulfilment',
      'Order Status',
      'Payment Method',
      'Payment Status',
      'Subtotal (INR)',
      'Discount (INR)',
      'Delivery Fee (INR)',
      'Tax (INR)',
      'Grand Total (INR)',
      'Coupon',
    ].join(',');

    const lines = rows.map((r) =>
      [
        r.order_reference,
        r.created_at,
        r.fulfilment_type,
        r.status,
        r.payment_method,
        r.payment_status,
        (Number(r.subtotal_paise) / 100).toFixed(2),
        (Number(r.discount_total_paise) / 100).toFixed(2),
        (Number(r.delivery_fee_paise) / 100).toFixed(2),
        (Number(r.tax_total_paise) / 100).toFixed(2),
        (Number(r.grand_total_paise) / 100).toFixed(2),
        r.coupon_code_snapshot ?? '',
      ]
        .map(escapeCsv)
        .join(','),
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="meals-of-wheels-orders.csv"');
    res.send([header, ...lines].join('\n'));
  } catch (err) {
    console.error('CSV export error:', err);
    res.status(500).json({ error: 'Unable to export CSV report.' });
  }
});
