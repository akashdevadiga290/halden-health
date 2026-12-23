import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261210154025 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_subscription_item_sku" ON "subscription_item" ("sku") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop index if exists "IDX_subscription_item_sku";`);
  }

}
