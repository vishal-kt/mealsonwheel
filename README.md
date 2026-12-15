# Meals of Wheels

Full-stack restaurant website, customizable online food-ordering platform, and protected kitchen admin console.

## Architecture
- **Frontend:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 (SPA routing).
- **Backend:** Express (`server.ts`) serving `/api/*`, signed webhooks (`/api/webhooks/razorpay`), local dish uploads (`/uploads/*`), and Vite middleware (dev) / `dist/` (production).
- **Database:** Relational SQLite (`node:sqlite` built into Node 22+, WAL mode, foreign keys enforced) with version-controlled migration at `migrations/001_initial.sql`. All monetary values are stored in integer paise (INR).
- **Security & Auth:** `scrypt` password hashing with random salt, server-signed HMAC-SHA256 Bearer session tokens (held in client memory, never `localStorage`), server-enforced RBAC (`customer`, `staff`, `admin`), rate limiting on sensitive endpoints, idempotent checkout keys, and server-side pricing/coupon/zone validation.

## Verified Commands
```bash
# Install dependencies
npm install

# Run development server (Express + Vite on http://localhost:3000)
npm run dev

# Run unit tests (pricing, customization bounds, coupons, order state machine)
npm test

# Run TypeScript type check
npm run lint

# Build production frontend bundle
npm run build

# Start production server
NODE_ENV=production npm start
```

## Creating the First Administrator Securely
1. Optionally set `ADMIN_BOOTSTRAP_PASSCODE` in your environment before first boot.
2. Navigate to `/admin`. When no admin account exists yet, a one-time **Initialize First Admin Account** form is displayed.
3. Submit your administrator name, email, and strong password (8+ characters), plus the bootstrap passcode if configured.
4. Once created, `/api/auth/admin/bootstrap` permanently locks itself (`403 Forbidden`) and `/admin` switches to standard sign-in. Additional staff/admin accounts can be created inside **Admin → Store Settings**.

## Environment Variables
Copy `.env.example` to `.env` and configure values as needed. Never commit `.env` or secrets.
- `PORT` (default `3000`)
- `APP_URL`
- `SQLITE_DB_PATH` (default `./data/meals-of-wheels.sqlite`)
- `SESSION_SECRET` (recommended 32+ byte random hex in production)
- `ADMIN_BOOTSTRAP_PASSCODE` (optional first-run admin setup passcode)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (optional — when unset, online checkout runs in clearly labelled **Demo Payment Mode**)

## Payment Webhook Setup (Razorpay)
When configuring live/sandbox Razorpay credentials:
- Configure webhook URL: `<APP_URL>/api/webhooks/razorpay`
- Enable events: `payment.captured`, `payment.failed`
- Set `RAZORPAY_WEBHOOK_SECRET` to match the Razorpay dashboard secret.

## Backup, Restore & Rollback
- **Backup:** Copy the SQLite file (`data/meals-of-wheels.sqlite` along with `-wal`/`-shm` or run SQLite online backup) plus `public/uploads/` to encrypted off-host storage regularly.
- **Restore:** Stop the Node process, restore the SQLite snapshot to `SQLITE_DB_PATH`, and restart.
- **Rollback:** Versioned SQL migrations live in `migrations/`; test new migrations against a staging copy before deploying.

## Business Configuration Still Required
Update inside **Admin → Store Settings** and **Admin → Menu & Catalog** before launching to real customers:
- Official brand logo/assets and real dish photography/descriptions/prices (sample dev items are clearly flagged).
- Restaurant address, opening hours, phone, email, and WhatsApp support number.
- Delivery service zones, PIN codes, fees, free-delivery thresholds, minimum orders, and applicable tax rate.
- Razorpay credentials for real online payments (and SMTP/WhatsApp credentials if automated notifications are required).
- Approved Privacy Policy, Terms of Service, and Cancellation/Refund Policy text.
