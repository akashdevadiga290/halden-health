# Privacy Module

Responsible for health-data governance, consent, and auditability:

- Versioned customer consent records (given and withdrawn timestamps)
- Cross-system data export and right-to-delete workflow (Medusa Quiz/Privacy/Customer anonymization, Stripe/PayPal payment method detachment, PostHog person deletion, while preserving accounting order records)
- 12-month audit log tracking sign-ins, failed sign-ins, admin actions, rule/price changes, subscription edits, support views of quiz responses, exports, and deletions
