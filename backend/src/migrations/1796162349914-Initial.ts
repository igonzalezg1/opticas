import { MigrationInterface, QueryRunner } from 'typeorm';

export class Initial1796162349914 implements MigrationInterface {
  name = 'Initial1796162349914';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "opticas" ("id" SERIAL NOT NULL, "name" character varying NOT NULL, "slug" character varying NOT NULL, "joinCode" character varying NOT NULL, "timezone" character varying NOT NULL DEFAULT 'America/Mexico_City', "active" boolean NOT NULL DEFAULT true, "description" text, "logoImageId" uuid, "phone" character varying, "whatsapp" character varying, "contactEmail" character varying, "website" character varying, "published" boolean NOT NULL DEFAULT false, "reservationHours" integer NOT NULL DEFAULT '48', "maxActiveReservations" integer NOT NULL DEFAULT '2', "fiscal" jsonb, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_0a126d5fe642e04cc911261a450" UNIQUE ("slug"), CONSTRAINT "UQ_a0087faee2c47d2502c6c7d2d8d" UNIQUE ("joinCode"), CONSTRAINT "PK_dbbc852c09d97e92842feb92b6d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("id" SERIAL NOT NULL, "name" character varying NOT NULL, "email" character varying NOT NULL, "passwordHash" character varying NOT NULL, "sessionVersion" integer NOT NULL DEFAULT '0', "role" character varying NOT NULL DEFAULT 'seller', "opticaId" integer, "branchId" integer, "commissionRate" numeric(5,2) NOT NULL DEFAULT '0', "active" boolean NOT NULL DEFAULT true, "emailVerifiedAt" TIMESTAMP WITH TIME ZONE, "approved" boolean NOT NULL DEFAULT true, "failedLogins" integer NOT NULL DEFAULT '0', "lockedUntil" TIMESTAMP WITH TIME ZONE, "phone" character varying, "termsAcceptedAt" TIMESTAMP WITH TIME ZONE, "termsVersion" character varying, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "patients" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer, "firstName" character varying NOT NULL, "lastName" character varying NOT NULL DEFAULT '', "phone" character varying(10), "email" character varying, "birthDate" date, "gender" character varying(10), "occupation" character varying, "street" character varying, "neighborhood" character varying, "city" character varying, "state" character varying(3), "postalCode" character varying(5), "source" character varying(12) NOT NULL DEFAULT 'walk_in', "isProspect" boolean NOT NULL DEFAULT false, "history" jsonb NOT NULL DEFAULT '{}', "fiscal" jsonb, "notes" text, "privacyAcceptedAt" TIMESTAMP WITH TIME ZONE, "marketingConsent" boolean NOT NULL DEFAULT true, "active" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a7f0b9fcbb3469d5ec0b0aceaa7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f6abe4ba2d479f88cab9755468" ON "patients" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_98a94a373d6b64a4ab0a88b5f0" ON "patients" ("opticaId", "phone") `,
    );
    await queryRunner.query(
      `CREATE TABLE "sales" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer NOT NULL, "folio" character varying NOT NULL, "patientId" integer, "sellerId" integer NOT NULL, "status" character varying(10) NOT NULL DEFAULT 'open', "discount" numeric(12,2) NOT NULL DEFAULT '0', "total" numeric(12,2) NOT NULL DEFAULT '0', "paid" numeric(12,2) NOT NULL DEFAULT '0', "examId" integer, "prescription" jsonb, "reservationId" integer, "notes" text, "deliveredAt" TIMESTAMP WITH TIME ZONE, "cancelledAt" TIMESTAMP WITH TIME ZONE, "cancelReason" character varying, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_4f0bc990ae81dba46da680895ea" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9e1def03fc20031fd87a480708" ON "sales" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3025cd80c0a8de190072940e10" ON "sales" ("branchId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_158af5f0f7bcd1d605e138a98a" ON "sales" ("patientId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_12ab9a9fc90baa610e7ab6ff84" ON "sales" ("opticaId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "sale_items" ("id" SERIAL NOT NULL, "saleId" integer NOT NULL, "productId" integer, "kind" character varying(20) NOT NULL, "description" character varying NOT NULL, "quantity" integer NOT NULL DEFAULT '1', "unitPrice" numeric(12,2) NOT NULL DEFAULT '0', "discount" numeric(12,2) NOT NULL DEFAULT '0', "total" numeric(12,2) NOT NULL DEFAULT '0', "lensDetail" jsonb, "warrantyMonths" integer, CONSTRAINT "PK_5a7dc5b4562a9e590528b3e08ab" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c642be08de5235317d4cf3deb4" ON "sale_items" ("saleId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "payments" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer NOT NULL, "saleId" integer NOT NULL, "cashSessionId" integer, "method" character varying(10) NOT NULL, "amount" numeric(12,2) NOT NULL DEFAULT '0', "reference" character varying, "receivedByUserId" integer NOT NULL, "voidedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b60c6eda0cd032cae69e9e690b" ON "payments" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_827d04dd3e917e88271d43e664" ON "payments" ("branchId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e15427928c7a02bd304d628c41" ON "payments" ("saleId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1661f82d8d5797f1351e04838e" ON "payments" ("cashSessionId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "platform_settings" ("key" character varying(40) NOT NULL, "value" jsonb NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_5d9031e30fac3ec3ec8b9602e17" PRIMARY KEY ("key"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "branches" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "name" character varying NOT NULL, "street" character varying, "neighborhood" character varying, "city" character varying, "state" character varying(3), "postalCode" character varying(5), "phone" character varying, "whatsapp" character varying, "hours" character varying, "latitude" double precision, "longitude" double precision, "timezone" character varying NOT NULL DEFAULT 'America/Mexico_City', "active" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_7f37d3b42defea97f1df0d19535" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_635112d62e918a714503ab03d0" ON "branches" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9f32b7d790e4a3f956759ecf1d" ON "branches" ("city") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_84029576a08e8693a023cd6d13" ON "branches" ("state") `,
    );
    await queryRunner.query(
      `CREATE TABLE "products" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "kind" character varying(20) NOT NULL, "sku" character varying, "barcode" character varying, "name" character varying NOT NULL, "brand" character varying, "model" character varying, "color" character varying, "size" character varying, "material" character varying, "shape" character varying, "gender" character varying(10), "description" text, "price" numeric(12,2) NOT NULL DEFAULT '0', "cost" numeric(12,2), "tracksStock" boolean NOT NULL DEFAULT true, "published" boolean NOT NULL DEFAULT false, "imageIds" uuid array NOT NULL DEFAULT '{}', "active" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_badc80ac3e91051d9d82e04173" ON "products" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_adfc522baf9d9b19cd7d9461b7" ON "products" ("barcode") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_9cc9e0fb00f4a183a6f4e3c79a" ON "products" ("opticaId", "sku") WHERE "sku" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "reservations" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer NOT NULL, "productId" integer NOT NULL, "quantity" integer NOT NULL DEFAULT '1', "code" character varying NOT NULL, "price" numeric(12,2) NOT NULL DEFAULT '0', "customerName" character varying NOT NULL, "customerPhone" character varying(10) NOT NULL, "customerEmail" character varying, "note" character varying, "status" character varying(12) NOT NULL DEFAULT 'pending', "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "confirmedAt" TIMESTAMP WITH TIME ZONE, "resolvedAt" TIMESTAMP WITH TIME ZONE, "resolvedByUserId" integer, "rejectReason" character varying, "patientId" integer, "saleId" integer, "privacyAcceptedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_d77c7b1347dfcb58d07749e1464" UNIQUE ("code"), CONSTRAINT "PK_da95cef71b617ac35dc5bcda243" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9863bffc9c168ecbcb8c3719ec" ON "reservations" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0ba3edf68a32696e3c6bba09b7" ON "reservations" ("customerPhone") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c42f5dcdd13d6e63ee44b4cb23" ON "reservations" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0000ef329be03eead2c966d8e4" ON "reservations" ("expiresAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "leads" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer, "productId" integer, "name" character varying NOT NULL, "phone" character varying(10) NOT NULL, "email" character varying, "message" character varying(500), "status" character varying(12) NOT NULL DEFAULT 'new', "patientId" integer, "privacyAcceptedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_cd102ed7a9a4ca7d4d8bfeba406" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d806b664e9320bbf9c123fbc3b" ON "leads" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "phone_codes" ("id" SERIAL NOT NULL, "phone" character varying(10) NOT NULL, "codeHash" character varying NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "attempts" integer NOT NULL DEFAULT '0', "usedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3d02150851be575a20caeba5870" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b01fc7f7bd0e514feefd1fddc5" ON "phone_codes" ("phone") `,
    );
    await queryRunner.query(
      `CREATE TABLE "images" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "opticaId" integer NOT NULL, "data" bytea NOT NULL, "width" integer NOT NULL, "height" integer NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1fe148074c6a1a91b63cb9ee3c9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c674d3c690f40c06422d21d7e0" ON "images" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "messages" ("id" SERIAL NOT NULL, "opticaId" integer, "channel" character varying(10) NOT NULL, "to" character varying NOT NULL, "body" text NOT NULL, "status" character varying(10) NOT NULL, "refType" character varying(20), "refId" integer, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_18325f38ae6de43878487eff986" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_4c6ebe7eb81908eae8fe3da1db" ON "messages" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "mail_jobs" ("id" SERIAL NOT NULL, "to" character varying(320) NOT NULL, "subject" text NOT NULL, "text" text NOT NULL, "attempts" integer NOT NULL DEFAULT '0', "runAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "lockedUntil" TIMESTAMP WITH TIME ZONE, "expiresAt" TIMESTAMP WITH TIME ZONE, "lastError" text, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_00b07e7a4a840474700d5dbf90e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_db2f157e10320fe70ef655d20b" ON "mail_jobs" ("runAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "lab_orders" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer NOT NULL, "folio" character varying NOT NULL, "saleId" integer NOT NULL, "patientId" integer, "status" character varying(12) NOT NULL DEFAULT 'ordered', "labName" character varying, "prescription" jsonb NOT NULL, "lensDetail" jsonb NOT NULL DEFAULT '{}', "frameDescription" character varying, "promisedOn" date, "notes" text, "history" jsonb NOT NULL DEFAULT '[]', "notifiedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a488d533e758e6ba02958198f1c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_17dc3c59eb14bf455300aba8d7" ON "lab_orders" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b9bfbfd0492c967f6b55922508" ON "lab_orders" ("branchId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7bba58e2eeaac453f875080479" ON "lab_orders" ("saleId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f2638c9adbe84c9c5c8f0474e1" ON "lab_orders" ("status") `,
    );
    await queryRunner.query(
      `CREATE TABLE "invoices" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer NOT NULL, "saleId" integer NOT NULL, "status" character varying(10) NOT NULL DEFAULT 'stamped', "series" character varying(10) NOT NULL DEFAULT 'F', "folio" character varying NOT NULL, "uuid" uuid NOT NULL, "issuer" jsonb NOT NULL, "receiver" jsonb NOT NULL, "paymentForm" character varying(2) NOT NULL DEFAULT '01', "paymentMethod" character varying(3) NOT NULL DEFAULT 'PUE', "subtotal" numeric(12,2) NOT NULL DEFAULT '0', "tax" numeric(12,2) NOT NULL DEFAULT '0', "total" numeric(12,2) NOT NULL DEFAULT '0', "simulated" boolean NOT NULL DEFAULT true, "stampedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "cancelledAt" TIMESTAMP WITH TIME ZONE, "cancelReason" character varying, CONSTRAINT "PK_668cef7c22a427fd822cc1be3ce" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7957653d72a604a10cf8eaf7d5" ON "invoices" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_23de94fa7468d27abfa62f9e27" ON "invoices" ("saleId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "stock" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer NOT NULL, "productId" integer NOT NULL, "quantity" integer NOT NULL DEFAULT '0', "reserved" integer NOT NULL DEFAULT '0', "minQuantity" integer NOT NULL DEFAULT '0', CONSTRAINT "UQ_b34d21289dea9272610cd8905a9" UNIQUE ("branchId", "productId"), CONSTRAINT "PK_092bc1fc7d860426a1dec5aa8e9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1351917aaae062da629281dd1e" ON "stock" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e855a71c31948188c2bf78824a" ON "stock" ("productId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "stock_movements" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer NOT NULL, "productId" integer NOT NULL, "type" character varying(20) NOT NULL, "quantity" integer NOT NULL, "note" character varying, "refType" character varying(20), "refId" character varying(40), "userId" integer, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_57a26b190618550d8e65fb860e7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b145238088c2c466148d970f35" ON "stock_movements" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3dbc4d2ce7b9eecc9f284b925c" ON "stock_movements" ("branchId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a3acb59db67e977be45e382fc5" ON "stock_movements" ("productId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "exams" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer NOT NULL, "patientId" integer NOT NULL, "optometristId" integer NOT NULL, "examinedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "reason" character varying, "previousPrescription" jsonb, "acuity" jsonb NOT NULL DEFAULT '{}', "prescription" jsonb NOT NULL, "keratometry" jsonb, "iopRight" numeric(4,1), "iopLeft" numeric(4,1), "contactLens" jsonb, "diagnosis" text, "recommendation" text, "nextExamOn" date, "notes" text, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_b43159ee3efa440952794b4f53e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_cf893288352f4006a27057aeeb" ON "exams" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_613fa42014319d2839dbcca366" ON "exams" ("patientId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "follow_ups" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer, "patientId" integer NOT NULL, "type" character varying(20) NOT NULL, "dueOn" date NOT NULL, "status" character varying(10) NOT NULL DEFAULT 'pending', "note" character varying, "result" character varying, "refType" character varying(20), "refId" integer, "doneByUserId" integer, "doneAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_d510aabdff2ec7fdc67a1092157" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_eedea73622618547cda7d006ad" ON "follow_ups" ("patientId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e2562d8a497f63b3566bbe1615" ON "follow_ups" ("opticaId", "status", "dueOn") `,
    );
    await queryRunner.query(
      `CREATE TABLE "folio_counters" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer NOT NULL DEFAULT '0', "kind" character varying(12) NOT NULL, "last" integer NOT NULL DEFAULT '0', CONSTRAINT "UQ_ffa7dc1cc436e6c252e096d1a83" UNIQUE ("opticaId", "branchId", "kind"), CONSTRAINT "PK_7fe429a58d68e77597a540761e6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "cash_sessions" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer NOT NULL, "openedByUserId" integer NOT NULL, "openedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "openingAmount" numeric(12,2) NOT NULL DEFAULT '0', "closedAt" TIMESTAMP WITH TIME ZONE, "closedByUserId" integer, "expectedAmount" numeric(12,2), "countedAmount" numeric(12,2), "difference" numeric(12,2), "notes" character varying, CONSTRAINT "PK_946ea5ce864b10fb70162708448" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2086fcb17564b3fdaf38c17831" ON "cash_sessions" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_7e756649e3581bc0355f59a739" ON "cash_sessions" ("branchId") WHERE "closedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "cash_movements" ("id" SERIAL NOT NULL, "cashSessionId" integer NOT NULL, "type" character varying(4) NOT NULL, "amount" numeric(12,2) NOT NULL DEFAULT '0', "reason" character varying NOT NULL, "userId" integer NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_25faead19e1ff74153a01604d37" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_29e0d65149af7e3e2f9397a351" ON "cash_movements" ("cashSessionId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "simulated_conekta_customers" ("id" character varying(60) NOT NULL, "state" jsonb NOT NULL, CONSTRAINT "PK_660a43b5a027f11742f51c87cc6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "optica_subscriptions" ("opticaId" integer NOT NULL, "plan" character varying(20) NOT NULL DEFAULT 'basico', "interval" character varying(10) NOT NULL DEFAULT 'month', "nextPlan" character varying(20) NOT NULL DEFAULT 'basico', "nextInterval" character varying(10) NOT NULL DEFAULT 'month', "status" character varying(20) NOT NULL DEFAULT 'trialing', "trialEndsAt" TIMESTAMP WITH TIME ZONE NOT NULL, "paidUntil" TIMESTAMP WITH TIME ZONE, "conektaCustomerId" character varying(60), "cardId" character varying(60), "cardBrand" character varying(30), "cardLast4" character varying(4), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_86659447265aaf31bff0d5a84b2" PRIMARY KEY ("opticaId"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2ec838e5e2f7a3149426c06fd8" ON "optica_subscriptions" ("conektaCustomerId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "billing_charges" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "orderId" character varying(60) NOT NULL, "amount" numeric(10,2) NOT NULL, "plan" character varying(20) NOT NULL, "interval" character varying(10) NOT NULL, "description" character varying(120) NOT NULL, "cardLast4" character varying(4), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_079feb55bcc6c842be3b30115d6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_01ccc69225b00a075888c1bfad" ON "billing_charges" ("orderId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2b03158a6c663318c727b13e0d" ON "billing_charges" ("opticaId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "device_credentials" ("id" SERIAL NOT NULL, "userId" integer NOT NULL, "tokenHash" character varying NOT NULL, "deviceName" character varying NOT NULL, "sessionVersion" integer NOT NULL, "lastUsedAt" TIMESTAMP WITH TIME ZONE, "revokedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_ec84e5d4c83162c0b7e376faf21" UNIQUE ("tokenHash"), CONSTRAINT "PK_96678b2954bc2c8d4d5be68f011" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "account_codes" ("id" SERIAL NOT NULL, "userId" integer NOT NULL, "purpose" character varying NOT NULL, "codeHash" character varying NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "attempts" integer NOT NULL DEFAULT '0', "usedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_2b3231ec5b89808d65d0c8f7d63" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c5877ed5f32351a475dafbf029" ON "account_codes" ("userId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "appointments" ("id" SERIAL NOT NULL, "opticaId" integer NOT NULL, "branchId" integer NOT NULL, "patientId" integer, "customerName" character varying, "customerPhone" character varying(10), "optometristId" integer, "startsAt" TIMESTAMP WITH TIME ZONE NOT NULL, "endsAt" TIMESTAMP WITH TIME ZONE NOT NULL, "type" character varying(14) NOT NULL DEFAULT 'exam', "status" character varying(12) NOT NULL DEFAULT 'scheduled', "notes" character varying, "reservationId" integer, "reminderSentAt" TIMESTAMP WITH TIME ZONE, "createdByUserId" integer, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_4a437a9a27e948726b8bb3e36ad" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_dbf2437a0c0d3ab411b9b5c064" ON "appointments" ("opticaId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_df9af5abe526922dff4fe5cf5e" ON "appointments" ("branchId", "startsAt") `,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "FK_99e83ab8f7ea855baa1815235f8" FOREIGN KEY ("opticaId") REFERENCES "opticas"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" ADD CONSTRAINT "FK_158af5f0f7bcd1d605e138a98a2" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_items" ADD CONSTRAINT "FK_c642be08de5235317d4cf3deb40" FOREIGN KEY ("saleId") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ADD CONSTRAINT "FK_e15427928c7a02bd304d628c41e" FOREIGN KEY ("saleId") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "branches" ADD CONSTRAINT "FK_635112d62e918a714503ab03d0d" FOREIGN KEY ("opticaId") REFERENCES "opticas"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservations" ADD CONSTRAINT "FK_ba100a3340d40e8e9bb4936d3c2" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservations" ADD CONSTRAINT "FK_ab5ed7082f9dc4bd1ecc8e58993" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lab_orders" ADD CONSTRAINT "FK_7bba58e2eeaac453f8750804797" FOREIGN KEY ("saleId") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lab_orders" ADD CONSTRAINT "FK_d52719e08cd859eb66ccbd4177e" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD CONSTRAINT "FK_23de94fa7468d27abfa62f9e275" FOREIGN KEY ("saleId") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock" ADD CONSTRAINT "FK_819c4f38bac5cafc87cba605fee" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock" ADD CONSTRAINT "FK_e855a71c31948188c2bf78824a5" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" ADD CONSTRAINT "FK_a3acb59db67e977be45e382fc56" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "exams" ADD CONSTRAINT "FK_613fa42014319d2839dbcca366f" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "follow_ups" ADD CONSTRAINT "FK_eedea73622618547cda7d006ada" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_movements" ADD CONSTRAINT "FK_29e0d65149af7e3e2f9397a351f" FOREIGN KEY ("cashSessionId") REFERENCES "cash_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "optica_subscriptions" ADD CONSTRAINT "FK_86659447265aaf31bff0d5a84b2" FOREIGN KEY ("opticaId") REFERENCES "opticas"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "billing_charges" ADD CONSTRAINT "FK_02b908cc691c043d152f4903004" FOREIGN KEY ("opticaId") REFERENCES "opticas"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_credentials" ADD CONSTRAINT "FK_5672c39099e9cea5302495d0aac" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "account_codes" ADD CONSTRAINT "FK_81cd845ce39594622c79df5067a" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "appointments" ADD CONSTRAINT "FK_13c2e57cb81b44f062ba24df57d" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "appointments" DROP CONSTRAINT "FK_13c2e57cb81b44f062ba24df57d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "account_codes" DROP CONSTRAINT "FK_81cd845ce39594622c79df5067a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_credentials" DROP CONSTRAINT "FK_5672c39099e9cea5302495d0aac"`,
    );
    await queryRunner.query(
      `ALTER TABLE "billing_charges" DROP CONSTRAINT "FK_02b908cc691c043d152f4903004"`,
    );
    await queryRunner.query(
      `ALTER TABLE "optica_subscriptions" DROP CONSTRAINT "FK_86659447265aaf31bff0d5a84b2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_movements" DROP CONSTRAINT "FK_29e0d65149af7e3e2f9397a351f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "follow_ups" DROP CONSTRAINT "FK_eedea73622618547cda7d006ada"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exams" DROP CONSTRAINT "FK_613fa42014319d2839dbcca366f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" DROP CONSTRAINT "FK_a3acb59db67e977be45e382fc56"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock" DROP CONSTRAINT "FK_e855a71c31948188c2bf78824a5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock" DROP CONSTRAINT "FK_819c4f38bac5cafc87cba605fee"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" DROP CONSTRAINT "FK_23de94fa7468d27abfa62f9e275"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lab_orders" DROP CONSTRAINT "FK_d52719e08cd859eb66ccbd4177e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lab_orders" DROP CONSTRAINT "FK_7bba58e2eeaac453f8750804797"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservations" DROP CONSTRAINT "FK_ab5ed7082f9dc4bd1ecc8e58993"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservations" DROP CONSTRAINT "FK_ba100a3340d40e8e9bb4936d3c2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "branches" DROP CONSTRAINT "FK_635112d62e918a714503ab03d0d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" DROP CONSTRAINT "FK_e15427928c7a02bd304d628c41e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_items" DROP CONSTRAINT "FK_c642be08de5235317d4cf3deb40"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" DROP CONSTRAINT "FK_158af5f0f7bcd1d605e138a98a2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP CONSTRAINT "FK_99e83ab8f7ea855baa1815235f8"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_df9af5abe526922dff4fe5cf5e"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_dbf2437a0c0d3ab411b9b5c064"`,
    );
    await queryRunner.query(`DROP TABLE "appointments"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c5877ed5f32351a475dafbf029"`,
    );
    await queryRunner.query(`DROP TABLE "account_codes"`);
    await queryRunner.query(`DROP TABLE "device_credentials"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_2b03158a6c663318c727b13e0d"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_01ccc69225b00a075888c1bfad"`,
    );
    await queryRunner.query(`DROP TABLE "billing_charges"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_2ec838e5e2f7a3149426c06fd8"`,
    );
    await queryRunner.query(`DROP TABLE "optica_subscriptions"`);
    await queryRunner.query(`DROP TABLE "simulated_conekta_customers"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_29e0d65149af7e3e2f9397a351"`,
    );
    await queryRunner.query(`DROP TABLE "cash_movements"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_7e756649e3581bc0355f59a739"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_2086fcb17564b3fdaf38c17831"`,
    );
    await queryRunner.query(`DROP TABLE "cash_sessions"`);
    await queryRunner.query(`DROP TABLE "folio_counters"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_e2562d8a497f63b3566bbe1615"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_eedea73622618547cda7d006ad"`,
    );
    await queryRunner.query(`DROP TABLE "follow_ups"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_613fa42014319d2839dbcca366"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_cf893288352f4006a27057aeeb"`,
    );
    await queryRunner.query(`DROP TABLE "exams"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_a3acb59db67e977be45e382fc5"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_3dbc4d2ce7b9eecc9f284b925c"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_b145238088c2c466148d970f35"`,
    );
    await queryRunner.query(`DROP TABLE "stock_movements"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_e855a71c31948188c2bf78824a"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_1351917aaae062da629281dd1e"`,
    );
    await queryRunner.query(`DROP TABLE "stock"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_23de94fa7468d27abfa62f9e27"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_7957653d72a604a10cf8eaf7d5"`,
    );
    await queryRunner.query(`DROP TABLE "invoices"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_f2638c9adbe84c9c5c8f0474e1"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_7bba58e2eeaac453f875080479"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_b9bfbfd0492c967f6b55922508"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_17dc3c59eb14bf455300aba8d7"`,
    );
    await queryRunner.query(`DROP TABLE "lab_orders"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_db2f157e10320fe70ef655d20b"`,
    );
    await queryRunner.query(`DROP TABLE "mail_jobs"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_4c6ebe7eb81908eae8fe3da1db"`,
    );
    await queryRunner.query(`DROP TABLE "messages"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c674d3c690f40c06422d21d7e0"`,
    );
    await queryRunner.query(`DROP TABLE "images"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_b01fc7f7bd0e514feefd1fddc5"`,
    );
    await queryRunner.query(`DROP TABLE "phone_codes"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_d806b664e9320bbf9c123fbc3b"`,
    );
    await queryRunner.query(`DROP TABLE "leads"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_0000ef329be03eead2c966d8e4"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c42f5dcdd13d6e63ee44b4cb23"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_0ba3edf68a32696e3c6bba09b7"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_9863bffc9c168ecbcb8c3719ec"`,
    );
    await queryRunner.query(`DROP TABLE "reservations"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_9cc9e0fb00f4a183a6f4e3c79a"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_adfc522baf9d9b19cd7d9461b7"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_badc80ac3e91051d9d82e04173"`,
    );
    await queryRunner.query(`DROP TABLE "products"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_84029576a08e8693a023cd6d13"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_9f32b7d790e4a3f956759ecf1d"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_635112d62e918a714503ab03d0"`,
    );
    await queryRunner.query(`DROP TABLE "branches"`);
    await queryRunner.query(`DROP TABLE "platform_settings"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_1661f82d8d5797f1351e04838e"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_e15427928c7a02bd304d628c41"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_827d04dd3e917e88271d43e664"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_b60c6eda0cd032cae69e9e690b"`,
    );
    await queryRunner.query(`DROP TABLE "payments"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c642be08de5235317d4cf3deb4"`,
    );
    await queryRunner.query(`DROP TABLE "sale_items"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_12ab9a9fc90baa610e7ab6ff84"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_158af5f0f7bcd1d605e138a98a"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_3025cd80c0a8de190072940e10"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_9e1def03fc20031fd87a480708"`,
    );
    await queryRunner.query(`DROP TABLE "sales"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_98a94a373d6b64a4ab0a88b5f0"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_f6abe4ba2d479f88cab9755468"`,
    );
    await queryRunner.query(`DROP TABLE "patients"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TABLE "opticas"`);
  }
}
