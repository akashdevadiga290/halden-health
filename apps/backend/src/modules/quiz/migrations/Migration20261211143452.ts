import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261211143452 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "quiz_recommendation_rule" drop constraint if exists "quiz_recommendation_rule_code_unique";`);
    this.addSql(`alter table if exists "quiz_option" drop constraint if exists "quiz_option_question_id_value_unique";`);
    this.addSql(`alter table if exists "quiz_question" drop constraint if exists "quiz_question_quiz_id_key_unique";`);
    this.addSql(`alter table if exists "quiz_definition" drop constraint if exists "quiz_definition_slug_version_unique";`);
    this.addSql(`create table if not exists "quiz_definition" ("id" text not null, "slug" text not null, "version" integer not null default 1, "title" text not null, "description" text null, "is_active" boolean not null default true, "steps_config" jsonb not null default '[]', "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "quiz_definition_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_definition_deleted_at" ON "quiz_definition" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_quiz_definition_slug_version_unique" ON "quiz_definition" ("slug", "version") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_definition_is_active" ON "quiz_definition" ("is_active") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "quiz_question" ("id" text not null, "quiz_id" text not null, "key" text not null, "step_number" integer not null, "step_key" text not null, "step_label" text not null, "prompt" text not null, "help_text" text null, "question_type" text check ("question_type" in ('single_choice', 'multi_choice', 'ranked_goals', 'boolean', 'text', 'number')) not null default 'single_choice', "display_order" integer not null default 0, "is_required" boolean not null default true, "branching_rule" jsonb null, "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "quiz_question_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_question_quiz_id" ON "quiz_question" ("quiz_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_question_deleted_at" ON "quiz_question" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_quiz_question_quiz_id_key_unique" ON "quiz_question" ("quiz_id", "key") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_question_step_number_display_order" ON "quiz_question" ("step_number", "display_order") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "quiz_option" ("id" text not null, "question_id" text not null, "value" text not null, "label" text not null, "description" text null, "display_order" integer not null default 0, "branching_tag" text null, "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "quiz_option_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_option_question_id" ON "quiz_option" ("question_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_option_deleted_at" ON "quiz_option" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_quiz_option_question_id_value_unique" ON "quiz_option" ("question_id", "value") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_option_question_id_display_order" ON "quiz_option" ("question_id", "display_order") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "quiz_response" ("id" text not null, "quiz_id" text not null, "quiz_version" integer not null default 1, "customer_id" text null, "anonymous_id" text null, "consent_id" text not null, "status" text check ("status" in ('in_progress', 'completed', 'stopped_under_18')) not null default 'in_progress', "current_step" integer not null default 1, "encrypted_answers" jsonb not null, "completed_at" timestamptz null, "resume_token_hash" text null, "resume_token_expires_at" timestamptz null, "linked_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "quiz_response_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_response_deleted_at" ON "quiz_response" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_response_customer_id" ON "quiz_response" ("customer_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_response_anonymous_id" ON "quiz_response" ("anonymous_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_response_resume_token_hash" ON "quiz_response" ("resume_token_hash") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_response_consent_id" ON "quiz_response" ("consent_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_response_status" ON "quiz_response" ("status") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "quiz_recommendation_rule" ("id" text not null, "code" text not null, "condition_type" text not null, "condition_key" text not null, "condition_value" text not null, "product_sku" text not null, "weight" real not null default 1, "plain_reason_template" text not null, "is_active" boolean not null default true, "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "quiz_recommendation_rule_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_recommendation_rule_deleted_at" ON "quiz_recommendation_rule" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_quiz_recommendation_rule_code_unique" ON "quiz_recommendation_rule" ("code") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_recommendation_rule_condition_type_condition_key" ON "quiz_recommendation_rule" ("condition_type", "condition_key") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_recommendation_rule_product_sku" ON "quiz_recommendation_rule" ("product_sku") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "quiz_regimen" ("id" text not null, "response_id" text not null, "customer_id" text null, "anonymous_id" text null, "headline_summary" text not null, "items" jsonb not null default '[]', "removed_for_safety" jsonb not null default '[]', "safety_notices" jsonb not null default '[]', "under_18_blocked" boolean not null default false, "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "quiz_regimen_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_regimen_response_id" ON "quiz_regimen" ("response_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_regimen_deleted_at" ON "quiz_regimen" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_regimen_customer_id" ON "quiz_regimen" ("customer_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_quiz_regimen_anonymous_id" ON "quiz_regimen" ("anonymous_id") WHERE deleted_at IS NULL;`);

    this.addSql(`alter table if exists "quiz_question" add constraint "quiz_question_quiz_id_foreign" foreign key ("quiz_id") references "quiz_definition" ("id") on update cascade;`);

    this.addSql(`alter table if exists "quiz_option" add constraint "quiz_option_question_id_foreign" foreign key ("question_id") references "quiz_question" ("id") on update cascade;`);

    this.addSql(`alter table if exists "quiz_regimen" add constraint "quiz_regimen_response_id_foreign" foreign key ("response_id") references "quiz_response" ("id") on update cascade;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "quiz_question" drop constraint if exists "quiz_question_quiz_id_foreign";`);

    this.addSql(`alter table if exists "quiz_option" drop constraint if exists "quiz_option_question_id_foreign";`);

    this.addSql(`alter table if exists "quiz_regimen" drop constraint if exists "quiz_regimen_response_id_foreign";`);

    this.addSql(`drop table if exists "quiz_definition" cascade;`);

    this.addSql(`drop table if exists "quiz_question" cascade;`);

    this.addSql(`drop table if exists "quiz_option" cascade;`);

    this.addSql(`drop table if exists "quiz_response" cascade;`);

    this.addSql(`drop table if exists "quiz_recommendation_rule" cascade;`);

    this.addSql(`drop table if exists "quiz_regimen" cascade;`);
  }

}
