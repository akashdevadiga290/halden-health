# Subscription Module

Responsible for the full supplement subscription lifecycle:

- Subscriptions, subscription items, and append-only subscription events
- Cadence management (30, 60, 90 days) and 3-month prepaid plans
- State machine: Active, Skipped, Paused (up to 3 months), Past due (retries on days 1, 3, and 7), and Cancelled (1-tap reactivation)
- Self-service actions (skip, pause, resume, swap, add/remove item, change date/cadence, cancel with save offer)
- Scheduled hourly batch renewal job charging via the subscription's original payment provider
