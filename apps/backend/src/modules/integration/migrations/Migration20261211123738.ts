import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261211123738 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "integration_payment_webhook_event" alter column "amount" type real using ("amount"::real);`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "integration_payment_webhook_event" alter column "amount" type integer using ("amount"::integer);`);
  }

}
