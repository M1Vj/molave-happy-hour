# Molave Happy Hour Awards

Minimalist, monochrome, photo-first dormitory awards voting web app and live admin analytics dashboard — built with **Next.js (App Router)**, **Tailwind CSS**, **Recharts**, and **Supabase**.

## Why This Exists
Standard form builders break down when voters need to recognize ~60 dormmates by **face** across 20+ sequential award categories. This app loads compressed face portraits once, gives voters instant **Room 1–10 filters** and **name/nickname search**, auto-routes **Freshman vs. Bigbrod** categories, and aggregates live **Top 3 leaderboards + pie charts** dynamically from Supabase.

## Features
- **100% Database-Driven (Zero Hardcoded Categories):** Add, edit, reorder, enable/disable, or delete award categories directly in `/admin`.
- **Face-First Mobile Voting:** Compact responsive portrait grid, room filter chips, live search, draft persistence, and final ballot review before submission.
- **Automatic Eligibility Routing:** Voters pick their Room No. and Freshman / Bigbrod status once; eligible categories adjust automatically.
- **Google Forms-Style Admin Analytics (`/admin`):**
  - Protected by server-side HMAC session cookie (`ADMIN_PASSCODE`).
  - Executive participation summary (total submissions, room coverage, role split, completion rate).
  - Dynamic **Top 3 leaderboard** (tie-aware) + **interactive monochrome pie/donut chart** and full nominee breakdown for every category.
  - One-click **CSV Export** and **Print-Ready Winners Sheet** for certificates.
- **Full Admin CRUD:** Manage categories, add/bulk-import occupants (CSV paste), drag-and-drop photo uploads to Supabase Storage (with filename-to-name matching), toggle voting open/closed, and reset test votes.

## Local Setup
```bash
pnpm install
cp .env.example .env.local
# Fill NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
# SUPABASE_SERVICE_ROLE_KEY, ADMIN_PASSCODE, and ADMIN_SESSION_SECRET
pnpm dev
```

Apply the database schema (`supabase/migrations/20261214000001_init_schema.sql`) via Supabase CLI (`supabase db push`) or the Supabase SQL Editor, then optionally run `node scripts/seed-demo.mjs` to seed sample data.
