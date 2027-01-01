import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.resolve(__dirname, "../.env") });

import { all } from "@prisma/orm-postgres/orm-client";
import db from "../lib/db";
import { MultiplierType } from "../lib/enums";

async function main() {
  console.log("Seeding database...");

  await seedMultiplierConfiguration();
  await seedAppConfiguration();
}

async function seedMultiplierConfiguration() {
  await db.orm.public.MultiplierConfiguration.where(all()).deleteAll();
  console.log("Cleared existing multiplier configurations");

  const multipliers: Array<{
    type: MultiplierType;
    value: string;
    multiplier: number;
  }> = [
    {
      type: MultiplierType.MOVING_AVERAGE,
      value: "EXTERNALLY_SET",
      multiplier: 2.0,
    },
    {
      type: MultiplierType.LTH_REALIZED_PRICE,
      value: "38599",
      multiplier: 10.0,
    },
    {
      type: MultiplierType.AVERAGE_REALIZED_PRICE,
      value: "56196",
      multiplier: 5.0,
    },
    {
      type: MultiplierType.LTH_BUYING,
      value: "false",
      multiplier: 5.0,
    },
  ];

  for (const multiplier of multipliers) {
    await db.orm.public.MultiplierConfiguration.create({
      type: multiplier.type,
      value: multiplier.value,
      multiplier: multiplier.multiplier,
    });
  }
}

async function seedAppConfiguration() {
  await db.orm.public.AppConfiguration.upsert({
    create: { id: "default" },
    update: {},
  });
  console.log("Ensured default app configuration exists");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.close();
  });
