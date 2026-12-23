import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261209130649 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "subscription" ("id" text not null, "customer_id" text not null, "region_id" text not null, "sales_channel_id" text null, "currency_code" text not null, "status" text check ("status" in ('active', 'skipped', 'paused', 'past_due', 'cancelled')) not null default 'active', "cadence_days" integer not null default 30, "next_renewal_at" timestamptz not null, "payment_provider" text not null, "saved_payment_method_token" text null, "account_holder_id" text null, "prepaid_until" timestamptz null, "pause_until" timestamptz null, "skipped_until" timestamptz null, "shipping_address" jsonb null, "shipping_option_id" text null, "retry_count" integer not null default 0, "last_retry_at" timestamptz null, "origin_order_id" text null, "last_order_id" text null, "cancel_reason" text null, "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "subscription_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_subscription_deleted_at" ON "subscription" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_subscription_customer_id" ON "subscription" ("customer_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_subscription_status_next_renewal_at" ON "subscription" ("status", "next_renewal_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_subscription_origin_order_id" ON "subscription" ("origin_order_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "subscription_event" ("id" text not null, "subscription_id" text not null, "event_type" text not null, "actor_type" text check ("actor_type" in ('customer', 'system', 'admin', 'webhook')) not null default 'customer', "actor_id" text null, "occurred_at" timestamptz not null, "payload" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "subscription_event_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_subscription_event_subscription_id" ON "subscription_event" ("subscription_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_subscription_event_deleted_at" ON "subscription_event" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_subscription_event_occurred_at" ON "subscription_event" ("occurred_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "subscription_item" ("id" text not null, "subscription_id" text not null, "product_id" text null, "variant_id" text not null, "title" text not null, "sku" text null, "quantity" integer not null default 1, "price_rule" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "subscription_item_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_subscription_item_subscription_id" ON "subscription_item" ("subscription_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_subscription_item_deleted_at" ON "subscription_item" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_subscription_item_variant_id" ON "subscription_item" ("variant_id") WHERE deleted_at IS NULL;`);

    this.addSql(`alter table if exists "subscription_event" add constraint "subscription_event_subscription_id_foreign" foreign key ("subscription_id") references "subscription" ("id") on update cascade;`);

    this.addSql(`alter table if exists "subscription_item" add constraint "subscription_item_subscription_id_foreign" foreign key ("subscription_id") references "subscription" ("id") on update cascade;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "subscription_event" drop constraint if exists "subscription_event_subscription_id_foreign";`);

    this.addSql(`alter table if exists "subscription_item" drop constraint if exists "subscription_item_subscription_id_foreign";`);

    this.addSql(`drop table if exists "subscription" cascade;`);

    this.addSql(`drop table if exists "subscription_event" cascade;`);

    this.addSql(`drop table if exists "subscription_item" cascade;`);
  }

}
