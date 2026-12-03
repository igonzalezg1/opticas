import { MigrationInterface, QueryRunner } from 'typeorm';

/** Probador virtual: recortes de frente y de perfil por producto y el ancho real del armazón. */
export class TryOn1796600000000 implements MigrationInterface {
  name = 'TryOn1796600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "images" ADD "kind" character varying(20) NOT NULL DEFAULT 'photo'`,
    );
    await queryRunner.query(`ALTER TABLE "images" ADD "meta" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "products" ADD "tryOnFrontImageId" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD "tryOnSideImageId" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD "frameWidthMm" integer`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "products" DROP COLUMN "frameWidthMm"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP COLUMN "tryOnSideImageId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP COLUMN "tryOnFrontImageId"`,
    );
    await queryRunner.query(`ALTER TABLE "images" DROP COLUMN "meta"`);
    await queryRunner.query(`ALTER TABLE "images" DROP COLUMN "kind"`);
  }
}
