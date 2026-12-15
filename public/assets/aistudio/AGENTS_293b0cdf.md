# Meals of Wheels — Agent Instructions

## Mission
Build Meals of Wheels as a production-minded restaurant website and online food-ordering platform. This is not a static landing page. Customers must be able to discover menu items, customize meals, add them to a persistent cart, check out, pay through a verified payment flow (or clearly marked demo mode), and view real order status. Restaurant staff must be able to manage products, availability, orders, promotions, and store settings through a protected admin area.

## Mandatory first steps
1. Inspect the entire repository before editing.
2. Identify the framework, package manager, scripts, existing backend, database, authentication, deployment target, and current working features.
3. Read existing README, environment examples, migrations, and relevant source files.
4. Summarize the current architecture and propose a short implementation plan.
5. Preserve working functionality. Do not replace the stack or rewrite the app without a concrete technical reason.
6. If the repository is empty, use the architecture guidance in `docs/ARCHITECTURE.md`.

## Source-of-truth documents
Read these before implementation:
- `docs/PRODUCT_REQUIREMENTS.md`
- `docs/ARCHITECTURE.md`
- `docs/IMPLEMENTATION_PLAN.md`
- `docs/ACCEPTANCE_TESTS.md`

If instructions conflict, prioritize security and data integrity, then existing project conventions, then these documents. Ask a concise question only when a business decision genuinely blocks implementation. Otherwise use clearly documented configuration defaults and placeholders.

## Non-negotiable engineering rules
- Build real, connected workflows—not decorative mockups.
- Do not leave buttons, links, forms, filters, or controls inert.
- Do not use hardcoded sample data as the permanent source for menu, orders, prices, offers, or dashboard statistics.
- Seed data may be used for local development only and must be clearly identified.
- Never invent business details, reviews, awards, ratings, opening hours, menu products, or delivery promises.
- Keep credentials and secrets out of source code and client bundles.
- Validate all important input and business rules on the server.
- Treat browser-provided prices, discounts, totals, payment status, and user roles as untrusted.
- Use server-side authorization for every privileged operation.
- Ensure customers can access only their own profile, addresses, and orders.
- Use database constraints, transactions, and idempotency protections where appropriate.
- Store historical order item names, prices, variants, and customization selections as order snapshots.
- Do not mark an order paid based only on a frontend callback. Verify payment server-side and process provider webhooks.
- Do not claim real payment, SMS, WhatsApp, email, maps, or delivery integrations work until credentials and end-to-end tests confirm them.
- Provide a clearly labelled demo/test mode when real credentials are unavailable.
- Include loading, empty, success, and error states.
- Support keyboard access, semantic HTML, visible focus, appropriate contrast, and reduced motion.
- Optimize for mobile and lower-powered devices.
- Avoid unnecessary dependencies and gratuitous 3D effects.
- Do not copy the Ember & Bun brand, copy, or supplied video assets. That file is a visual/technical reference only.

## Design quality
Aim for a distinctive premium food brand: appetizing photography, warm cream and deep charcoal tones, restrained burnt-orange/golden accents, confident typography, strong spacing, and polished responsive layouts. Avoid a generic template feel. Use actual 3D geometry only when it adds meaningful value; do not disguise flat 2D artwork as 3D.

## Working method
- Implement in small, reviewable phases.
- Run lint, type checks, tests, and production build after meaningful changes.
- Fix errors rather than hiding or suppressing them.
- Keep documentation and `.env.example` updated.
- Do not stop after the homepage. Complete the customer ordering and admin workflows.
- Do not claim a task is complete unless it is implemented and tested.

## Required final report
At completion, report:
1. What was implemented.
2. Routes/pages and key workflows.
3. Database schema/migrations and RLS/authorization model.
4. Required environment variables and integrations still needing credentials.
5. Commands to install, run, test, and build.
6. How to create the first admin securely.
7. Deployment steps and known limitations.
8. Test results, including any failures or skipped external integration tests.
