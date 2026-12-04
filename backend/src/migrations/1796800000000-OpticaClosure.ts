import { MigrationInterface, QueryRunner } from 'typeorm';

/** Cuándo cerró su cuenta el dueño de una óptica; desde ahí corre el plazo para borrarla. */
export class OpticaClosure1796800000000 implements MigrationInterface {
  name = 'OpticaClosure1796800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "opticas" ADD "closedAt" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "opticas" DROP COLUMN "closedAt"`);
  }
}
