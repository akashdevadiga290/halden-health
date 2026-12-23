import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261211143436 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "privacy_consent_record" ("id" text not null, "customer_id" text null, "anonymous_id" text null, "purpose" text not null, "version" text not null, "given_at" timestamptz not null, "withdrawn_at" timestamptz null, "ip_hash" text null, "user_agent" text null, "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "privacy_consent_record_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_privacy_consent_record_deleted_at" ON "privacy_consent_record" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_privacy_consent_record_customer_id" ON "privacy_consent_record" ("customer_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_privacy_consent_record_anonymous_id" ON "privacy_consent_record" ("anonymous_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_privacy_consent_record_purpose" ON "privacy_consent_record" ("purpose") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_privacy_consent_record_customer_id_purpose" ON "privacy_consent_record" ("customer_id", "purpose") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "privacy_consent_record" cascade;`);
  }

}
