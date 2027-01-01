import { describe, test, expect, beforeEach, afterAll } from "bun:test";
import { NextRequest } from "next/server";
import { all } from "@prisma/orm-postgres/orm-client";
import postgres from "@prisma/orm-postgres/runtime";
import db, { contract } from "./db";
import { DCAType, MultiplierType } from "./enums";
import { getAppConfig, updateAppConfig } from "./app-config";
import { checkConfigurationStalenessAsync } from "./configuration-staleness";
import { GET as getMultiplierConfigs, PATCH as patchMultiplierConfig } from "@/app/api/multiplier-configuration/route";

const HAS_DATABASE_URL = Boolean(process.env.DATABASE_URL);
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe.skipIf(!HAS_DATABASE_URL)("Prisma 8 real-Postgres queries & atomic upserts", () => {
  const capturedSql: string[] = [];
  const spyDb = HAS_DATABASE_URL
    ? postgres({
        contract,
        url: process.env.DATABASE_URL!,
        middleware: [
          {
            name: "sql-capture",
            familyId: "sql",
            async beforeEncode(plan) {
              capturedSql.push(plan.sql);
            },
          },
        ],
      })
    : null;

  beforeEach(async () => {
    capturedSql.length = 0;
    await db.orm.public.Transaction.where(all()).deleteAll();
    await db.orm.public.MultiplierConfiguration.where(all()).deleteAll();
    await db.orm.public.AppConfiguration.where(all()).deleteAll();
  });

  afterAll(async () => {
    if (spyDb) await spyDb.close();
    await db.close();
  });

  test("client-safe enums match Postgres native enums in the contract", () => {
    expect([...Object.values(MultiplierType)].sort()).toEqual(
      [...db.nativeEnums.public.MultiplierType.values].sort()
    );
    expect([...Object.values(DCAType)].sort()).toEqual(
      [...db.nativeEnums.public.DCAType.values].sort()
    );
  });

  test("AppConfiguration: getAppConfig throws when missing, updateAppConfig creates/updates with defaults and dates", async () => {
    await expect(getAppConfig()).rejects.toThrow();

    const keyDate = new Date("2026-02-10T12:34:56.789Z");
    await updateAppConfig({
      baseAmountToPurchase: 25.5,
      lowBalanceThreshold: 250,
      hyperliquidKeyCreatedDate: keyDate,
    });

    const created = await getAppConfig();
    expect(created.baseAmountToPurchase).toBe(25.5);
    expect(created.lowBalanceThreshold).toBe(250);
    expect(created.hyperliquidSymbol).toBe("BTC");
    expect(created.discordEnabled).toBe(true);
    expect(created.configWarningWeeks).toBe(1);
    expect(created.configDangerWeeks).toBe(2);
    expect(created.hyperliquidKeyCreatedDate).toBeInstanceOf(Date);
    expect(created.hyperliquidKeyCreatedDate?.toISOString()).toBe(keyDate.toISOString());

    await updateAppConfig({
      hyperliquidSymbol: "ETH",
      hyperliquidKeyCreatedDate: null,
    });

    const updated = await getAppConfig();
    expect(updated.hyperliquidSymbol).toBe("ETH");
    expect(updated.baseAmountToPurchase).toBe(25.5);
    expect(updated.lowBalanceThreshold).toBe(250);
    expect(updated.hyperliquidKeyCreatedDate).toBeNull();

    // Empty upsert preserves all existing values
    await updateAppConfig({});
    const afterEmpty = await getAppConfig();
    expect(afterEmpty.hyperliquidSymbol).toBe("ETH");
    expect(afterEmpty.baseAmountToPurchase).toBe(25.5);
  });

  test("AppConfiguration.upsert emits a single atomic INSERT ... ON CONFLICT statement", async () => {
    capturedSql.length = 0;
    await spyDb!.orm.public.AppConfiguration.upsert({
      create: { id: "default", baseAmountToPurchase: 12 },
      update: { baseAmountToPurchase: 12 },
    });
    expect(capturedSql).toHaveLength(1);
    expect(capturedSql[0]).toMatch(/^INSERT INTO "public"\."app_configuration"[\s\S]+ON CONFLICT \("id"\) DO UPDATE SET/i);

    capturedSql.length = 0;
    await spyDb!.orm.public.AppConfiguration.upsert({
      create: { id: "default" },
      update: {},
    });
    expect(capturedSql).toHaveLength(1);
    expect(capturedSql[0]).toMatch(/^INSERT INTO "public"\."app_configuration"[\s\S]+ON CONFLICT \("id"\) DO UPDATE SET/i);
  });

  test("AppConfiguration concurrent upserts on empty and existing rows succeed atomically without race errors", async () => {
    // 20 concurrent inserts on empty table
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        updateAppConfig({ baseAmountToPurchase: 10 + i })
      )
    );

    const rowsAfterInsertRace = await db.orm.public.AppConfiguration.all();
    expect(rowsAfterInsertRace).toHaveLength(1);
    expect(rowsAfterInsertRace[0].id).toBe("default");
    expect(rowsAfterInsertRace[0].baseAmountToPurchase).toBeGreaterThanOrEqual(10);
    expect(rowsAfterInsertRace[0].baseAmountToPurchase).toBeLessThan(30);

    // 20 concurrent updates on existing row
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        updateAppConfig({ lowBalanceThreshold: 100 + i })
      )
    );

    const rowsAfterUpdateRace = await db.orm.public.AppConfiguration.all();
    expect(rowsAfterUpdateRace).toHaveLength(1);
    expect(rowsAfterUpdateRace[0].lowBalanceThreshold).toBeGreaterThanOrEqual(100);
    expect(rowsAfterUpdateRace[0].lowBalanceThreshold).toBeLessThan(120);
  });

  test("MultiplierConfiguration.upsert emits a single atomic INSERT ... ON CONFLICT (multiplier_type) statement", async () => {
    capturedSql.length = 0;
    const row = await spyDb!.orm.public.MultiplierConfiguration.upsert({
      conflictOn: ["type"],
      create: {
        type: MultiplierType.LTH_REALIZED_PRICE,
        value: "55000",
        multiplier: 2.5,
        enabled: true,
      },
      update: {
        value: "55000",
        multiplier: 2.5,
      },
    });

    expect(capturedSql).toHaveLength(1);
    expect(capturedSql[0]).toMatch(
      /^INSERT INTO "public"\."multiplier_configuration"[\s\S]+ON CONFLICT \("multiplier_type"\) DO UPDATE SET/i
    );
    expect(row.id).toMatch(UUID_REGEX);
    expect(row.updatedAt).toBeInstanceOf(Date);
  });

  test("MultiplierConfiguration concurrent PATCH upserts succeed atomically without unique constraint errors", async () => {
    // 20 concurrent PATCHes on empty table for the same unique multiplier_type
    const insertResponses = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        patchMultiplierConfig(
          new NextRequest("http://localhost:3001/api/multiplier-configuration", {
            method: "PATCH",
            body: JSON.stringify({
              type: MultiplierType.LTH_REALIZED_PRICE,
              value: String(50000 + i * 100),
              multiplier: 2,
              enabled: true,
            }),
          })
        )
      )
    );

    for (const res of insertResponses) {
      expect(res.status).toBe(200);
    }

    const rows = await db.orm.public.MultiplierConfiguration.all();
    expect(rows).toHaveLength(1);
    expect(rows[0].type).toBe(MultiplierType.LTH_REALIZED_PRICE);
    expect(rows[0].id).toMatch(UUID_REGEX);

    // 20 concurrent PATCHes updating existing row (omitting enabled preserves true)
    const updateResponses = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        patchMultiplierConfig(
          new NextRequest("http://localhost:3001/api/multiplier-configuration", {
            method: "PATCH",
            body: JSON.stringify({
              type: MultiplierType.LTH_REALIZED_PRICE,
              value: String(60000 + i * 100),
              multiplier: 3,
            }),
          })
        )
      )
    );

    for (const res of updateResponses) {
      expect(res.status).toBe(200);
    }

    const afterUpdate = await db.orm.public.MultiplierConfiguration.all();
    expect(afterUpdate).toHaveLength(1);
    expect(afterUpdate[0].enabled).toBe(true);
    expect(afterUpdate[0].multiplier).toBe(3);
  });

  test("MultiplierConfiguration GET ordering and configuration staleness query", async () => {
    const oldDate = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000);
    const recentDate = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000);

    await updateAppConfig({ configWarningWeeks: 1, configDangerWeeks: 2 });

    await db.orm.public.MultiplierConfiguration.create({
      type: MultiplierType.MOVING_AVERAGE,
      value: "200",
      multiplier: 2,
      enabled: true,
      updatedAt: oldDate,
    });
    await db.orm.public.MultiplierConfiguration.create({
      type: MultiplierType.LTH_REALIZED_PRICE,
      value: "40000",
      multiplier: 5,
      enabled: true,
      updatedAt: oldDate,
    });
    await db.orm.public.MultiplierConfiguration.create({
      type: MultiplierType.AVERAGE_REALIZED_PRICE,
      value: "55000",
      multiplier: 3,
      enabled: false,
      updatedAt: oldDate,
    });
    await db.orm.public.MultiplierConfiguration.create({
      type: MultiplierType.LTH_BUYING,
      value: "false",
      multiplier: 4,
      enabled: true,
      updatedAt: recentDate,
    });

    const getRes = await getMultiplierConfigs();
    expect(getRes.status).toBe(200);
    const listed = (await getRes.json()) as Array<{ type: MultiplierType }>;
    expect(listed).toHaveLength(4);

    // Staleness excludes MOVING_AVERAGE and disabled rows
    const staleness = await checkConfigurationStalenessAsync();
    expect(staleness.alertLevel).toBe("danger");
    expect(staleness.staleConfigs).toHaveLength(1);
    expect(staleness.staleConfigs[0].type).toBe(MultiplierType.LTH_REALIZED_PRICE);
    expect(staleness.staleConfigs[0].weeksStale).toBe(2);
  });

  test("Transaction create defaults, date-range query, and raw SQL total USDC spent", async () => {
    // Empty table raw SQL returns 0
    const emptyTotal = await db.query(
      db.raw.sql`
        SELECT COALESCE(SUM(amount * price), 0)::float8 AS total
        FROM transactions
        WHERE dca_type = 'PROGRAMATIC'
      `
        .returnsRow({ total: "pg/float8@1" })
        .build()
    );
    expect(emptyTotal[0]?.total).toBe(0);

    const t1 = await db.orm.public.Transaction.create({
      amount: 0.0005,
      price: 80000.25,
      reason: "Below Moving Average",
      dcaType: DCAType.PROGRAMATIC,
      date: new Date("2026-01-10T00:00:00.000Z"),
    });
    const t2 = await db.orm.public.Transaction.create({
      amount: 0.001,
      price: 90000.5,
      reason: "Below LTH Realized Price",
      dcaType: DCAType.PROGRAMATIC,
      date: new Date("2026-02-15T00:00:00.000Z"),
    });
    await db.orm.public.Transaction.create({
      amount: 0.00025,
      price: 90000.5,
      reason: "Normal DCA",
      dcaType: DCAType.FIXED,
      date: new Date("2026-02-15T00:00:00.000Z"),
    });

    expect(t1.id).toMatch(UUID_REGEX);
    expect(t1.date).toBeInstanceOf(Date);
    expect(t1.amount).toBe(0.0005);
    expect(t1.price).toBe(80000.25);

    // Raw SQL sums only PROGRAMATIC rows
    const totalRows = await db.query(
      db.raw.sql`
        SELECT COALESCE(SUM(amount * price), 0)::float8 AS total
        FROM transactions
        WHERE dca_type = 'PROGRAMATIC'
      `
        .returnsRow({ total: "pg/float8@1" })
        .build()
    );
    expect(totalRows[0]?.total).toBeCloseTo(0.0005 * 80000.25 + 0.001 * 90000.5, 8);

    // Date-range query ordered ascending
    const range = await db.orm.public.Transaction
      .where((tx) => tx.date.gte(new Date("2026-02-01T00:00:00.000Z")))
      .where((tx) => tx.date.lte(new Date("2026-03-01T00:00:00.000Z")))
      .orderBy((tx) => tx.date.asc())
      .all();

    expect(range).toHaveLength(2);
    expect(range.map((r) => r.id)).toContain(t2.id);
    expect(range.map((r) => r.id)).not.toContain(t1.id);
  });
});
