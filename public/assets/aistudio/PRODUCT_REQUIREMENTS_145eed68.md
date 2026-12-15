# Product Requirements — Meals of Wheels

## 1. Product vision
Meals of Wheels is a restaurant/food-store website where customers can browse food, customize items, place delivery or pickup orders, pay using enabled methods, and follow the actual order status. Restaurant staff use a protected admin dashboard to manage the operation.

The product must balance:
1. Premium visual presentation and appetizing food photography.
2. Fast, simple customer ordering, especially on mobile.
3. Reliable backend, payment, and restaurant administration.

## 2. Users and roles
### Guest customer
- Browse homepage and menu.
- Search and filter products.
- View product details and options.
- Maintain a cart.
- Place an order using guest checkout if enabled.
- Track an order using a secure reference plus verification.

### Registered customer (optional)
- All guest capabilities.
- Manage profile and saved addresses.
- View their own order history.
- Reorder a previous order.

### Staff / order manager
- View incoming orders.
- Confirm/reject orders where permitted.
- Update preparation and fulfilment status.
- View relevant order and payment details.

### Administrator
- All staff capabilities.
- Manage products, categories, pricing, variants, add-ons, availability, offers, store settings, delivery zones, and reports.
- Manage staff/admin access according to the implemented role model.

## 3. Customer-facing routes
Implement routes appropriate to the existing framework. Suggested routes:
- `/` — homepage.
- `/menu` — searchable, filterable menu.
- `/menu/[slug]` — product details, if separate product pages are used.
- `/cart` — cart.
- `/checkout` — checkout.
- `/order/[orderReference]` — confirmation/tracking, protected appropriately.
- `/account` — customer profile and order history, if accounts are enabled.
- `/offers` — active promotions.
- `/about` — brand information.
- `/contact` — contact information and support.
- `/privacy`, `/terms`, `/refund-policy` — policy pages.

## 4. Homepage requirements
- Responsive navigation with brand, menu links, search, account, cart count, and primary order CTA.
- Cinematic but performant food-led hero with clear `Order Now` and `Explore Menu` actions.
- Dynamic category cards.
- Dynamic featured/bestseller items.
- Active promotions.
- Configurable restaurant benefits and service information.
- Ordering steps.
- Authentic reviews only; do not fabricate social proof.
- Footer with configurable business details, links, hours, and social channels.

## 5. Menu and product requirements
Menu data must come from the database/API, not be permanently hardcoded.
- Categories and optional subcategories.
- Search by product name and relevant terms.
- Filters such as category, veg/non-veg where applicable, price, and availability.
- Sorting such as featured, popular, price, and newest where supported by real data.
- Product name, description, image(s), category, food type where relevant, base price, optional sale price, availability, preparation-time estimate if configured, and featured/bestseller flags.
- Product variants such as portion/size.
- Customization groups and options with additional prices.
- Add-ons and special instructions.
- Show the final item price before adding to cart.
- Clearly show unavailable products and prevent ordering them.

The actual menu and dietary labels must be provided or verified by the business. Do not invent ingredients, allergens, dietary claims, or preparation promises.

## 6. Cart requirements
- Add, remove, and update quantities.
- Preserve selected variants and customizations.
- Support item-level notes where enabled.
- Show subtotal, validated discount, delivery fee, tax if configured, and final total.
- Apply and remove coupon codes.
- Show minimum order and service-area constraints.
- Persist cart across refreshes; support guest and signed-in carts.
- Revalidate product availability, prices, coupon rules, and totals on the server at checkout.
- Prevent stale cart data from silently producing an incorrect order.

## 7. Checkout and fulfilment
- Support delivery and/or pickup according to store settings.
- Guest checkout should be available unless the owner explicitly disables it.
- Collect only necessary customer details.
- Delivery address fields: recipient, phone, address lines, area, city, state, PIN code, landmark, and delivery notes as appropriate.
- Validate service zone and PIN code server-side.
- Support scheduled fulfilment only if actual available slots and capacity are implemented.
- Configure minimum order, delivery fee, free-delivery threshold, opening hours, estimated preparation time, and service zones.
- Prevent ordering when closed or outside service hours unless preorders are explicitly supported.
- Show a clear order review before submission.

## 8. Payment
- Integrate a provider such as Razorpay only after credentials and account setup are available.
- Support enabled methods exposed by the provider, potentially UPI, cards, net banking, and wallets.
- Cash on Delivery may be enabled/disabled by the administrator.
- Never store raw card details.
- Create payment orders server-side.
- Verify signatures/server responses.
- Process signed webhooks and make webhook handling idempotent.
- Model pending, authorized/successful, failed, refunded, and cancelled states as appropriate.
- Never trust client-side success messages.
- If credentials are unavailable, use a clearly labelled sandbox/demo mode. Never represent demo payment as a real charge.

## 9. Orders and tracking
Suggested lifecycle:
- `placed` / `pending_confirmation`
- `confirmed`
- `preparing`
- `ready_for_pickup` OR `out_for_delivery`
- `delivered` OR `picked_up`
- `cancelled`
- `rejected` (if supported)

Use a validated state-transition model. Record timestamps and actor for status changes. Customer tracking must show real order data and actual status updates. Do not claim GPS tracking unless a genuine driver-location integration exists.

Order confirmation should show reference, items, customizations, totals, fulfilment type, address/pickup details, payment state, and next steps. Provide a printable receipt where practical.

## 10. Customer accounts
Optional accounts should support secure sign-up/login, logout, password reset, profile, saved addresses, and order history. Guest checkout remains supported unless configured otherwise. Customers must never access another customer's information.

## 11. Admin dashboard
Suggested route: `/admin`. Protect all admin pages and APIs server-side.

### Overview
- Real order counts and revenue summaries.
- Orders awaiting action.
- Recent orders.
- Best sellers based on actual order line data.
- Date range filters.
- Do not use fabricated analytics.

### Menu management
- Create/edit/archive products and categories.
- Upload and replace images.
- Manage descriptions, prices, discounts, food labels, variants, customizations, add-ons, and availability.
- Feature/unfeature items.
- Validate all writes on the server.

### Order management
- Live/prompt incoming order refresh.
- Search and filter by date, status, order reference, and customer where authorized.
- View item details, options, notes, totals, fulfilment, and payment status.
- Update valid statuses, record actor/timestamps, and provide cancellation/rejection reasons.
- Print order details/receipt.

### Promotions
- Percentage/fixed discounts.
- Minimum spend and maximum discount.
- Validity dates.
- Usage limits and per-customer limits where required.
- Active/inactive state.
- Server-side validation and abuse prevention.

### Store settings
- Brand details, logo, phone, email, address, hours, open/closed state.
- Enabled fulfilment methods.
- Delivery zones, fees, free-delivery threshold, minimum order.
- Configured payment methods.
- Preparation estimates and operational notices.

### Reports
- Daily/weekly/monthly summaries.
- Revenue and order count.
- Product performance.
- Payment method breakdown.
- CSV export where practical.
- Reports must respect payment/refund/cancellation semantics and use actual records.

## 12. Support and communications
- WhatsApp link/button only when a valid business number is configured.
- Optional email/SMS/WhatsApp notifications through configured providers.
- Do not claim a message was sent unless provider response confirms it.
- Do not expose order details to unverified contacts.
- A chatbot, if added, may only answer from approved menu, store settings, and verified customer order context.

## 13. Design requirements
- Distinctive premium food-brand identity.
- Warm cream, deep charcoal/brown, burnt orange, and restrained golden accents are suggested defaults, not immutable brand rules.
- Strong typography, editorial layouts, high-quality food imagery, clear hierarchy, and generous spacing.
- Food imagery must be real supplied/licensed assets or clearly replaceable placeholders.
- Avoid generic template appearance, excessive gradients, fake 3D, unnecessary motion, and clutter.
- Any 3D scene must use genuine geometry, camera perspective, materials, lighting, and shadows.
- Respect `prefers-reduced-motion`.
- Use simplified effects on lower-powered devices.

## 14. Responsive and accessibility requirements
Test at:
- 1920×1080
- 1440×900
- 1024×768
- 768×1024
- 390×844
- 360×800

Requirements:
- No horizontal overflow.
- No clipped text or overlapping controls.
- Accessible mobile navigation.
- Touch-friendly controls.
- Semantic HTML and form labels.
- Keyboard navigation and visible focus.
- Contrast and alt text.
- Loading, empty, error, and success states.

## 15. SEO and performance
- Page-specific title and description.
- Open Graph metadata.
- Sitemap and robots file.
- Canonical URLs.
- Appropriate Restaurant and Product structured data only when accurate.
- Optimized responsive images, lazy loading, and explicit dimensions.
- Code splitting and efficient queries.
- Avoid unnecessary client-side JavaScript.
- Monitor Core Web Vitals where practical.

## 16. Business information not yet supplied
Use configurable placeholders until the owner supplies:
- Official logo and brand assets.
- Actual menu, prices, ingredients, photos, and options.
- Restaurant address and contact details.
- Opening hours.
- Delivery zones, fees, minimum order, and delivery estimates.
- Payment gateway credentials.
- WhatsApp/email/SMS credentials.
- Approved policy text.

Do not invent these facts.
