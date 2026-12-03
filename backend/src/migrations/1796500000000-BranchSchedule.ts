import { MigrationInterface, QueryRunner } from 'typeorm';

/** Horario de atención por sucursal; sin valor, la agenda ofrece de 9:00 a 19:00. */
export class BranchSchedule1796500000000 implements MigrationInterface {
  name = 'BranchSchedule1796500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "branches" ADD "schedule" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "branches" DROP COLUMN "schedule"`);
  }
}
