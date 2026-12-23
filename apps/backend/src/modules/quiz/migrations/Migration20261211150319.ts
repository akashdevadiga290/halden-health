import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261211150319 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "quiz_regimen" add column if not exists "name" text null, add column if not exists "daily_schedule" jsonb not null default '{}', add column if not exists "edited_by_customer" boolean not null default false, add column if not exists "is_saved" boolean not null default false, add column if not exists "saved_at" timestamptz null;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_regimen_customer_id_is_saved" ON "quiz_regimen" ("customer_id", "is_saved") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop index if exists "IDX_quiz_regimen_customer_id_is_saved";`);
    this.addSql(`alter table if exists "quiz_regimen" drop column if exists "name", drop column if exists "daily_schedule", drop column if exists "edited_by_customer", drop column if exists "is_saved", drop column if exists "saved_at";`);
  }

}
