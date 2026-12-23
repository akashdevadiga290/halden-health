import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261210153935 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "safety_interaction_rule" drop constraint if exists "safety_interaction_rule_code_unique";`);
    this.addSql(`create table if not exists "safety_interaction_rule" ("id" text not null, "code" text not null, "ingredient_slug" text not null, "trigger_type" text check ("trigger_type" in ('medication', 'condition', 'life_stage', 'sensitivity', 'diet_or_allergen')) not null, "trigger_code" text not null, "severity" text check ("severity" in ('exclude', 'caution', 'note')) not null, "headline" text not null, "plain_reason" text not null, "guidance" text not null, "is_active" boolean not null default true, "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "safety_interaction_rule_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_safety_interaction_rule_deleted_at" ON "safety_interaction_rule" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_safety_interaction_rule_code_unique" ON "safety_interaction_rule" ("code") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_safety_interaction_rule_ingredient_slug" ON "safety_interaction_rule" ("ingredient_slug") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_safety_interaction_rule_trigger_code" ON "safety_interaction_rule" ("trigger_code") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_safety_interaction_rule_ingredient_slug_trigger_code" ON "safety_interaction_rule" ("ingredient_slug", "trigger_code") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "safety_interaction_rule" cascade;`);
  }

}
