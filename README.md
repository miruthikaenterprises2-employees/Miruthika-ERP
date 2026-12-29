# Miruthika Enterprises — Advertisement Management & ERP

A modern, responsive Advertisement Management System + lightweight ERP for **Miruthika Enterprises**.
Built with **React 18 + Vite + Tailwind CSS + Lucide Icons** on the frontend and **Node.js + Express + Supabase PostgreSQL (`pg`)** on the backend.

- **Cloud database (Supabase PostgreSQL):** all records are stored in your Supabase project (`public` schema), **including service images and the company logo** (`BYTEA` columns).
- **Single-port app:** Express serves both the built frontend and `/api` on **http://localhost:5000**.
- **No CDNs or external fonts:** all CSS, JS and icons are bundled locally.

---

## Quick Start (Already Installed & Configured)

Prerequisite: **an internet connection** (required to reach your Supabase database in the cloud).

Double-click **`start-erp.bat`** (or run from this folder):

```bash
npm start
```

Then open **http://localhost:5000** in your browser (`start-erp.bat` opens it automatically after 2 seconds).

Keep the black server window open while using the ERP. Close it (or press `Ctrl + C`) to stop the app.

---

## Supabase Configuration (`server/.env`)

All database credentials live in **`server/.env`** (never put this file inside `client/` or share it publicly):

- Method A: `DATABASE_URL` — Supabase Dashboard → **Connect** → **Connection string** → **Session pooler** (port `5432`, IPv4-compatible) with `[YOUR-PASSWORD]` replaced by your database password.
- Method B: `PGHOST`, `PGPORT=5432`, `PGDATABASE=postgres`, `PGUSER` (`postgres.<project-ref>`), `PGPASSWORD` — leave `DATABASE_URL=` empty to use these. Recommended if your password contains `@`, `#`, `%`, `+` or `:`.
- `PGSCHEMA=public` — schema used by the live app (keep `public`).
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are optional and only needed if images are later moved to Supabase Storage (currently images are stored in PostgreSQL `BYTEA` columns, so no Storage bucket is required).

### How to Check Data Directly in Supabase

1. Open your project in **https://supabase.com/dashboard**.
2. Click **Table Editor** in the left sidebar (or the table icon).
3. Choose a table from the dropdown (e.g. `services`, `categories`, `enquiries`, `customers`, `quotations`, `jobs`, `advertisements`) — you will see every row saved by the ERP.
4. Or open **SQL Editor** → **New query** and run:
   ```sql
   SELECT * FROM categories;
   SELECT COUNT(*) FROM services;
   SELECT customer_name, phone, status FROM enquiries ORDER BY id DESC;
   ```

---

## First-Time Setup on a New Computer

Prerequisite: **Node.js 24 LTS or newer** (`node -v` to check; `node:sqlite` is used by the one-time migration script).

1. Copy `server/.env.example` to `server/.env` and fill in your Supabase pooler credentials.
2. Double-click **`setup.bat`**, which installs npm packages, ensures the `esbuild` binary is present, and builds `client/dist`.
3. Double-click **`start-erp.bat`**.

If you have an existing local SQLite file (`server/data/miruthika-erp.db`) to import once into an empty Supabase database:

```bash
node server/scripts/migrate-sqlite-to-pg.js
```

(It refuses to overwrite non-empty tables unless you pass `--force`, and it never modifies the original `.db` file.)

---

## Main Modules

| Module | What you can do |
| --- | --- |
| **Dashboard** | Total Services, Total Categories, Total Customer Enquiries, New Enquiries, enquiry pipeline, recent enquiries, follow-ups due (overdue / today), services by category, revenue & pending balance summary, **Quick Add Service** popup, one-click New Enquiry |
| **Service Categories** | 10 exact seeded categories. Add, edit, delete (protected if services exist), search, view services in a category |
| **Services** | Name, Category, Description, Pricing Type (**Fixed Price**, **Starting From**, **Custom Quote**), Price, MOQ, Image upload (stored in Supabase PostgreSQL), Features, Notes, Active/Inactive toggle. Grid/List views, search, filters, details popup, pagination |
| **Advertisements** | Multi-service selection, title, offer details, discount info, validity date, terms & conditions. Auto-generated **advertisement summary**, view details, print-ready layout, edit & delete |
| **Customer Enquiries** | Customer Name, Business Name, Phone, WhatsApp (click-to-chat), Interested Service, Location, Budget, Requirements, Enquiry Date, Status (**New, Contacted, Follow-up, Converted, Closed**), follow-up notes history, reminders, search/filters, **CSV export** (UTF-8 BOM for Excel) |
| **Customers** (ERP) | Auto-built customer directory, duplicate-phone protection, full enquiry/quote/job history per customer |
| **Quotations** (ERP) | Multi-item quotes, discount & GST %, numbering (`ME-2026-0001`), statuses, **PDF via Print / Save as PDF**, **Convert to Job** (idempotent; marks quote Accepted and linked enquiry Converted) |
| **Jobs & Payments** (ERP) | Job tracking, total & paid amounts, automatic **balance** and **Unpaid / Partially Paid / Paid** status, overpayment protection |
| **Settings & Backup** | Company name, contact number (**99407 51620**), address, GST number, logo upload/remove (stored in Supabase), invoice prefix, default terms. **Backup & Restore**: **Export / Download Data** (`.json` including images/logo), save local `.json` snapshots (`server/data/backups/`), restore from uploaded `.json` or local snapshot (automatic `pre-restore-*.json` safety backup made first). **Danger Zone → Export & Delete All Data**: optionally downloads an export file first, always saves a `pre-clear-all-*.json` safety backup on the server, then clears all business data in one Postgres transaction (options to keep/reset company profile & categories, typed `DELETE ALL` confirmation, ID counters reset, `seed_completed = '1'` so sample data never returns) |

---

## Automated Tests

Runs a full end-to-end API suite against an **isolated temporary PostgreSQL schema** on Supabase (`miruthika_smoke_*`) and a free port — **it never touches your live `public` data or port 5000**, and drops its schema when finished:

```bash
npm run test:api
```

---

## Ports & Network

- Default port: **5000**, host `0.0.0.0` so other devices on your shop Wi-Fi/LAN can open `http://<your-pc-ip>:5000` (and since data lives in Supabase, multiple computers can even share the same database!).
- Dev mode (`npm run dev`): frontend on `http://localhost:5173` (proxies `/api` to `127.0.0.1:5000`), backend on `http://localhost:5000`.

# Miruthika-ERP
