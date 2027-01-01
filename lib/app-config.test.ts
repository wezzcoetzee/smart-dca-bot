import { describe, test, expect, beforeEach, afterEach, mock } from "bun:test";

interface UpsertParams {
  create: Record<string, unknown>;
  update: Record<string, unknown>;
}

const DB_CONFIG = {
  id: "default",
  baseAmountToPurchase: 15,
  hyperliquidSymbol: "ETH",
  lowBalanceThreshold: 200,
  cronSecret: "db-secret",
  discordWebhookUrl: "https://discord.com/webhook",
  discordEnabled: true,
  configWarningWeeks: 2,
  configDangerWeeks: 4,
  hyperliquidPrivateKey: "",
  hyperliquidWalletAddress: "",
  hyperliquidKeyCreatedDate: null,
  updatedAt: new Date(),
};

const mockFirstOrThrow = mock(() => Promise.resolve(DB_CONFIG));
const mockUpsert = mock<(params: UpsertParams) => Promise<object>>(() => Promise.resolve({}));

mock.module("./db", () => ({
  default: {
    orm: {
      public: {
        AppConfiguration: {
          firstOrThrow: mockFirstOrThrow,
          upsert: mockUpsert,
        },
      },
    },
  },
}));

const { getAppConfig, updateAppConfig } = await import("./app-config");

describe("app-config", () => {
  beforeEach(() => {
    mockFirstOrThrow.mockReset();
    mockUpsert.mockReset();
  });

  afterEach(() => {
    mockFirstOrThrow.mockReset();
    mockUpsert.mockReset();
  });

  describe("getAppConfig", () => {
    test("returns config from database", async () => {
      // #given
      mockFirstOrThrow.mockResolvedValueOnce(DB_CONFIG);

      // #when
      const config = await getAppConfig();

      // #then
      expect(config.baseAmountToPurchase).toBe(15);
      expect(config.lowBalanceThreshold).toBe(200);
      expect(config.discordWebhookUrl).toBe("https://discord.com/webhook");
    });

    test("throws when no config row exists", async () => {
      // #given
      mockFirstOrThrow.mockRejectedValueOnce(new Error("No AppConfiguration found"));

      // #when / #then
      expect(getAppConfig()).rejects.toThrow("No AppConfiguration found");
    });
  });

  describe("updateAppConfig", () => {
    test("creates new config when none exists", async () => {
      // #given
      let capturedData = null as UpsertParams | null;
      mockUpsert.mockImplementationOnce((params: UpsertParams) => {
        capturedData = params;
        return Promise.resolve({});
      });

      // #when
      await updateAppConfig({
        baseAmountToPurchase: 20,
        lowBalanceThreshold: 150,
      });

      // #then
      expect(capturedData!.create.id).toBe("default");
      expect(capturedData!.create.baseAmountToPurchase).toBe(20);
      expect(capturedData!.create.lowBalanceThreshold).toBe(150);
    });

    test("updates existing config", async () => {
      // #given
      let capturedData = null as UpsertParams | null;
      mockUpsert.mockImplementationOnce((params: UpsertParams) => {
        capturedData = params;
        return Promise.resolve({});
      });

      // #when
      await updateAppConfig({
        hyperliquidSymbol: "ETH",
        baseAmountToPurchase: 30,
      });

      // #then
      expect(capturedData!.update.hyperliquidSymbol).toBe("ETH");
      expect(capturedData!.update.baseAmountToPurchase).toBe(30);
    });

    test("only updates provided fields", async () => {
      // #given
      let capturedData = null as UpsertParams | null;
      mockUpsert.mockImplementationOnce((params: UpsertParams) => {
        capturedData = params;
        return Promise.resolve({});
      });

      // #when
      await updateAppConfig({
        lowBalanceThreshold: 50,
      });

      // #then
      expect(capturedData!.update.lowBalanceThreshold).toBe(50);
      expect(capturedData!.update.baseAmountToPurchase).toBeUndefined();
      expect(capturedData!.update.hyperliquidSymbol).toBeUndefined();
    });

    test("spreads config into create block", async () => {
      // #given
      let capturedData = null as UpsertParams | null;
      mockUpsert.mockImplementationOnce((params: UpsertParams) => {
        capturedData = params;
        return Promise.resolve({});
      });

      // #when
      await updateAppConfig({});

      // #then
      expect(capturedData!.create.id).toBe("default");
    });
  });
});
