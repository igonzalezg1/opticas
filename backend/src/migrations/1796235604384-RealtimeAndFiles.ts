import { MigrationInterface, QueryRunner } from 'typeorm';

export class RealtimeAndFiles1796235604384 implements MigrationInterface {
  name = 'RealtimeAndFiles1796235604384';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "files" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "opticaId" integer NOT NULL, "uploadedByUserId" integer NOT NULL, "name" character varying(160) NOT NULL, "mime" character varying(40) NOT NULL, "size" integer NOT NULL, "data" bytea NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_6c16b9093a142e0e7613b04a3d9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a222485f872d46324bc39adadb" ON "files" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "realtime_ticket_uses" ("jti" character varying(64) NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_edda0196134a3d1c38dd30ab06b" PRIMARY KEY ("jti"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_303dc1c7cd146484dd58b4d9a5" ON "realtime_ticket_uses" ("expiresAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_notifications" ("id" SERIAL NOT NULL, "userId" integer NOT NULL, "opticaId" integer, "type" character varying(40) NOT NULL, "title" character varying(160) NOT NULL, "body" character varying(500) NOT NULL, "refType" character varying(20), "refId" integer, "data" jsonb, "dedupeKey" character varying(80), "readAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_569622b0fd6e6ab3661de985a2b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_51eb4bd90b3b0ea53d458f7045" ON "user_notifications" ("userId", "dedupeKey") WHERE "readAt" IS NULL AND "dedupeKey" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8085051d3e13328fc4b8b438ec" ON "user_notifications" ("userId", "readAt", "createdAt") `,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" ADD "prescriptionFileId" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservations" ADD "expiryNoticeAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_eade6c4c06c32cceba48cb3eb5" ON "sales" ("prescriptionFileId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" ADD CONSTRAINT "FK_eade6c4c06c32cceba48cb3eb5b" FOREIGN KEY ("prescriptionFileId") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_notifications" ADD CONSTRAINT "FK_cb22b968fe41a9f8b219327fde8" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_notifications" DROP CONSTRAINT "FK_cb22b968fe41a9f8b219327fde8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" DROP CONSTRAINT "FK_eade6c4c06c32cceba48cb3eb5b"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_eade6c4c06c32cceba48cb3eb5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservations" DROP COLUMN "expiryNoticeAt"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" DROP COLUMN "prescriptionFileId"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_8085051d3e13328fc4b8b438ec"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_51eb4bd90b3b0ea53d458f7045"`,
    );
    await queryRunner.query(`DROP TABLE "user_notifications"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_303dc1c7cd146484dd58b4d9a5"`,
    );
    await queryRunner.query(`DROP TABLE "realtime_ticket_uses"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_a222485f872d46324bc39adadb"`,
    );
    await queryRunner.query(`DROP TABLE "files"`);
  }
}
