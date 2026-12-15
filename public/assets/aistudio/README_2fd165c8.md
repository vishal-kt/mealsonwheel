# Meals of Wheels

Restaurant website and online food-ordering platform.

## Project status
This repository is intended to become a complete restaurant commerce application. Business-specific details such as the final menu, address, phone number, operating hours, delivery area, logo, and payment credentials must be supplied by the business owner. Until then, use clearly marked placeholders and configurable settings.

## Start here
1. Give the coding agent the repository and ask it to read `AGENTS.md`.
2. The agent must inspect the current codebase before making changes.
3. Have it read all documents in `docs/`.
4. Approve the implementation plan before large architectural changes.
5. Configure environment variables using `.env.example` (create/update it as implementation requires).
6. Run migrations and seed only clearly labelled development data.
7. Test the full customer order journey and admin workflows before deployment.

## Core capabilities
- Responsive restaurant homepage and menu.
- Search, category navigation, filtering, product details and customizations.
- Persistent cart and coupon validation.
- Delivery and pickup checkout.
- Secure payment integration or explicitly labelled demo mode.
- Order confirmation and customer order tracking.
- Optional customer accounts and guest checkout.
- Protected admin dashboard.
- Menu, category, order, coupon, store settings, and reporting management.

## Local development
The exact commands depend on the existing repository and package manager. The coding agent must inspect `package.json` and project configuration, then document the verified commands here. Do not assume commands or framework versions.

## Business configuration still required
- Official logo and brand assets.
- Final menu, item descriptions, prices, photos, variants, and add-ons.
- Restaurant address and contact details.
- Opening hours and holiday schedule.
- Delivery/pickup availability, service zones, fees, and minimum order.
- Payment provider account and credentials.
- WhatsApp / email / SMS provider details, if those channels are required.
- Privacy, cancellation, refund, and terms text approved by the business.

## Security
Never commit `.env` files, private keys, service-role keys, payment secrets, or customer data. Use least-privilege access and server-side authorization.
