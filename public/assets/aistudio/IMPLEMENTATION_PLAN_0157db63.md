# Implementation Plan

The agent must inspect the repository first and adjust this plan to the real codebase. Do not blindly follow a greenfield sequence if equivalent features already exist.

## Phase 0 — Audit and plan
- Inspect repository, scripts, dependencies, framework, routes, backend, database, auth, deployment.
- Identify incomplete or broken areas.
- Record architecture and risks.
- Present a concise plan before large changes.
- Confirm current app still builds before modifications if feasible.

**Exit criteria:** documented project audit, known commands, implementation plan, no unexplained destructive changes.

## Phase 1 — Foundation and design system
- Establish reusable layout, typography, colors, spacing, buttons, cards, form controls, modal, toast, loading, empty, and error patterns.
- Build responsive navigation and footer.
- Configure environment validation and error handling.
- Set up or verify database connectivity and migrations.
- Add only necessary dependencies.

**Exit criteria:** app runs locally; shared UI is responsive; database connection and migrations work.

## Phase 2 — Catalog and menu
- Implement categories and product data model.
- Implement admin product/category CRUD foundation.
- Implement public menu, search, filters, sorting, product details.
- Implement variants, customization groups, and add-ons.
- Add image upload/storage if configured.
- Add development seed data clearly labelled as sample data.

**Exit criteria:** admin can manage catalog; customer menu reflects database changes; product customization pricing is correct.

## Phase 3 — Cart and checkout
- Implement cart state and persistence.
- Implement server-side pricing and coupon validation.
- Implement delivery/pickup selection and serviceability.
- Implement checkout validation and order creation.
- Add guest checkout and account linkage as supported.

**Exit criteria:** customer can complete a valid test order; totals are calculated server-side; retries do not create duplicates.

## Phase 4 — Payments and order lifecycle
- Integrate payment sandbox first.
- Verify payment server-side and implement webhook processing.
- Implement order state machine and event history.
- Implement confirmation and tracking UI.
- Implement pickup/delivery statuses.
- Clearly label demo mode if provider credentials are unavailable.

**Exit criteria:** success, failure, cancellation, retry, and webhook retry scenarios behave correctly in sandbox.

## Phase 5 — Admin operations
- Secure admin/staff authentication and role checks.
- Dashboard with real metrics.
- Incoming order queue and order detail.
- Valid status transitions and order printing.
- Coupon management.
- Store hours, open/closed, fulfilment, delivery zones, fees, minimum order settings.
- Reports and export where practical.

**Exit criteria:** unauthorized users cannot access admin data/actions; authorized staff can manage a real test order from placement to completion.

## Phase 6 — Customer accounts and communications
- Customer profile and saved addresses.
- Order history and reorder.
- Optional email/WhatsApp notifications using configured providers.
- WhatsApp support link when business number is configured.
- Ensure notification failures do not corrupt order state.

**Exit criteria:** customer account access is isolated; communications are sent only when configured and provider confirms.

## Phase 7 — Visual polish and optimization
- Refine food-led hero and page transitions.
- Add scroll animation only where it improves storytelling.
- Use genuine 3D only if justified and performant.
- Optimize images, fonts, layout shifts, and JavaScript.
- Add reduced-motion behavior and mobile fallbacks.
- Add SEO and structured data only for verified facts.

**Exit criteria:** visual design is coherent, mobile experience is strong, no major performance regressions.

## Phase 8 — Quality assurance and deployment
- Run lint, type checks, unit/integration tests, and production build.
- Execute acceptance tests in `ACCEPTANCE_TESTS.md`.
- Test security boundaries and RLS.
- Test payment sandbox/webhooks.
- Verify environment variables and deployment configuration.
- Document admin bootstrap, migrations, deployment, rollback, and limitations.

**Exit criteria:** all critical tests pass; external integrations needing credentials are explicitly identified; no unresolved critical security issue.

## Agent progress reporting
At the end of each phase, report:
- Files changed.
- Features completed.
- Tests and commands run.
- Results and known issues.
- Remaining tasks.
- Any business decision or credential required.

Do not mark the overall project complete until the acceptance checklist is satisfied.
