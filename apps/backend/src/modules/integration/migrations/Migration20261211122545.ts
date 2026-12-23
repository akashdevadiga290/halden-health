import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261211122545 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "integration_payment_webhook_event" drop constraint if exists "integration_payment_webhook_event_provider_external_event_id_unique";`);
    this.addSql(`create table if not exists "integration_payment_webhook_event" ("id" text not null, "provider" text check ("provider" in ('stripe', 'paypal', 'razorpay')) not null, "external_event_id" text not null, "event_type" text not null, "normalized_action" text check ("normalized_action" in ('succeeded', 'failed', 'refunded', 'disputed', 'ignored')) not null, "status" text check ("status" in ('pending', 'processing', 'processed', 'failed')) not null default 'pending', "attempts" integer not null default 0, "signature_verified" boolean not null default true, "payment_session_id" text null, "external_payment_id" text null, "subscription_id" text null, "amount" integer null, "currency_code" text null, "payload" jsonb not null, "last_error" text null, "received_at" timestamptz not null, "processed_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "integration_payment_webhook_event_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_integration_payment_webhook_event_deleted_at" ON "integration_payment_webhook_event" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_integration_payment_webhook_event_provider_external_event_id_unique" ON "integration_payment_webhook_event" ("provider", "external_event_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_integration_payment_webhook_event_status_received_at" ON "integration_payment_webhook_event" ("status", "received_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "integration_payment_webhook_event" cascade;`);
  }

}
