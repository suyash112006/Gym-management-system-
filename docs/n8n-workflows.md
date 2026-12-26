# n8n workflow contracts

n8n is a scheduler and message worker, not an authorization bypass. Each job calls a protected application endpoint with `Authorization: Bearer $N8N_JOB_TOKEN`; endpoints must independently validate the token, tenant scope and idempotency key.

| Workflow | Schedule / trigger | Safe server action | Idempotency key |
| --- | --- | --- | --- |
| Daily expiry check | Daily at 09:00 Asia/Kolkata | Find active memberships at 3 days before, on, and 3 days after exclusive end date; enqueue notifications only | `expiry:{membershipId}:{event}:{date}` |
| Renewal reminders | Outbox event | Send an approved Meta template only while the membership remains eligible and the member has not opted out | message/outbox key |
| Payment confirmation | `payment.approved` outbox event | Send confirmation after the transactional approval has committed | `payment-approved:{paymentId}` |
| Daily revenue report | Daily at 20:00 Asia/Kolkata | Calculate confirmed payment credits minus refunds/reversals for each gym | `revenue:{gymId}:{date}` |
| Pending submission alert | New payment submission event | Notify authorized staff; never approve a payment | `submission-alert:{submissionId}` |

Workers should claim `outbox` rows with `FOR UPDATE SKIP LOCKED`, increment attempts, use exponential backoff, and mark completion only after the downstream response is safely recorded. Meta credentials and n8n secrets stay server-side. Webhook payloads require signature verification before they can update message-delivery state.
