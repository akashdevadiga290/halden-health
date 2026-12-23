import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261208181411 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "science_evidence_grade" drop constraint if exists "science_evidence_grade_ingredient_id_goal_id_unique";`);
    this.addSql(`alter table if exists "science_ingredient" drop constraint if exists "science_ingredient_slug_unique";`);
    this.addSql(`alter table if exists "science_goal" drop constraint if exists "science_goal_slug_unique";`);
    this.addSql(`alter table if exists "science_certificate" drop constraint if exists "science_certificate_batch_code_unique";`);
    this.addSql(`create table if not exists "science_certificate" ("id" text not null, "batch_code" text not null, "product_id" text not null, "tested_at" timestamptz not null, "test_results" jsonb not null, "is_demo_data" boolean not null default true, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "science_certificate_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_certificate_deleted_at" ON "science_certificate" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_science_certificate_batch_code_unique" ON "science_certificate" ("batch_code") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_certificate_product_id" ON "science_certificate" ("product_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "science_goal" ("id" text not null, "slug" text not null, "name" text not null, "tagline" text null, "explainer" text not null, "lifestyle_tips" jsonb not null default '[]', "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "science_goal_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_goal_deleted_at" ON "science_goal" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_science_goal_slug_unique" ON "science_goal" ("slug") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "science_ingredient" ("id" text not null, "slug" text not null, "name" text not null, "form" text not null, "why_form" text null, "source" text not null, "description" text null, "upper_limit" text null, "safety_notes" text null, "allergens" jsonb not null default '[]', "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "science_ingredient_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_ingredient_deleted_at" ON "science_ingredient" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_science_ingredient_slug_unique" ON "science_ingredient" ("slug") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "science_formula_line" ("id" text not null, "product_id" text not null, "ingredient_id" text not null, "amount_per_serving" real not null, "unit" text not null, "form_used" text null, "study_dose" real null, "is_lead" boolean not null default false, "display_order" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "science_formula_line_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_formula_line_ingredient_id" ON "science_formula_line" ("ingredient_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_formula_line_deleted_at" ON "science_formula_line" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_formula_line_product_id" ON "science_formula_line" ("product_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "science_evidence_grade" ("id" text not null, "ingredient_id" text not null, "goal_id" text not null, "grade" text check ("grade" in ('A', 'B', 'C', 'UNGRADED')) not null, "summary" text not null, "typical_study_dose" real null, "typical_study_unit" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "science_evidence_grade_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_evidence_grade_ingredient_id" ON "science_evidence_grade" ("ingredient_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_evidence_grade_goal_id" ON "science_evidence_grade" ("goal_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_evidence_grade_deleted_at" ON "science_evidence_grade" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_science_evidence_grade_ingredient_id_goal_id_unique" ON "science_evidence_grade" ("ingredient_id", "goal_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "science_review" ("id" text not null, "product_id" text not null, "author_label" text not null, "rating" integer not null, "title" text not null, "body" text not null, "reviewed_at" timestamptz not null, "is_demo_data" boolean not null default true, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "science_review_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_review_deleted_at" ON "science_review" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_review_product_id" ON "science_review" ("product_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "science_study" ("id" text not null, "ingredient_id" text not null, "goal_id" text not null, "title" text not null, "journal" text not null, "year" integer not null, "participants" integer not null, "weeks" integer not null, "outcome" text not null, "grade" text check ("grade" in ('A', 'B', 'C')) not null, "is_demo_data" boolean not null default true, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "science_study_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_study_ingredient_id" ON "science_study" ("ingredient_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_study_goal_id" ON "science_study" ("goal_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_science_study_deleted_at" ON "science_study" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`alter table if exists "science_formula_line" add constraint "science_formula_line_ingredient_id_foreign" foreign key ("ingredient_id") references "science_ingredient" ("id") on update cascade;`);

    this.addSql(`alter table if exists "science_evidence_grade" add constraint "science_evidence_grade_ingredient_id_foreign" foreign key ("ingredient_id") references "science_ingredient" ("id") on update cascade;`);
    this.addSql(`alter table if exists "science_evidence_grade" add constraint "science_evidence_grade_goal_id_foreign" foreign key ("goal_id") references "science_goal" ("id") on update cascade;`);

    this.addSql(`alter table if exists "science_study" add constraint "science_study_ingredient_id_foreign" foreign key ("ingredient_id") references "science_ingredient" ("id") on update cascade;`);
    this.addSql(`alter table if exists "science_study" add constraint "science_study_goal_id_foreign" foreign key ("goal_id") references "science_goal" ("id") on update cascade;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "science_evidence_grade" drop constraint if exists "science_evidence_grade_goal_id_foreign";`);

    this.addSql(`alter table if exists "science_study" drop constraint if exists "science_study_goal_id_foreign";`);

    this.addSql(`alter table if exists "science_formula_line" drop constraint if exists "science_formula_line_ingredient_id_foreign";`);

    this.addSql(`alter table if exists "science_evidence_grade" drop constraint if exists "science_evidence_grade_ingredient_id_foreign";`);

    this.addSql(`alter table if exists "science_study" drop constraint if exists "science_study_ingredient_id_foreign";`);

    this.addSql(`drop table if exists "science_certificate" cascade;`);

    this.addSql(`drop table if exists "science_goal" cascade;`);

    this.addSql(`drop table if exists "science_ingredient" cascade;`);

    this.addSql(`drop table if exists "science_formula_line" cascade;`);

    this.addSql(`drop table if exists "science_evidence_grade" cascade;`);

    this.addSql(`drop table if exists "science_review" cascade;`);

    this.addSql(`drop table if exists "science_study" cascade;`);
  }

}
