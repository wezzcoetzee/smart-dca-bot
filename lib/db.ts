import "dotenv/config";
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "./prisma/contract.d";
import contractJson from "./prisma/contract.json" with { type: "json" };

export const contract = contractFromJson<Contract>(contractJson);

function createDb() {
  return postgres({
    contract,
    url: process.env.DATABASE_URL,
  });
}

type DbClient = ReturnType<typeof createDb>;

const globalForDb = globalThis as unknown as {
  db: DbClient | undefined;
};

export const db: DbClient = globalForDb.db ?? createDb();

if (process.env.TEST_MODE !== "true") globalForDb.db = db;

export default db;
