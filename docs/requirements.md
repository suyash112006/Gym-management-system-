# Gym Automation SaaS - implementation requirements

## Product boundary

This is a multi-tenant-ready gym management product with a responsive owner dashboard and a public registration flow. It begins as a single-gym deployment, but every domain write is scoped by `gym_id` and protected by Supabase Row Level Security (RLS).

The supplied product brief controls the payment design: owners upload a static UPI QR image; members submit a UTR and optional proof; an authorized owner or manager manually verifies the bank/UPI record. A static QR does **not** automatically prove payment. Razorpay links/webhooks are intentionally not part of the current workflow.

## Operating rules

- Store money as integer paise and display it as INR only at the edge.
- The registration QR (`/join/{gym-slug}`) and the owner's payment QR are separate assets with distinct purposes.
- A membership remains pending until an approved payment (or an explicitly audited waiver added later) activates it.
- Membership end dates are exclusive: a plan ending on a date is no longer valid at the start of that date.
- Confirmed financial records are append-only. Refunds and reversals are debit rows, never edits or deletes of prior credits.
- A screenshot or UTR is evidence to review, not a confirmed ledger transaction.
- Plan price, invoice amount, role and gym scope are always derived and checked server-side.
- All financial approvals are idempotent, transactional, concurrency-safe and auditable.
- CSV exports must prefix potentially dangerous cells (`=`, `+`, `-`, `@`) before emitting them.
- Never store UPI PINs, OTPs, banking passwords, card information or service-role credentials in the browser.

## Delivery status and remaining work

The current app includes the responsive owner UI, local demo workflows, public registration/payment screens, Supabase Auth screens, a schema foundation, and protected n8n endpoint contracts. Dashboard and public portal data operations still use local demo state. The following work remains before a production launch:

1. Provision Supabase Auth, apply the migration, configure email OTP/reset templates and callback URLs, and verify owner bootstrap in the target project.
2. Replace local demo state with authenticated tenant-scoped Supabase queries and server-side actions validated by Zod.
3. Wire production member registration with rate limiting, normalized phone numbers, consent capture and pending invoices.
4. Store owner QR and payment evidence in private Supabase Storage buckets with authorized signed URLs.
5. Connect payment submission, approval/rejection, cash collection, receipt and audit screens to the transactional RPCs.
6. Connect attendance, renewals, reports and CSV export to tenant data and verify authorization.
7. Configure Meta-approved WhatsApp templates and operational n8n workflows. No live messages or financial actions should occur without an explicit production review.

## Supabase deployment checklist

- Create private `gym-payment-qr` and `payment-proofs` buckets (the migration attempts to create both).
- Apply `supabase/migrations/0001_gym_automation.sql` using the Supabase CLI or dashboard SQL editor.
- Keep the service role server-only. Public registration and controlled storage uploads must pass server validation and rate limiting.
- Create a gym and owner `staff` record through the authenticated `bootstrap_owner_gym` function after email verification; anonymous users must not be able to create staff.
- Test RLS with users from two gyms, public plan visibility, payment-approval idempotency and duplicate UTR rejection.
