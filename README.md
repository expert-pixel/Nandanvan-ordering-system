# Nandanvan - QR Ordering & Management System

Customers scan a table QR code, browse the menu, and order. Kitchen and counter see orders live. The owner manages
menu, prices, availability, tables and staff from an admin page. No developer needed for daily work.

**Stack:** React + TypeScript + Vite, Tailwind CSS, Supabase (database, login, storage, realtime), Cloudflare Pages (hosting).

> **Read this first - two honest notes**
> 1. **The menu is a SAMPLE.** I could not read Nandanvan's real menu from the Google Maps link. The dishes and prices
>    in `supabase/migrations/0005_seed_nandanvan.sql` are placeholders. After login, open **Admin -> Menu** and edit/replace
>    them (name, price with the pencil, ON/OFF switch, photos). GST is set to 5% as a placeholder - change it in **Settings**.
> 2. **The logo is a placeholder.** Upload the real logo in **Admin -> Settings**. Colours (forest green + brass) can be changed there too.

---

## What you need (all free)
- A **GitHub** account - https://github.com
- A **Supabase** account - https://supabase.com
- A **Cloudflare** account - https://dash.cloudflare.com
- **GitHub Desktop** (easiest way to upload code) - https://desktop.github.com
- *(Optional, only to run on your own computer)* Node.js 20 - https://nodejs.org

---

## Step 1 - Create the Supabase project
1. Supabase -> **New project**. Name: `nandanvan`. Choose a strong **database password** and save it in a password manager (you will rarely need it). Region: **Mumbai (ap-south-1)** if available. Wait ~2 minutes.

## Step 2 - Create the database (copy & paste, in this order)
1. In Supabase left menu open **SQL Editor** -> **New query**.
2. Open each file from the folder `supabase/migrations/` in a text editor, copy **everything**, paste into the SQL Editor, press **Run**. Do them **one at a time, in this order**:
   1. `0001_schema.sql`  2. `0002_functions.sql`  3. `0003_rls.sql`  4. `0004_storage.sql`  5. `0005_seed_nandanvan.sql`
3. Each should end with **Success**. (Run each file only once. If you must start over, create a fresh Supabase project.)
4. **Run the security tests:** paste `supabase/tests/rls_tests.sql` into a new query and Run. The result must be **ALL SECURITY TESTS PASSED**. It rolls back, so it leaves no data. If you see `FAILED: ...`, stop and send me that message.
5. Check **Database -> Publications -> supabase_realtime**: tables `orders`, `order_items`, `menu_items`, `categories` should be enabled (the SQL did this).
6. Check **Storage**: a bucket named `restaurant-assets` should exist (public).

## Step 3 - Login settings in Supabase
1. **Authentication -> Sign In / Providers** (or *Providers -> Email*): keep **Email** enabled. Turn **OFF** "Allow new users to sign up" so strangers cannot create accounts. Leave "Confirm email" as it is - you will tick *Auto Confirm User* when creating staff logins.
2. **Authentication -> URL Configuration** - fill in after Step 7 (you do not know your website address yet).

## Step 4 - Create the first admin account
1. **Authentication -> Users -> Add user -> Create new user**. Enter your email and a strong password. Tick **Auto Confirm User**. Create.
2. **SQL Editor -> New query**, paste this (replace the email with yours) and Run:
   ```sql
   select public.bootstrap_restaurant_admin('nandanvan', 'Nandanvan', 'YOUR-EMAIL@example.com');
   ```
   It must answer `OK: ... is now admin of nandanvan`.
   (This function cannot be called from the website - only from this SQL Editor.)

## Step 5 - Copy your two public settings from Supabase
**Project Settings -> API** (or **API Keys**):
- **Project URL** (like `https://abcd1234.supabase.co`)
- **Publishable key** (starts with `sb_publishable_...`) - or the older **anon public** key.

**Never** use or share the `service_role` / `secret` key. This project does not need it.

## Step 6 - Put the code on GitHub
1. Unzip this project to a folder.
2. Open **GitHub Desktop** -> sign in -> **File -> Add local repository** -> choose the folder -> if asked, **create a repository** -> **Publish repository**. Choose **Private**.
3. Check on github.com that you can see `package.json` and `src/`, and that there is **no** `.env` file (the `.gitignore` blocks it).

## Step 7 - Deploy on Cloudflare Pages
1. Cloudflare dashboard -> **Workers & Pages -> Create** -> choose the **Pages** option ("Looking to deploy Pages? Get started" / **Import an existing Git repository**) -> connect GitHub -> pick your repository.
2. Use **exactly** these build settings:

   | Setting | Value |
   |---|---|
   | Production branch | `main` |
   | Framework preset | `None` (or `Vite` - same result) |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Root directory | *(leave empty)* |

3. **Environment variables** (add for Production):

   | Name | Value |
   |---|---|
   | `NODE_VERSION` | `20` |
   | `VITE_SUPABASE_URL` | your Project URL |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | your publishable (or anon) key |
   | `VITE_PUBLIC_BASE_URL` | leave empty for now, set in Step 8 |

4. **Save and Deploy.** After ~1-2 minutes you get an address like `https://nandanvan.pages.dev`. Write it down.

## Step 8 - Make the QR address permanent, then redeploy
1. Cloudflare Pages -> your project -> **Settings -> Variables and Secrets**: set `VITE_PUBLIC_BASE_URL` = your address **without a trailing slash**, e.g. `https://nandanvan.pages.dev`.
   (If you later buy a domain, e.g. `order.nandanvan.in`, add it under **Custom domains** and set it here **before printing QR codes**. Printed QR codes always keep working as long as that address works.)
2. **Deployments -> latest -> Retry deployment** (or push any change to GitHub).
3. Supabase **Authentication -> URL Configuration**:
   - **Site URL:** `https://nandanvan.pages.dev`
   - **Redirect URLs:** add `https://nandanvan.pages.dev/**` and `http://localhost:5173/**`
   (If you use a custom domain, add it as well.)

## Step 9 - First login and setup
1. Open `https://YOUR-ADDRESS/login`, sign in with the admin email/password -> you land on **/admin**.
2. **Settings:** upload logo, check colours, GST %, opening hours, welcome message -> **Save settings**.
3. **Menu:** replace the sample dishes with the real menu. **Categories:** reorder / add.
4. **Tables & QR:** tables 1-10 exist. Add more, then **Print all QR codes** (or **Download** one). Stick them on tables.

## Step 10 - Check everything works after deployment
Open each address (replace the domain):
- `/r/nandanvan?table=1` -> menu with "Table 1" (customer)
- `/r/nandanvan?table=999` -> "Table not found" (correct)
- `/r/unknown?table=1` -> "Restaurant not found" (correct)
- `/login`, `/kitchen`, `/counter`, `/admin` -> work after refreshing the page (a rule in `public/_redirects` makes this work). Without login they go to the login page.
Then place a test order on your phone and watch it appear on `/kitchen` and `/counter`.

---

## Daily use (for the owner)
- **Dish finished:** Admin -> Menu -> flip its switch OFF (customers instantly see *Sold out*). Flip ON when back. Saves automatically.
- **Change a price:** tap the pencil next to the price, type, **Save**. Old orders keep the old price.
- **Hide a whole section:** Admin -> Categories -> switch it OFF. Switching ON restores dishes as they were.
- **Stop taking orders:** Settings -> turn off *Accepting orders*.

## Add kitchen / counter staff
1. Supabase -> Authentication -> Users -> Add user (email + password, tick Auto Confirm).
2. Admin -> **Staff** -> enter the same email, pick **Kitchen** or **Counter** -> **Link account**.
3. Staff open `/login` and are taken to their screen. Kitchen can only move orders to Accepted/Preparing/Ready; counter can only Served/Completed/Cancelled.

## Add another restaurant
1. Create the new owner in Authentication -> Users (Auto Confirm).
2. SQL Editor:
   ```sql
   select public.bootstrap_restaurant_admin('second-cafe', 'Second Cafe', 'owner@example.com');
   ```
3. The owner logs in at `/login`, and sets up menu/tables/QR. Their customers use `/r/second-cafe?table=1`. Data of each restaurant is isolated by the database (tested in `rls_tests.sql`). One login belongs to one restaurant.

## Backups
Supabase's free plan does **not** include downloadable automatic backups, so make your own regularly (e.g. weekly):
- Quick: Supabase -> **Table Editor** -> open `menu_items`, `categories`, `orders`, `order_items` -> **Export to CSV**.
- Full: in Supabase click **Connect**, copy the **Session pooler** connection string, then on a computer with PostgreSQL tools:
  `pg_dump "CONNECTION_STRING" > nandanvan-backup.sql`  (this string contains your password - never put it in GitHub).
- Note: free Supabase projects **pause after about 7 days without activity**. A busy restaurant will not hit this, but unpause it from the Supabase dashboard if it ever happens.

## Run on your own computer (optional)
```
copy .env.example to .env  and fill it in
npm install
npm run dev          # http://localhost:5173
npm run build        # production build into /dist
npm run typecheck    # TypeScript check
```

## How it works (short)
- **Customers (not logged in)** can only read the public menu and call `place_order`. That database function re-checks the restaurant, table and availability and takes prices **from the database**, never from the browser. It also blocks duplicate clicks (a unique request id) and spam (max 5 orders / 2 minutes / table). Customers cannot read any order table.
- **Staff** log in with Supabase Auth. Row Level Security limits every table to the staff member's own restaurant and role. Order status changes go through `set_order_status`, which enforces kitchen vs counter rules and writes `order_status_history`.
- **Prices are frozen** per order line (`order_items.unit_price`), so later price changes never alter history.
- **Realtime:** kitchen, counter and customer menus subscribe to Supabase Realtime, re-sync after reconnecting, and also refresh every 20-60 s as a safety net.
- **QR codes** are `https://<your-address>/r/<restaurant-slug>?table=<table>` and contain nothing about menu or prices.
- **Security of keys:** only the publishable key is in the browser. `.env` files are git-ignored.

## Known limits
- Staff accounts must first be created in the Supabase dashboard (creating logins from a website needs the secret key, which we deliberately keep out of the browser).
- No online payment: payment is handled at the counter (counter marks the order *Completed*).
- A customer who knows their own order link can see only that order's status.
