import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261210154000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "privacy_audit_log" ("id" text not null, "actor_type" text check ("actor_type" in ('customer', 'system', 'admin', 'webhook')) not null default 'customer', "actor_id" text null, "action" text not null, "entity_type" text not null, "entity_id" text not null, "before_state" jsonb null, "after_state" jsonb null, "metadata" jsonb null, "occurred_at" timestamptz not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "privacy_audit_log_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_privacy_audit_log_deleted_at" ON "privacy_audit_log" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_privacy_audit_log_entity_type_entity_id" ON "privacy_audit_log" ("entity_type", "entity_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_privacy_audit_log_actor_id" ON "privacy_audit_log" ("actor_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_privacy_audit_log_occurred_at" ON "privacy_audit_log" ("occurred_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "privacy_audit_log" cascade;`);
  }

}
