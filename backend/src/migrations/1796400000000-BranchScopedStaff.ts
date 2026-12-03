import { MigrationInterface, QueryRunner } from 'typeorm';

const FIRST_ACTIVE_BRANCH = (opticaColumn: string) =>
  `(SELECT MIN(b."id") FROM "branches" b WHERE b."opticaId" = ${opticaColumn} AND b."active" = true)`;

export class BranchScopedStaff1796400000000 implements MigrationInterface {
  name = 'BranchScopedStaff1796400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "files" ADD "branchId" integer`);
    await queryRunner.query(
      `UPDATE "users" SET "branchId" = NULL WHERE "role" = 'owner'`,
    );
    await queryRunner.query(
      `UPDATE "users" u SET "branchId" = ${FIRST_ACTIVE_BRANCH('u."opticaId"')}
       WHERE u."opticaId" IS NOT NULL AND u."branchId" IS NULL
         AND u."role" NOT IN ('owner', 'admin', 'customer')`,
    );
    await queryRunner.query(
      `UPDATE "files" f SET "branchId" = u."branchId"
       FROM "users" u WHERE u."id" = f."uploadedByUserId"`,
    );
    for (const table of ['patients', 'leads', 'follow_ups']) {
      await queryRunner.query(
        `UPDATE "${table}" t SET "branchId" = ${FIRST_ACTIVE_BRANCH('t."opticaId"')}
         WHERE t."branchId" IS NULL`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "files" DROP COLUMN "branchId"`);
  }
}
