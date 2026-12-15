import { Router } from 'express';
import {
  getDb,
  getSettings,
  hydrateProducts,
  mapCategory,
  mapCoupon,
  mapDeliveryZone,
} from '../db.ts';
import { buildServerCartQuote } from '../pricingService.ts';
import {
  attachOptionalAuth,
  isRazorpayConfigured,
  rateLimit,
  type AuthRequest,
} from '../security.ts';
import type { FulfilmentType } from '../../shared/types.ts';

export const publicRouter = Router();

publicRouter.get('/store/bootstrap', (_req, res) => {
  try {
    const db = getDb();
    const settings = getSettings(db);

    const catRows = db
      .prepare(
        `SELECT c.*,
          (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.archived_at IS NULL) AS product_count
         FROM categories c
         WHERE c.is_active = 1
         ORDER BY c.sort_order ASC, c.id ASC`,
      )
      .all() as Array<Record<string, unknown>>;

    const zoneRows = db
      .prepare('SELECT * FROM delivery_zones WHERE is_active = 1 ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;

    const nowIso = new Date().toISOString();
    const couponRows = db
      .prepare(
        `SELECT * FROM coupons
         WHERE is_active = 1
           AND (starts_at IS NULL OR starts_at <= ?)
           AND (expires_at IS NULL OR expires_at >= ?)
           AND (usage_limit IS NULL OR usage_count < usage_limit)
         ORDER BY id ASC`,
      )
      .all(nowIso, nowIso) as Array<Record<string, unknown>>;

    const featuredRows = db
      .prepare(
        `SELECT p.*, c.name AS category_name, c.slug AS category_slug
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.archived_at IS NULL AND c.is_active = 1 AND p.is_featured = 1
         ORDER BY p.is_bestseller DESC, p.id ASC
         LIMIT 6`,
      )
      .all() as Array<Record<string, unknown>>;

    res.json({
      settings,
      categories: catRows.map(mapCategory),
      deliveryZones: zoneRows.map(mapDeliveryZone),
      activeCoupons: couponRows.map(mapCoupon),
      featuredProducts: hydrateProducts(db, featuredRows),
      paymentMode: isRazorpayConfigured() ? 'razorpay' : 'demo',
      razorpayKeyId: isRazorpayConfigured() ? process.env.RAZORPAY_KEY_ID : null,
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Unable to load store configuration.' });
  }
});

publicRouter.get('/menu', (req, res) => {
  try {
    const db = getDb();
    const q = String(req.query.q ?? '').trim();
    const category = String(req.query.category ?? '').trim();
    const foodType = String(req.query.foodType ?? '').trim();
    const availableOnly = req.query.availableOnly === 'true';
    const maxPrice = Number(req.query.maxPrice ?? 0);
    const sort = String(req.query.sort ?? 'featured');

    const conditions: string[] = ['p.archived_at IS NULL', 'c.is_active = 1'];
    const params: Array<string | number> = [];

    if (q) {
      conditions.push('(LOWER(p.name) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(c.name) LIKE ?)');
      const term = `%${q.toLowerCase()}%`;
      params.push(term, term, term);
    }
    if (category && category !== 'all') {
      conditions.push('c.slug = ?');
      params.push(category);
    }
    if (foodType && foodType !== 'all') {
      conditions.push('p.food_type = ?');
      params.push(foodType);
    }
    if (availableOnly) {
      conditions.push('p.is_available = 1');
    }
    if (Number.isFinite(maxPrice) && maxPrice > 0) {
      conditions.push('COALESCE(p.sale_price_paise, p.base_price_paise) <= ?');
      params.push(Math.round(maxPrice * 100));
    }

    let orderClause = 'p.is_featured DESC, p.is_bestseller DESC, p.id ASC';
    if (sort === 'popular') {
      orderClause = 'p.is_bestseller DESC, p.is_featured DESC, p.id ASC';
    } else if (sort === 'price_asc') {
      orderClause = 'COALESCE(p.sale_price_paise, p.base_price_paise) ASC, p.id ASC';
    } else if (sort === 'price_desc') {
      orderClause = 'COALESCE(p.sale_price_paise, p.base_price_paise) DESC, p.id ASC';
    } else if (sort === 'newest') {
      orderClause = 'p.created_at DESC, p.id DESC';
    }

    const rows = db
      .prepare(
        `SELECT p.*, c.name AS category_name, c.slug AS category_slug
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY ${orderClause}`,
      )
      .all(...params) as Array<Record<string, unknown>>;

    res.json({ products: hydrateProducts(db, rows) });
  } catch (err) {
    console.error('Menu fetch error:', err);
    res.status(500).json({ error: 'Unable to load menu items.' });
  }
});

publicRouter.get('/menu/:slug', (req, res) => {
  try {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT p.*, c.name AS category_name, c.slug AS category_slug
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.slug = ? AND p.archived_at IS NULL AND c.is_active = 1`,
      )
      .get(req.params.slug) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Dish not found.' });
      return;
    }
    const [product] = hydrateProducts(db, [row]);
    res.json({ product });
  } catch (err) {
    console.error('Product detail error:', err);
    res.status(500).json({ error: 'Unable to load dish details.' });
  }
});

publicRouter.post(
  '/cart/quote',
  rateLimit({ windowMs: 60_000, max: 90, keyPrefix: 'cart-quote' }),
  attachOptionalAuth,
  (req: AuthRequest, res) => {
    try {
      const db = getDb();
      const body = req.body ?? {};
      const fulfilmentType: FulfilmentType =
        body.fulfilmentType === 'pickup' ? 'pickup' : 'delivery';
      const customerKey = req.authUser
        ? `user:${req.authUser.id}`
        : body.guestEmail
          ? `email:${String(body.guestEmail).trim().toLowerCase()}`
          : undefined;

      const result = buildServerCartQuote(db, {
        items: Array.isArray(body.items) ? body.items : [],
        fulfilmentType,
        postalCode: typeof body.postalCode === 'string' ? body.postalCode : '',
        couponCode: typeof body.couponCode === 'string' ? body.couponCode : '',
        customerKey,
      });

      res.json(result.quote);
    } catch (err) {
      console.error('Cart quote error:', err);
      res.status(500).json({ error: 'Unable to validate cart totals.' });
    }
  },
);

publicRouter.post(
  '/contact',
  rateLimit({ windowMs: 60_000, max: 10, keyPrefix: 'contact' }),
  (req, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      const email = String(req.body?.email ?? '').trim();
      const phone = String(req.body?.phone ?? '').trim();
      const message = String(req.body?.message ?? '').trim();

      if (name.length < 2 || !email.includes('@') || message.length < 10) {
        res.status(400).json({
          error: 'Please provide your name, a valid email address, and a message (at least 10 characters).',
        });
        return;
      }

      const db = getDb();
      db.prepare(
        `INSERT INTO contact_messages (name, email, phone, message) VALUES (?, ?, ?, ?)`,
      ).run(name.slice(0, 120), email.slice(0, 160), phone.slice(0, 30), message.slice(0, 2000));

      res.status(201).json({
        ok: true,
        message: 'Thank you. Your message has been recorded for our kitchen team.',
      });
    } catch (err) {
      console.error('Contact form error:', err);
      res.status(500).json({ error: 'Could not submit your message.' });
    }
  },
);
