# Plexus Fitness OS

A responsive gym-owner dashboard and public member registration experience for the BrainPlexus gym automation project.

## Run locally

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without Supabase variables, the app opens a clearly labeled local demo workspace. Demo edits are saved to this browser's local storage and do not sync across devices.

## Current experience

- Owner dashboard, member and plan management, payment review, invoices, renewals, attendance, reports, automation settings, and gym settings.
- Public member registration and payment submission pages at `/join/{gym-slug}` and `/join/{gym-slug}/pay/{invoice-id}`.
- UPI payment submissions remain pending until an owner manually reviews them. A QR image or UTR does not confirm a payment.
- Owner sign-in, email verification, gym bootstrap, password recovery, and sign-out UI are available when Supabase Auth is configured.
- The Supabase migration establishes tenant-scoped tables, RLS policies, and transactional payment approval/cash collection RPCs. See [requirements and deployment notes](docs/requirements.md).

## Connect Supabase

1. Create a Supabase project and copy `.env.example` to `.env.local`.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Apply `supabase/migrations/0001_gym_automation.sql`.
4. Enable email/password sign-in and configure Supabase email templates to send a six-digit signup OTP. Add the local and deployed `/auth/reset` callback URLs to the Auth redirect allow list.
5. Restart the app and create an owner at `/register`.

The browser UI currently uses local demo state for dashboard CRUD. Supabase Auth and the schema foundation are present, but dashboard and public portal reads/writes are not yet wired to the database, and QR/proof uploads are not yet stored in Supabase Storage. Do not use the demo data path as a production data source.

## Integrations

- `.env.example` lists the server-side Meta WhatsApp and n8n settings. Keep all secrets server-only.
- WhatsApp live sending stays disabled unless `WHATSAPP_SEND_LIVE=true` is explicitly set.
- The n8n endpoints validate a job token; workflow contracts are documented in [docs/n8n-workflows.md](docs/n8n-workflows.md). They do not approve payments.
- No Razorpay or automatic UPI verification is part of this MVP.

## Project commands

```powershell
npm run lint
npm run typecheck
npm run build
```
