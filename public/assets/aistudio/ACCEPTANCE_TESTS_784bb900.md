# Acceptance Tests — Meals of Wheels

Use a local/test environment and non-production payment credentials. Never test by charging a real customer without explicit authorization.

## A. Public website
- [ ] Homepage loads without runtime errors.
- [ ] Navigation links lead to valid pages.
- [ ] Hero CTAs work.
- [ ] Categories are loaded from persisted data.
- [ ] Featured products reflect database data.
- [ ] Footer displays only configured business information.
- [ ] Missing optional business information is handled gracefully.

## B. Menu and product
- [ ] Menu loads active categories and available products.
- [ ] Search returns relevant products.
- [ ] Category and other filters work together.
- [ ] Sorting works and is deterministic.
- [ ] Unavailable products cannot be added.
- [ ] Product details show correct images, descriptions, and prices.
- [ ] Variant selection changes price correctly.
- [ ] Required customization groups enforce minimum selections.
- [ ] Maximum selection limits are enforced.
- [ ] Add-on pricing is correct.
- [ ] Invalid/stale product data is rejected by server checkout validation.

## C. Cart
- [ ] Add product to cart.
- [ ] Update quantity.
- [ ] Remove item.
- [ ] Preserve variant/customization selections.
- [ ] Cart survives page refresh.
- [ ] Guest and signed-in cart behavior is correct.
- [ ] Coupon applies only when valid.
- [ ] Expired, inactive, exhausted, or below-minimum coupon is rejected.
- [ ] Subtotal, discount, delivery, tax (if configured), and total are correct.
- [ ] Tampering with browser-supplied price/total does not change server total.

## D. Checkout
- [ ] Required customer fields validate.
- [ ] Invalid phone/postal code is rejected according to configured rules.
- [ ] Delivery outside service zone is rejected.
- [ ] Pickup is available only when enabled.
- [ ] Delivery is available only when enabled.
- [ ] Store closed behavior matches configured preorder policy.
- [ ] Minimum order is enforced.
- [ ] Final order summary matches server calculation.
- [ ] Double-click/retry does not create duplicate orders.
- [ ] Order item snapshots preserve the selected name, price, variant, and customizations.

## E. Payments
- [ ] Sandbox payment success is verified server-side.
- [ ] Failed payment does not become paid.
- [ ] Cancelled checkout is represented accurately.
- [ ] Invalid signature is rejected.
- [ ] Webhook signature is verified.
- [ ] Repeated webhook does not duplicate state changes.
- [ ] Amount mismatch is rejected/flagged.
- [ ] Secrets are not exposed in browser bundles or logs.
- [ ] Demo mode is visibly labelled and never presented as a real payment.

## F. Order tracking
- [ ] Confirmation page shows correct order reference and summary.
- [ ] Tracking displays actual persisted order status.
- [ ] Valid status transitions update tracking.
- [ ] Invalid status transitions are rejected.
- [ ] Status event history records actor and timestamp.
- [ ] Customer cannot retrieve another customer's order.
- [ ] Guest tracking requires secure reference and verification.
- [ ] No fake GPS tracking is shown.

## G. Admin
- [ ] Unauthenticated visitor cannot access admin routes or APIs.
- [ ] Customer role cannot perform admin operations.
- [ ] Admin can create/edit/archive products.
- [ ] Admin can create/edit categories.
- [ ] Admin can manage variants and customizations.
- [ ] Admin can change availability.
- [ ] Admin can view incoming orders.
- [ ] Admin can update only valid order statuses.
- [ ] Admin can record cancellation/rejection reason.
- [ ] Admin can manage coupons.
- [ ] Admin can change store settings.
- [ ] Dashboard metrics use actual data.
- [ ] Reports respect date filters and order/payment status.
- [ ] Sensitive customer information is not exposed unnecessarily.

## H. Customer account
- [ ] Sign-up/login/logout work if accounts are enabled.
- [ ] Password reset works if supported by provider configuration.
- [ ] Customer can update own profile.
- [ ] Customer can manage own addresses.
- [ ] Customer can view own orders only.
- [ ] Reorder creates a new cart using current product availability/prices.

## I. Responsive, accessibility, and performance
- [ ] No horizontal overflow at all target viewports.
- [ ] Navigation works on mobile.
- [ ] Cart and checkout are usable on touch devices.
- [ ] Forms have labels and useful error messages.
- [ ] Keyboard navigation and visible focus work.
- [ ] Reduced-motion preference is respected.
- [ ] Images have appropriate alt text and dimensions.
- [ ] No major console errors.
- [ ] Production build succeeds.

## J. Deployment readiness
- [ ] `.env.example` is complete and contains no secrets.
- [ ] Migrations are version-controlled.
- [ ] RLS/authorization policies are tested.
- [ ] Admin bootstrap procedure is documented and secure.
- [ ] Payment webhook URL and setup are documented.
- [ ] Backup/restore and rollback considerations are documented.
- [ ] README contains verified install, dev, test, build, and deployment commands.
