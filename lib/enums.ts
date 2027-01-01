import type { FieldOutputTypes } from "./prisma/contract.d";

export type MultiplierType =
  FieldOutputTypes["public"]["MultiplierConfiguration"]["type"];

export const MultiplierType = {
  MOVING_AVERAGE: "MOVING_AVERAGE",
  LTH_REALIZED_PRICE: "LTH_REALIZED_PRICE",
  AVERAGE_REALIZED_PRICE: "AVERAGE_REALIZED_PRICE",
  LTH_BUYING: "LTH_BUYING",
} as const satisfies Record<MultiplierType, MultiplierType>;

export type DCAType = FieldOutputTypes["public"]["Transaction"]["dcaType"];

export const DCAType = {
  FIXED: "FIXED",
  PROGRAMATIC: "PROGRAMATIC",
} as const satisfies Record<DCAType, DCAType>;
