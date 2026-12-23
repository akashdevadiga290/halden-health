import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261210135759 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "integration_log" ("id" text not null, "provider" text not null, "operation" text not null, "entity_type" text not null, "entity_id" text not null, "status" text check ("status" in ('success', 'failed', 'skipped')) not null, "attempts" integer not null default 1, "error_message" text null, "payload" jsonb null, "synced_at" timestamptz not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "integration_log_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_integration_log_deleted_at" ON "integration_log" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_integration_log_provider_status" ON "integration_log" ("provider", "status") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_integration_log_entity_type_entity_id" ON "integration_log" ("entity_type", "entity_id") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "integration_log" cascade;`);
  }

}
