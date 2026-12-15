# Architecture and Data Integrity Guidance

## 1. General approach
First preserve and extend the repository's existing architecture. Do not migrate frameworks or rewrite working code without explaining why. If starting from an empty repository, a reasonable default is:
- Next.js + React + TypeScript for the web application.
- Tailwind CSS plus scoped/custom CSS for styling.
- Supabase PostgreSQL for relational data.
- Supabase Auth for customer/admin identity if suitable.
- Supabase Storage for product imagery if suitable.
- Server-side route handlers/server actions or a separate Node service for trusted business logic.
- Razorpay for Indian payment processing after credentials are configured.

Choose a deployment model compatible with the repository and hosting target. Do not assume all runtimes support every Node package or background task.

## 2. Suggested domain boundaries
Keep these concerns separated:
- Catalog: categories, products, images, variants, customization groups/options.
- Cart: client experience plus server-side price/availability validation.
- Checkout: address, serviceability, fulfilment, coupon, total calculation.
- Orders: order creation, immutable item snapshots, status transitions.
- Payments: provider order creation, verification, webhook processing, refunds.
- Identity: customer profile, addresses, roles, authorization.
- Operations: admin, store settings, delivery zones, reports.
- Notifications: email/SMS/WhatsApp adapters, optional and credential-dependent.

## 3. Suggested relational entities
Adapt names to existing conventions and use migrations.

### `profiles`
- `id` — identity provider user ID / primary key.
- `full_name`
- `phone`
- `email`
- `created_at`, `updated_at`

### `user_roles` or equivalent
- `user_id`
- `role` (`customer`, `staff`, `admin`)
- Unique constraint on user and role as appropriate.
- Role assignment must be server-controlled, not self-service from the browser.

### `customer_addresses`
- `id`
- `user_id` nullable only if guest-address retention is intentionally supported.
- `recipient_name`, `phone`
- `address_line1`, `address_line2`, `area`, `city`, `state`, `postal_code`, `landmark`
- `created_at`, `updated_at`

### `categories`
- `id`, `name`, `slug`, `description`, `image_url`
- `is_active`, `sort_order`
- timestamps

### `products`
- `id`, `category_id`
- `name`, `slug`, `description`
- `base_price` in integer minor units (paise), not floating point
- optional `sale_price` in paise
- `food_type` only when business supplies reliable labels
- `is_available`, `is_featured`, `is_bestseller`
- `preparation_minutes` nullable
- timestamps, optional `archived_at`

### `product_images`
- `id`, `product_id`, `storage_path` or trusted URL, `alt_text`, `sort_order`

### `product_variants`
- `id`, `product_id`, `name`, `price_delta` or explicit price in paise
- `is_active`, `sort_order`

### `customization_groups`
- `id`, `product_id`, `name`
- `min_selections`, `max_selections`, `is_required`, `sort_order`

### `customization_options`
- `id`, `group_id`, `name`, `price_delta` in paise
- `is_active`, `sort_order`

### `coupons`
- `id`, `code` normalized and unique
- `discount_type` (`percentage`, `fixed`)
- `discount_value`
- `minimum_subtotal` in paise
- `maximum_discount` in paise nullable
- `starts_at`, `expires_at`
- `usage_limit`, `per_customer_limit`
- `is_active`

### `delivery_zones`
- `id`, `name`, `postal_codes` or a more precise supported geography model
- `delivery_fee` in paise
- `minimum_order` in paise
- `free_delivery_threshold` in paise nullable
- `is_active`

### `restaurant_settings`
- key/value or typed singleton configuration for business identity, contacts, hours, open state, fulfilment methods, fees, and operational settings.
- Restrict writes to administrators.

### `orders`
- `id`
- public `order_reference` (unguessable; unique)
- `user_id` nullable for guest orders
- guest contact fields as necessary
- fulfilment type (`delivery`, `pickup`)
- delivery address snapshot
- `status`
- `payment_status`
- `currency` (INR unless configured otherwise)
- `subtotal`, `discount_total`, `delivery_fee`, `tax_total`, `grand_total` in paise
- coupon reference/code snapshot where relevant
- customer notes
- timestamps

### `order_items`
- `id`, `order_id`, optional `product_id`
- immutable `product_name_snapshot`
- `variant_snapshot`
- `unit_price` in paise
- `quantity`
- customization snapshot (or normalized child table)
- `line_total` in paise
- item notes

### `payments`
- `id`, `order_id`
- provider and provider payment/order IDs
- amount in paise, currency
- status
- verified provider metadata needed for reconciliation, excluding secrets/card data
- idempotency key
- timestamps

### `order_status_events`
- `id`, `order_id`, `from_status`, `to_status`
- `changed_by`, `note`, `created_at`

### `reviews` (optional)
- `id`, customer/order relationship as appropriate, rating, text, moderation status, timestamps.
- Do not seed fake reviews.

## 4. Money and pricing
- Store money as integer paise for INR.
- Avoid binary floating-point arithmetic for currency.
- Centralize pricing logic on the server.
- Calculate product base/variant/customization totals, discounts, delivery, and tax consistently.
- Revalidate every cart line against current product status and price at checkout.
- Save immutable price/name/customization snapshots in the order.
- Document rounding and tax rules; do not invent tax rates.

## 5. Order creation and idempotency
- A checkout request must not create duplicate orders on retry.
- Use an idempotency token/key and database uniqueness where practical.
- Create order and order items transactionally.
- Reserve/validate stock only if inventory tracking is actually implemented.
- Ensure payment creation and order state transitions are consistent.
- Handle webhook retries safely.

## 6. Payment flow
1. Client submits checkout intent, not a trusted final amount.
2. Server validates customer, products, options, serviceability, coupons, and current prices.
3. Server computes final amount and creates a pending order/payment record.
4. Server creates the provider payment order.
5. Client completes provider checkout.
6. Server verifies provider signature/payment status.
7. Provider webhook is signature-verified and processed idempotently.
8. Order/payment state changes only after verified evidence.
9. Failed/abandoned payments remain accurately represented and can be retried or cancelled according to policy.

Do not expose Razorpay secret key or Supabase service-role key in browser code.

## 7. Authorization and data access
- Customers can read/update only their own profile and addresses.
- Customers can read only their own orders and order items.
- Guest order tracking requires an unguessable reference plus an additional verification mechanism; do not expose order data from sequential IDs.
- Staff/admin access is role-based and checked on the server.
- Only authorized roles can manage catalog, orders, coupons, settings, and reports.
- Role assignment must never rely on user-editable profile metadata.
- If using Supabase, enable and test RLS for exposed tables. Service-role operations belong only on trusted server code.
- Add tests for both allowed and denied access.

## 8. Real-time updates
Use Supabase Realtime, polling, or another appropriate mechanism for new orders and status changes. The backend remains the source of truth. Realtime events should not bypass authorization.

## 9. Image and asset management
- Store images in an approved storage provider.
- Save stable storage paths/URLs and alt text.
- Validate file type and size.
- Generate responsive variants where supported.
- Do not hotlink unknown or unlicensed images.
- Make placeholder assets easy to replace.

## 10. Environment variables
Maintain `.env.example` with variable names and safe placeholder values only. Typical variables may include:
- Public Supabase URL and anon key (if Supabase is used).
- Server-only Supabase service role key (never prefix as public).
- Razorpay key ID (public identifier) and secret (server-only).
- Webhook secret.
- App base URL.
- Notification provider credentials if implemented.

Use the exact variable names expected by the actual code. Document which are optional and which are required. Never include real secrets in the repository.

## 11. Operational reliability
- Structured server logs without sensitive personal/payment data.
- Safe user-facing errors.
- Database migrations checked into version control.
- Backup and restore considerations documented.
- Rate limiting for login, checkout, coupon validation, and tracking endpoints.
- Monitoring for payment webhook failures and order processing failures.
