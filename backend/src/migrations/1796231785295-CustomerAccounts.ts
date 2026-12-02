import { MigrationInterface, QueryRunner } from 'typeorm';

export class CustomerAccounts1796231785295 implements MigrationInterface {
  name = 'CustomerAccounts1796231785295';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "phone_codes"`);
    await queryRunner.query(
      `CREATE TABLE "reservation_messages" ("id" SERIAL NOT NULL, "reservationId" integer NOT NULL, "opticaId" integer NOT NULL, "sender" character varying(10) NOT NULL, "senderUserId" integer NOT NULL, "body" text NOT NULL, "readAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_c2196d4da8978fdafffbf188900" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_dba6afff77e705003aadaea5ec" ON "reservation_messages" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6e6aa824cad0f345289f4831ce" ON "reservation_messages" ("reservationId", "id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "reservations" ADD "customerUserId" integer`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f78df75d9506199d5ad75f244a" ON "reservations" ("customerUserId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e93500835636d39facaa9e3deb" ON "appointments" ("reservationId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "reservations" ADD CONSTRAINT "FK_f78df75d9506199d5ad75f244a3" FOREIGN KEY ("customerUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservation_messages" ADD CONSTRAINT "FK_5aa93e1436389fd3313e941c4fc" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reservation_messages" DROP CONSTRAINT "FK_5aa93e1436389fd3313e941c4fc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservations" DROP CONSTRAINT "FK_f78df75d9506199d5ad75f244a3"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_e93500835636d39facaa9e3deb"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_f78df75d9506199d5ad75f244a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservations" DROP COLUMN "customerUserId"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_6e6aa824cad0f345289f4831ce"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_dba6afff77e705003aadaea5ec"`,
    );
    await queryRunner.query(`DROP TABLE "reservation_messages"`);
    await queryRunner.query(
      `CREATE TABLE "phone_codes" ("id" SERIAL NOT NULL, "phone" character varying(10) NOT NULL, "codeHash" character varying NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "attempts" integer NOT NULL DEFAULT '0', "usedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3d02150851be575a20caeba5870" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b01fc7f7bd0e514feefd1fddc5" ON "phone_codes" ("phone") `,
    );
  }
}
