import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb, getSettings, hydrateOrder } from '../db.ts';
import { buildServerCartQuote } from '../pricingService.ts';
import {
  attachOptionalAuth,
  generateOrderReference,
  isRazorpayConfigured,
  isValidPhone,
  isValidPostalCode,
  rateLimit,
  requireAuth,
  sanitizePhone,
  signDemoPaymentPayload,
  verifyRazorpaySignature,
  verifyWebhookSignature,
  type AuthRequest,
} from '../security.ts';
import type { DeliveryAddressInput, FulfilmentType, PaymentMethod } from '../../shared/types.ts';

export const ordersRouter = Router();

async function createRazorpayOrder(amountPaise: number, currency: string, receipt: string) {
  const keyId = process.env.RAZORPAY_KEY_ID!.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET!.trim();
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency,
      receipt,
    }),
  });

  if (!response.ok) {
    throw new Error(`Payment provider order creation failed (${response.status})`);
  }
  return (await response.json()) as { id: string; amount: number; currency: string };
}

ordersRouter.post(
  '/orders',
  rateLimit({ windowMs: 60_000, max: 20, keyPrefix: 'create-order' }),
  attachOptionalAuth,
  async (req: AuthRequest, res) => {
    try {
      const db = getDb();
      const settings = getSettings(db);
      const body = req.body ?? {};

      if (!settings.allowGuestCheckout && !req.authUser) {
        res.status(401).json({
          error: 'Please sign in to place an order (guest checkout is disabled).',
        });
        return;
      }

      const idempotencyKey = String(body.idempotencyKey ?? '').trim();
      if (idempotencyKey.length < 8 || idempotencyKey.length > 120) {
        res.status(400).json({ error: 'Missing valid idempotency key.' });
        return;
      }

      // Check existing idempotent order first
      const existingOrderRow = db
        .prepare('SELECT * FROM orders WHERE idempotency_key = ?')
        .get(idempotencyKey) as Record<string, unknown> | undefined;

      if (existingOrderRow) {
        const hydrated = hydrateOrder(db, existingOrderRow);
        const latestPayment = hydrated.payments[0];
        let demoPaymentChallenge = null;
        if (latestPayment && latestPayment.provider === 'demo' && latestPayment.status === 'pending') {
          const demoPayId = `demo_pay_${hydrated.orderReference}`;
          demoPaymentChallenge = {
            providerOrderId: latestPayment.providerOrderId,
            providerPaymentId: demoPayId,
            amountPaise: latestPayment.amountPaise,
            signature: signDemoPaymentPayload(
              latestPayment.providerOrderId,
              demoPayId,
              latestPayment.amountPaise,
            ),
          };
        }
        res.status(200).json({
          order: hydrated,
          idempotentReplay: true,
          paymentSession: latestPayment
            ? {
                provider: latestPayment.provider,
                providerOrderId: latestPayment.providerOrderId,
                amountPaise: latestPayment.amountPaise,
                currency: latestPayment.currency,
                isDemo: latestPayment.isDemo,
                razorpayKeyId:
                  latestPayment.provider === 'razorpay' ? process.env.RAZORPAY_KEY_ID : null,
                demoChallenge: demoPaymentChallenge,
              }
            : null,
        });
        return;
      }

      const fulfilmentType: FulfilmentType =
        body.fulfilmentType === 'pickup' ? 'pickup' : 'delivery';
      const requestedMethod = String(body.paymentMethod ?? '');
      const razorpayReady = isRazorpayConfigured();

      let paymentMethod: PaymentMethod;
      if (requestedMethod === 'cod') {
        if (!settings.codEnabled) {
          res.status(400).json({ error: 'Cash on Delivery is currently disabled.' });
          return;
        }
        paymentMethod = 'cod';
      } else if (razorpayReady) {
        paymentMethod = 'razorpay';
      } else {
        paymentMethod = 'demo_online';
      }

      const guestName = String(body.customerName ?? req.authUser?.fullName ?? '').trim();
      const guestEmail = String(body.customerEmail ?? req.authUser?.email ?? '')
        .trim()
        .toLowerCase();
      const guestPhone = sanitizePhone(String(body.customerPhone ?? req.authUser?.phone ?? ''));
      const customerNotes = String(body.customerNotes ?? '').trim().slice(0, 400);

      if (guestName.length < 2) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }
      if (!guestEmail || !guestEmail.includes('@')) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (!isValidPhone(guestPhone)) {
        res.status(400).json({ error: 'Please enter a valid 10–15 digit phone number.' });
        return;
      }

      let deliveryAddress: DeliveryAddressInput | null = null;
      if (fulfilmentType === 'delivery') {
        const addr = body.deliveryAddress ?? {};
        const recipientName = String(addr.recipientName ?? guestName).trim();
        const phone = sanitizePhone(String(addr.phone ?? guestPhone));
        const addressLine1 = String(addr.addressLine1 ?? '').trim();
        const addressLine2 = String(addr.addressLine2 ?? '').trim();
        const area = String(addr.area ?? '').trim();
        const city = String(addr.city ?? '').trim();
        const state = String(addr.state ?? '').trim();
        const postalCode = String(addr.postalCode ?? '').trim();
        const landmark = String(addr.landmark ?? '').trim();

        if (recipientName.length < 2 || !isValidPhone(phone) || addressLine1.length < 4 || city.length < 2) {
          res.status(400).json({
            error: 'Please complete all required delivery address fields (street address and city).',
          });
          return;
        }
        if (!isValidPostalCode(postalCode)) {
          res.status(400).json({ error: 'Please enter a valid 6-digit PIN code.' });
          return;
        }

        deliveryAddress = {
          recipientName: recipientName.slice(0, 120),
          phone,
          addressLine1: addressLine1.slice(0, 200),
          addressLine2: addressLine2.slice(0, 200),
          area: area.slice(0, 120),
          city: city.slice(0, 80),
          state: state.slice(0, 80),
          postalCode,
          landmark: landmark.slice(0, 140),
        };
      }

      const customerKey = req.authUser
        ? `user:${req.authUser.id}`
        : `email:${guestEmail}`;

      // Revalidate every product, price, variant, option, zone, and coupon on the server
      const serverQuote = buildServerCartQuote(db, {
        items: Array.isArray(body.items) ? body.items : [],
        fulfilmentType,
        postalCode: deliveryAddress?.postalCode ?? '',
        couponCode: typeof body.couponCode === 'string' ? body.couponCode : '',
        customerKey,
      });

      if (!serverQuote.quote.valid) {
        res.status(400).json({
          error: serverQuote.quote.errors[0] || 'Cart validation failed.',
          details: serverQuote.quote.errors,
          quote: serverQuote.quote,
        });
        return;
      }

      if (body.couponCode && serverQuote.quote.couponError) {
        res.status(400).json({
          error: serverQuote.quote.couponError,
          quote: serverQuote.quote,
        });
        return;
      }

      const orderReference = generateOrderReference();
      const grandTotalPaise = serverQuote.quote.grandTotalPaise;

      // Create provider payment order outside DB transaction if Razorpay
      let provider: 'razorpay' | 'demo' | 'cod' = 'cod';
      let providerOrderId = `cod_${orderReference}`;
      let isDemo = 0;

      if (paymentMethod === 'razorpay') {
        provider = 'razorpay';
        const rzpOrder = await createRazorpayOrder(
          grandTotalPaise,
          settings.currency,
          orderReference,
        );
        providerOrderId = rzpOrder.id;
      } else if (paymentMethod === 'demo_online') {
        provider = 'demo';
        providerOrderId = `demo_ord_${crypto.randomBytes(6).toString('hex')}`;
        isDemo = 1;
      }

      const initialPaymentStatus = paymentMethod === 'cod' ? 'cod_pending' : 'pending';

      db.exec('BEGIN IMMEDIATE');
      let orderId: number;
      try {
        const insertOrder = db
          .prepare(
            `INSERT INTO orders (
              order_reference, idempotency_key, user_id, guest_name, guest_email, guest_phone,
              fulfilment_type, delivery_zone_id, delivery_address_json, status, payment_status,
              payment_method, currency, subtotal_paise, discount_total_paise, delivery_fee_paise,
              tax_total_paise, grand_total_paise, coupon_code_snapshot, customer_notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'placed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            orderReference,
            idempotencyKey,
            req.authUser?.id ?? null,
            guestName.slice(0, 120),
            guestEmail.slice(0, 160),
            guestPhone,
            fulfilmentType,
            serverQuote.quote.matchedZone?.id ?? null,
            deliveryAddress ? JSON.stringify(deliveryAddress) : null,
            initialPaymentStatus,
            paymentMethod,
            settings.currency,
            serverQuote.quote.subtotalPaise,
            serverQuote.quote.discountTotalPaise,
            serverQuote.quote.deliveryFeePaise,
            serverQuote.quote.taxTotalPaise,
            grandTotalPaise,
            serverQuote.quote.appliedCoupon?.code ?? null,
            customerNotes,
          );

        orderId = Number(insertOrder.lastInsertRowid);

        const insertItem = db.prepare(
          `INSERT INTO order_items (
            order_id, product_id, product_name_snapshot, variant_snapshot_json,
            customizations_snapshot_json, unit_price_paise, quantity, line_total_paise, item_notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        );

        for (const line of serverQuote.resolvedLines) {
          insertItem.run(
            orderId,
            line.productId,
            line.productName,
            line.variantSnapshot ? JSON.stringify(line.variantSnapshot) : null,
            JSON.stringify(line.customizationsSnapshot),
            line.unitPricePaise,
            line.quantity,
            line.lineTotalPaise,
            line.itemNotes,
          );
        }

        if (serverQuote.resolvedCouponId) {
          db.prepare(
            `UPDATE coupons SET usage_count = usage_count + 1, updated_at = datetime('now') WHERE id = ?`,
          ).run(serverQuote.resolvedCouponId);
          db.prepare(
            `INSERT INTO coupon_redemptions (coupon_id, order_id, customer_key) VALUES (?, ?, ?)`,
          ).run(serverQuote.resolvedCouponId, orderId, customerKey);
        }

        db.prepare(
          `INSERT INTO payments (
            order_id, provider, provider_order_id, amount_paise, currency, status, is_demo, idempotency_key
          ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
        ).run(
          orderId,
          provider,
          providerOrderId,
          grandTotalPaise,
          settings.currency,
          isDemo,
          `pay:${idempotencyKey}`,
        );

        const actorLabel = req.authUser
          ? `${req.authUser.fullName} (Customer)`
          : `${guestName} (Guest)`;
        db.prepare(
          `INSERT INTO order_status_events (order_id, from_status, to_status, changed_by_user_id, changed_by_label, note)
           VALUES (?, NULL, 'placed', ?, ?, ?)`,
        ).run(
          orderId,
          req.authUser?.id ?? null,
          actorLabel,
          paymentMethod === 'cod'
            ? 'Order placed with Cash on Delivery'
            : paymentMethod === 'demo_online'
              ? 'Order placed — awaiting Demo Mode payment verification'
              : 'Order placed — awaiting Razorpay payment verification',
        );

        db.exec('COMMIT');
      } catch (txErr) {
        db.exec('ROLLBACK');
        throw txErr;
      }

      const freshRow = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(orderId) as Record<string, unknown>;
      const order = hydrateOrder(db, freshRow);

      let demoChallenge = null;
      if (provider === 'demo') {
        const demoPayId = `demo_pay_${orderReference}`;
        demoChallenge = {
          providerOrderId,
          providerPaymentId: demoPayId,
          amountPaise: grandTotalPaise,
          signature: signDemoPaymentPayload(providerOrderId, demoPayId, grandTotalPaise),
        };
      }

      res.status(201).json({
        order,
        idempotentReplay: false,
        paymentSession: {
          provider,
          providerOrderId,
          amountPaise: grandTotalPaise,
          currency: settings.currency,
          isDemo: Boolean(isDemo),
          razorpayKeyId: provider === 'razorpay' ? process.env.RAZORPAY_KEY_ID : null,
          demoChallenge,
        },
      });
    } catch (err) {
      console.error('Create order error:', err);
      res.status(500).json({ error: 'Unable to create order. Please try again.' });
    }
  },
);

// Server-side payment verification (Razorpay HMAC signature OR HMAC-signed Demo outcome)
ordersRouter.post(
  '/payments/verify',
  rateLimit({ windowMs: 60_000, max: 30, keyPrefix: 'pay-verify' }),
  (req, res) => {
    try {
      const db = getDb();
      const orderReference = String(req.body?.orderReference ?? '').trim();
      const providerOrderId = String(req.body?.providerOrderId ?? '').trim();
      const providerPaymentId = String(req.body?.providerPaymentId ?? '').trim();
      const signature = String(req.body?.signature ?? '').trim();
      const outcome = String(req.body?.outcome ?? 'paid'); // 'paid' | 'failed' | 'cancelled'
      const clientAmountPaise =
        req.body?.amountPaise !== undefined ? Number(req.body.amountPaise) : null;

      if (!orderReference || !providerOrderId) {
        res.status(400).json({ error: 'Order reference and payment order ID are required.' });
        return;
      }

      const orderRow = db
        .prepare('SELECT * FROM orders WHERE order_reference = ?')
        .get(orderReference) as Record<string, unknown> | undefined;
      if (!orderRow) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const paymentRow = db
        .prepare('SELECT * FROM payments WHERE order_id = ? AND provider_order_id = ?')
        .get(Number(orderRow.id), providerOrderId) as Record<string, unknown> | undefined;
      if (!paymentRow) {
        res.status(404).json({ error: 'Payment record not found.' });
        return;
      }

      const expectedAmount = Number(paymentRow.amount_paise);
      if (clientAmountPaise !== null && clientAmountPaise !== expectedAmount) {
        res.status(400).json({
          error: 'Payment amount mismatch detected. Order remains unpaid.',
        });
        return;
      }

      const provider = String(paymentRow.provider);

      // Idempotent guard if already paid
      if (String(paymentRow.status) === 'paid') {
        res.json({ order: hydrateOrder(db, orderRow), alreadyVerified: true });
        return;
      }

      if (outcome === 'failed' || outcome === 'cancelled') {
        const nextPayStatus = outcome === 'cancelled' ? 'cancelled' : 'failed';
        db.exec('BEGIN IMMEDIATE');
        try {
          db.prepare(
            `UPDATE payments SET status = ?, updated_at = datetime('now') WHERE id = ?`,
          ).run(nextPayStatus, Number(paymentRow.id));
          db.prepare(
            `UPDATE orders SET payment_status = ?, updated_at = datetime('now') WHERE id = ?`,
          ).run(nextPayStatus, Number(orderRow.id));
          db.prepare(
            `INSERT INTO order_status_events (order_id, from_status, to_status, changed_by_label, note)
             VALUES (?, ?, ?, 'Payment System', ?)`,
          ).run(
            Number(orderRow.id),
            String(orderRow.status),
            String(orderRow.status),
            outcome === 'cancelled'
              ? 'Customer cancelled payment checkout'
              : 'Payment authorization failed — order remains unpaid',
          );
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
        const updated = db
          .prepare('SELECT * FROM orders WHERE id = ?')
          .get(Number(orderRow.id)) as Record<string, unknown>;
        res.json({ order: hydrateOrder(db, updated), verified: false });
        return;
      }

      // Verify cryptographic signature before marking paid
      if (provider === 'razorpay') {
        if (!isRazorpayConfigured()) {
          res.status(500).json({ error: 'Razorpay credentials not configured on server.' });
          return;
        }
        const validSig = verifyRazorpaySignature(
          providerOrderId,
          providerPaymentId,
          signature,
          process.env.RAZORPAY_KEY_SECRET!.trim(),
        );
        if (!validSig) {
          res.status(400).json({ error: 'Invalid payment signature. Verification rejected.' });
          return;
        }
      } else if (provider === 'demo') {
        const expectedDemoSig = signDemoPaymentPayload(
          providerOrderId,
          providerPaymentId,
          expectedAmount,
        );
        const a = Buffer.from(signature);
        const b = Buffer.from(expectedDemoSig);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          res.status(400).json({ error: 'Invalid demo payment verification signature.' });
          return;
        }
      } else {
        res.status(400).json({ error: 'This payment method does not use online signature verification.' });
        return;
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(
          `UPDATE payments
           SET status = 'paid', provider_payment_id = ?, updated_at = datetime('now')
           WHERE id = ?`,
        ).run(providerPaymentId, Number(paymentRow.id));

        db.prepare(
          `UPDATE orders SET payment_status = 'paid', updated_at = datetime('now') WHERE id = ?`,
        ).run(Number(orderRow.id));

        db.prepare(
          `INSERT INTO order_status_events (order_id, from_status, to_status, changed_by_label, note)
           VALUES (?, ?, ?, 'Payment Verification', ?)`,
        ).run(
          Number(orderRow.id),
          String(orderRow.status),
          String(orderRow.status),
          provider === 'demo'
            ? `Demo Mode payment verified server-side (${providerPaymentId}) — Not a real charge`
            : `Razorpay payment verified server-side (${providerPaymentId})`,
        );

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const updated = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(Number(orderRow.id)) as Record<string, unknown>;
      res.json({ order: hydrateOrder(db, updated), verified: true });
    } catch (err) {
      console.error('Payment verification error:', err);
      res.status(500).json({ error: 'Payment verification failed.' });
    }
  },
);

// Signed, idempotent Razorpay webhook endpoint (expects raw Buffer body)
export function handleRazorpayWebhook(req: AuthRequest, res: import('express').Response): void {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
      res.status(503).json({ error: 'Razorpay webhook secret is not configured.' });
      return;
    }

    const signature = String(req.headers['x-razorpay-signature'] ?? '');
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));

    if (!signature || !verifyWebhookSignature(rawBody, signature, webhookSecret)) {
      res.status(400).json({ error: 'Invalid webhook signature.' });
      return;
    }

    const payload = JSON.parse(rawBody.toString('utf8'));
    const eventId =
      String(req.headers['x-razorpay-event-id'] ?? '') ||
      `${payload.event}:${payload.payload?.payment?.entity?.id ?? ''}`;
    const eventType = String(payload.event ?? '');
    const paymentEntity = payload.payload?.payment?.entity;

    if (!eventId || !paymentEntity?.order_id) {
      res.status(200).json({ ok: true, ignored: true });
      return;
    }

    const db = getDb();
    const already = db
      .prepare('SELECT id FROM webhook_events WHERE event_id = ?')
      .get(eventId);
    if (already) {
      res.status(200).json({ ok: true, duplicate: true });
      return;
    }

    const paymentRow = db
      .prepare('SELECT * FROM payments WHERE provider_order_id = ?')
      .get(String(paymentEntity.order_id)) as Record<string, unknown> | undefined;

    if (!paymentRow) {
      res.status(200).json({ ok: true, unmatched: true });
      return;
    }

    const expectedAmount = Number(paymentRow.amount_paise);
    const webhookAmount = Number(paymentEntity.amount ?? 0);
    if (webhookAmount !== expectedAmount) {
      console.error('Webhook amount mismatch:', {
        providerOrderId: paymentEntity.order_id,
        expectedAmount,
        webhookAmount,
      });
      res.status(400).json({ error: 'Webhook amount mismatch.' });
      return;
    }

    const orderId = Number(paymentRow.order_id);
    const orderRow = db
      .prepare('SELECT order_reference, status FROM orders WHERE id = ?')
      .get(orderId) as { order_reference: string; status: string };

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO webhook_events (provider, event_id, event_type, order_reference)
         VALUES ('razorpay', ?, ?, ?)`,
      ).run(eventId, eventType, orderRow.order_reference);

      if (eventType === 'payment.captured') {
        db.prepare(
          `UPDATE payments SET status = 'paid', provider_payment_id = ?, updated_at = datetime('now') WHERE id = ?`,
        ).run(String(paymentEntity.id), Number(paymentRow.id));
        db.prepare(
          `UPDATE orders SET payment_status = 'paid', updated_at = datetime('now') WHERE id = ?`,
        ).run(orderId);
      } else if (eventType === 'payment.failed') {
        db.prepare(
          `UPDATE payments SET status = 'failed', provider_payment_id = ?, updated_at = datetime('now') WHERE id = ?`,
        ).run(String(paymentEntity.id), Number(paymentRow.id));
        db.prepare(
          `UPDATE orders SET payment_status = 'failed', updated_at = datetime('now') WHERE id = ? AND payment_status != 'paid'`,
        ).run(orderId);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Webhook processing error:', err);
    res.status(500).json({ error: 'Webhook processing failed.' });
  }
}

// Guest order tracking: requires unguessable order reference PLUS matching phone or email
ordersRouter.post(
  '/orders/track',
  rateLimit({ windowMs: 60_000, max: 20, keyPrefix: 'order-track' }),
  (req, res) => {
    try {
      const orderReference = String(req.body?.orderReference ?? '').trim().toUpperCase();
      const contact = String(req.body?.contact ?? '').trim();

      if (!orderReference || !contact) {
        res.status(400).json({
          error: 'Please enter both your order reference and the phone number or email used at checkout.',
        });
        return;
      }

      const db = getDb();
      const row = db
        .prepare('SELECT * FROM orders WHERE UPPER(order_reference) = ?')
        .get(orderReference) as Record<string, unknown> | undefined;

      if (!row) {
        res.status(404).json({
          error: 'No order matched that reference and contact combination.',
        });
        return;
      }

      const contactLower = contact.toLowerCase();
      const contactDigits = contact.replace(/\D/g, '');
      const storedEmail = String(row.guest_email).toLowerCase();
      const storedDigits = String(row.guest_phone).replace(/\D/g, '');

      const emailMatch = contactLower === storedEmail;
      const phoneMatch =
        contactDigits.length >= 10 &&
        storedDigits.length >= 10 &&
        storedDigits.slice(-10) === contactDigits.slice(-10);

      if (!emailMatch && !phoneMatch) {
        res.status(403).json({
          error: 'No order matched that reference and contact combination.',
        });
        return;
      }

      res.json({ order: hydrateOrder(db, row) });
    } catch (err) {
      console.error('Track order error:', err);
      res.status(500).json({ error: 'Unable to retrieve order tracking details.' });
    }
  },
);

// Authenticated customer can fetch own order by reference (or staff/admin any order)
ordersRouter.get('/orders/:orderReference', requireAuth, (req: AuthRequest, res) => {
  const db = getDb();
  const ref = String(req.params.orderReference).trim().toUpperCase();
  const row = db
    .prepare('SELECT * FROM orders WHERE UPPER(order_reference) = ?')
    .get(ref) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const isPrivileged = req.authUser!.role === 'admin' || req.authUser!.role === 'staff';
  if (!isPrivileged && Number(row.user_id) !== req.authUser!.id) {
    res.status(403).json({ error: 'You do not have permission to view this order.' });
    return;
  }

  res.json({ order: hydrateOrder(db, row) });
});
