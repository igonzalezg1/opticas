import { MigrationInterface, QueryRunner } from 'typeorm';

/** Firma del aviso de privacidad de cada paciente. */
export class PatientConsents1796700000000 implements MigrationInterface {
  name = 'PatientConsents1796700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "patient_consents" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "patientId" integer NOT NULL, "text" text NOT NULL, "signature" text NOT NULL, "signatureWidth" smallint NOT NULL, "signatureHeight" smallint NOT NULL, "signedBy" character varying(120), "collectedById" integer NOT NULL, "signedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_patient_consents" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_patient_consents_patient_signed" ON "patient_consents" ("patientId", "signedAt")`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_consents" ADD CONSTRAINT "FK_patient_consents_patient" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_consents" ADD CONSTRAINT "FK_patient_consents_collected_by" FOREIGN KEY ("collectedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "patients" ADD "privacySignedAt" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "patients" DROP COLUMN "privacySignedAt"`,
    );
    await queryRunner.query(`DROP TABLE "patient_consents"`);
  }
}
