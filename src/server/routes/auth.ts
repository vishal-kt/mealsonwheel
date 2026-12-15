import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb, hydrateOrder, hydrateProducts } from '../db.ts';
import {
  attachOptionalAuth,
  hashPassword,
  isValidPhone,
  isValidPostalCode,
  rateLimit,
  requireAuth,
  sanitizePhone,
  signSessionToken,
  verifyPassword,
  type AuthRequest,
} from '../security.ts';
import type { UserProfile } from '../../shared/types.ts';

export const authRouter = Router();

function countAdmins(): number {
  const db = getDb();
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'")
    .get() as { cnt: number };
  return row.cnt;
}

authRouter.get('/auth/status', attachOptionalAuth, (req: AuthRequest, res) => {
  const hasAdmin = countAdmins() > 0;
  const requiresPasscode = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim());
  res.json({
    hasAdmin,
    requiresPasscode,
    user: req.authUser ?? null,
  });
});

// One-time atomic first-run admin bootstrap (locks permanently once any admin exists)
authRouter.post(
  '/auth/admin/bootstrap',
  rateLimit({ windowMs: 60_000, max: 10, keyPrefix: 'admin-bootstrap' }),
  (req, res) => {
    try {
      const db = getDb();
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const fullName = String(req.body?.fullName ?? '').trim();
      const password = String(req.body?.password ?? '');
      const passcode = String(req.body?.passcode ?? '').trim();

      const configuredPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
      if (configuredPasscode) {
        const a = Buffer.from(passcode);
        const b = Buffer.from(configuredPasscode);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          res.status(403).json({ error: 'Invalid admin bootstrap passcode.' });
          return;
        }
      }

      if (!email || !email.includes('@') || fullName.length < 2 || password.length < 8) {
        res.status(400).json({
          error: 'Please enter a valid email, name (2+ chars), and password (8+ characters).',
        });
        return;
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        const existingAdmins = db
          .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'")
          .get() as { cnt: number };
        if (existingAdmins.cnt > 0) {
          db.exec('ROLLBACK');
          res.status(403).json({
            error: 'An administrator account has already been configured. Please sign in instead.',
          });
          return;
        }

        const dup = db
          .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
          .get(email);
        if (dup) {
          db.exec('ROLLBACK');
          res.status(409).json({ error: 'An account with this email already exists.' });
          return;
        }

        const { hash, salt } = hashPassword(password);
        const result = db
          .prepare(
            `INSERT INTO users (email, full_name, phone, password_hash, password_salt, role)
             VALUES (?, ?, '', ?, ?, 'admin')`,
          )
          .run(email, fullName.slice(0, 120), hash, salt);

        const userId = Number(result.lastInsertRowid);
        db.exec('COMMIT');

        const token = signSessionToken(userId, 'admin');
        const user: UserProfile = {
          id: userId,
          email,
          fullName: fullName.slice(0, 120),
          phone: '',
          role: 'admin',
        };
        res.status(201).json({ token, user });
      } catch (innerErr) {
        db.exec('ROLLBACK');
        throw innerErr;
      }
    } catch (err) {
      console.error('Admin bootstrap error:', err);
      res.status(500).json({ error: 'Unable to initialize administrator account.' });
    }
  },
);

authRouter.post(
  '/auth/register',
  rateLimit({ windowMs: 60_000, max: 15, keyPrefix: 'auth-register' }),
  (req, res) => {
    try {
      const db = getDb();
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const fullName = String(req.body?.fullName ?? '').trim();
      const phone = sanitizePhone(String(req.body?.phone ?? ''));
      const password = String(req.body?.password ?? '');

      if (!email || !email.includes('@')) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (fullName.length < 2) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }
      if (phone && !isValidPhone(phone)) {
        res.status(400).json({ error: 'Please enter a valid 10–15 digit phone number.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        return;
      }

      const existing = db
        .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
        .get(email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      // Role is strictly server-controlled as 'customer'
      const { hash, salt } = hashPassword(password);
      const inserted = db
        .prepare(
          `INSERT INTO users (email, full_name, phone, password_hash, password_salt, role)
           VALUES (?, ?, ?, ?, ?, 'customer')`,
        )
        .run(email, fullName.slice(0, 120), phone, hash, salt);

      const userId = Number(inserted.lastInsertRowid);
      const token = signSessionToken(userId, 'customer');
      res.status(201).json({
        token,
        user: {
          id: userId,
          email,
          fullName: fullName.slice(0, 120),
          phone,
          role: 'customer',
        } satisfies UserProfile,
      });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Unable to create your account.' });
    }
  },
);

authRouter.post(
  '/auth/login',
  rateLimit({ windowMs: 60_000, max: 20, keyPrefix: 'auth-login' }),
  (req, res) => {
    try {
      const db = getDb();
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');

      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const row = db
        .prepare(
          'SELECT id, email, full_name, phone, password_hash, password_salt, role, created_at FROM users WHERE LOWER(email) = ?',
        )
        .get(email) as Record<string, unknown> | undefined;

      if (
        !row ||
        !verifyPassword(password, String(row.password_hash), String(row.password_salt))
      ) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const user: UserProfile = {
        id: Number(row.id),
        email: String(row.email),
        fullName: String(row.full_name),
        phone: String(row.phone ?? ''),
        role: String(row.role) as UserProfile['role'],
        createdAt: String(row.created_at),
      };
      const token = signSessionToken(user.id, user.role);
      res.json({ token, user });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Sign-in failed. Please try again.' });
    }
  },
);

authRouter.post(
  '/auth/password-reset/request',
  rateLimit({ windowMs: 60_000, max: 5, keyPrefix: 'pw-reset' }),
  (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    const smtpConfigured = Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim());
    if (!smtpConfigured) {
      res.status(503).json({
        error:
          'Automated password reset emails are not enabled yet because an email provider (SMTP) is not configured. Please contact restaurant support.',
      });
      return;
    }

    // Store hashed reset token when SMTP is configured
    const db = getDb();
    const userRow = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
      .get(email) as { id: number } | undefined;
    if (userRow) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      db.prepare(
        `INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)`,
      ).run(userRow.id, tokenHash, expiresAt);
    }

    res.json({
      ok: true,
      message: 'If an account matches this email, password reset instructions have been queued.',
    });
  },
);

// Authenticated customer profile & addresses (strictly scoped to req.authUser.id)
authRouter.get('/account/profile', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.authUser });
});

authRouter.put('/account/profile', requireAuth, (req: AuthRequest, res) => {
  try {
    const fullName = String(req.body?.fullName ?? '').trim();
    const phone = sanitizePhone(String(req.body?.phone ?? ''));

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (phone && !isValidPhone(phone)) {
      res.status(400).json({ error: 'Please provide a valid phone number.' });
      return;
    }

    const db = getDb();
    db.prepare(
      `UPDATE users SET full_name = ?, phone = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(fullName.slice(0, 120), phone, req.authUser!.id);

    res.json({
      user: {
        ...req.authUser!,
        fullName: fullName.slice(0, 120),
        phone,
      },
    });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

authRouter.get('/account/addresses', requireAuth, (req: AuthRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      'SELECT * FROM customer_addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC',
    )
    .all(req.authUser!.id) as Array<Record<string, unknown>>;

  res.json({
    addresses: rows.map((r) => ({
      id: Number(r.id),
      label: String(r.label),
      recipientName: String(r.recipient_name),
      phone: String(r.phone),
      addressLine1: String(r.address_line1),
      addressLine2: String(r.address_line2 ?? ''),
      area: String(r.area ?? ''),
      city: String(r.city),
      state: String(r.state ?? ''),
      postalCode: String(r.postal_code),
      landmark: String(r.landmark ?? ''),
      isDefault: Boolean(r.is_default),
    })),
  });
});

authRouter.post('/account/addresses', requireAuth, (req: AuthRequest, res) => {
  try {
    const b = req.body ?? {};
    const label = String(b.label ?? 'Home').trim().slice(0, 40) || 'Home';
    const recipientName = String(b.recipientName ?? '').trim();
    const phone = sanitizePhone(String(b.phone ?? ''));
    const addressLine1 = String(b.addressLine1 ?? '').trim();
    const addressLine2 = String(b.addressLine2 ?? '').trim();
    const area = String(b.area ?? '').trim();
    const city = String(b.city ?? '').trim();
    const state = String(b.state ?? '').trim();
    const postalCode = String(b.postalCode ?? '').trim();
    const landmark = String(b.landmark ?? '').trim();
    const isDefault = Boolean(b.isDefault);

    if (recipientName.length < 2 || !isValidPhone(phone) || addressLine1.length < 4 || city.length < 2) {
      res.status(400).json({
        error: 'Please fill recipient name, valid phone, street address, and city.',
      });
      return;
    }
    if (!isValidPostalCode(postalCode)) {
      res.status(400).json({ error: 'Please enter a valid 6-digit PIN code.' });
      return;
    }

    const db = getDb();
    if (isDefault) {
      db.prepare('UPDATE customer_addresses SET is_default = 0 WHERE user_id = ?').run(
        req.authUser!.id,
      );
    }
    const inserted = db
      .prepare(
        `INSERT INTO customer_addresses (
          user_id, label, recipient_name, phone, address_line1, address_line2,
          area, city, state, postal_code, landmark, is_default
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        req.authUser!.id,
        label,
        recipientName.slice(0, 120),
        phone,
        addressLine1.slice(0, 200),
        addressLine2.slice(0, 200),
        area.slice(0, 120),
        city.slice(0, 80),
        state.slice(0, 80),
        postalCode,
        landmark.slice(0, 140),
        isDefault ? 1 : 0,
      );

    res.status(201).json({ id: Number(inserted.lastInsertRowid) });
  } catch (err) {
    console.error('Add address error:', err);
    res.status(500).json({ error: 'Unable to save address.' });
  }
});

authRouter.delete('/account/addresses/:id', requireAuth, (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid address ID.' });
    return;
  }
  const db = getDb();
  const result = db
    .prepare('DELETE FROM customer_addresses WHERE id = ? AND user_id = ?')
    .run(id, req.authUser!.id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Address not found.' });
    return;
  }
  res.json({ ok: true });
});

authRouter.get('/account/orders', requireAuth, (req: AuthRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50')
    .all(req.authUser!.id) as Array<Record<string, unknown>>;

  res.json({ orders: rows.map((r) => hydrateOrder(db, r)) });
});

// Reorder builds fresh cart items using current product availability and live prices
authRouter.post('/account/orders/:orderReference/reorder', requireAuth, (req: AuthRequest, res) => {
  try {
    const db = getDb();
    const orderRow = db
      .prepare('SELECT * FROM orders WHERE order_reference = ? AND user_id = ?')
      .get(req.params.orderReference, req.authUser!.id) as Record<string, unknown> | undefined;

    if (!orderRow) {
      res.status(404).json({ error: 'Order not found in your account.' });
      return;
    }
    const order = hydrateOrder(db, orderRow);
    const warnings: string[] = [];
    const cartItems = [];

    for (const item of order.items) {
      if (!item.productId) {
        warnings.push(`"${item.productNameSnapshot}" is no longer available.`);
        continue;
      }
      const pRow = db
        .prepare(
          `SELECT p.*, c.name AS category_name, c.slug AS category_slug
           FROM products p JOIN categories c ON c.id = p.category_id
           WHERE p.id = ? AND p.archived_at IS NULL AND c.is_active = 1`,
        )
        .get(item.productId) as Record<string, unknown> | undefined;

      if (!pRow) {
        warnings.push(`"${item.productNameSnapshot}" is no longer on the menu.`);
        continue;
      }
      const [product] = hydrateProducts(db, [pRow]);
      if (!product.isAvailable) {
        warnings.push(`"${product.name}" is currently sold out and was skipped.`);
        continue;
      }

      const matchedVariant = item.variantSnapshot
        ? product.variants.find((v) => v.isActive && v.name === item.variantSnapshot?.name) ??
          product.variants.find((v) => v.isActive) ??
          null
        : product.variants.find((v) => v.isActive) ?? null;

      // Match saved customization names against current active options
      const matchedOptionIds: number[] = [];
      const matchedLabels: string[] = [];
      for (const group of product.customizationGroups) {
        const groupMatched: number[] = [];
        for (const snap of item.customizationsSnapshot) {
          if (snap.groupName === group.name) {
            const opt = group.options.find((o) => o.isActive && o.name === snap.optionName);
            if (opt && groupMatched.length < group.maxSelections) {
              groupMatched.push(opt.id);
              matchedLabels.push(opt.name);
            }
          }
        }
        // Satisfy required group defaults if old option disappeared
        if (group.isRequired && groupMatched.length < Math.max(1, group.minSelections)) {
          for (const opt of group.options.filter((o) => o.isActive)) {
            if (!groupMatched.includes(opt.id)) {
              groupMatched.push(opt.id);
              matchedLabels.push(opt.name);
              if (groupMatched.length >= Math.max(1, group.minSelections)) break;
            }
          }
        }
        matchedOptionIds.push(...groupMatched);
      }

      const effectiveBase =
        product.salePricePaise !== null && product.salePricePaise < product.basePricePaise
          ? product.salePricePaise
          : product.basePricePaise;
      const optionSum = product.customizationGroups
        .flatMap((g) => g.options)
        .filter((o) => matchedOptionIds.includes(o.id))
        .reduce((acc, o) => acc + o.priceDeltaPaise, 0);
      const unitPricePaiseHint =
        effectiveBase + (matchedVariant?.priceDeltaPaise ?? 0) + optionSum;

      cartItems.push({
        cartKey: `${product.id}-${matchedVariant?.id ?? 'base'}-${matchedOptionIds.sort().join(',')}-${item.itemNotes}`,
        productId: product.id,
        productSlug: product.slug,
        productName: product.name,
        imageUrl: product.imageUrl,
        variantId: matchedVariant?.id ?? null,
        variantName: matchedVariant?.name ?? null,
        customizationOptionIds: matchedOptionIds,
        customizationLabels: matchedLabels,
        unitPricePaiseHint,
        quantity: item.quantity,
        itemNotes: item.itemNotes,
      });
    }

    res.json({ cartItems, warnings });
  } catch (err) {
    console.error('Reorder error:', err);
    res.status(500).json({ error: 'Unable to prepare reorder.' });
  }
});
