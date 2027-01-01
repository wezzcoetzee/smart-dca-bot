#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/a4fc10ec12cc6670f466241f8bd0bc131040ff255ca4ac02b10f5a933170a557/contract';
import endContract from '../../snapshots/a4fc10ec12cc6670f466241f8bd0bc131040ff255ca4ac02b10f5a933170a557/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'DCAType',
        members: ['FIXED', 'PROGRAMATIC'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'MultiplierType',
        members: ['MOVING_AVERAGE', 'LTH_REALIZED_PRICE', 'AVERAGE_REALIZED_PRICE', 'LTH_BUYING'],
      }),
      this.createTable({
        schema: 'public',
        table: 'app_configuration',
        columns: [
          col('base_amount_to_purchase', 'float8', {
            notNull: true,
            default: lit(5),
            codecRef: { codecId: 'pg/float8@1' },
          }),
          col('config_danger_weeks', 'int4', {
            notNull: true,
            default: lit(2),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('config_warning_weeks', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('cron_secret', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('discord_enabled', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('discord_webhook_url', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('hyperliquid_key_created_date', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('hyperliquid_private_key', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('hyperliquid_symbol', 'text', {
            notNull: true,
            default: lit('BTC'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('hyperliquid_wallet_address', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'text', {
            notNull: true,
            default: lit('default'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('low_balance_threshold', 'float8', {
            notNull: true,
            default: lit(100),
            codecRef: { codecId: 'pg/float8@1' },
          }),
          col('updated_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'multiplier_configuration',
        columns: [
          col('enabled', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('multiplier', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('multiplier_type', '"MultiplierType"', {
            notNull: true,
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'MultiplierType' } },
          }),
          col('updated_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('value', 'character varying(64)', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 64 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'transactions',
        columns: [
          col('amount', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('date', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('dca_type', '"DCAType"', {
            notNull: true,
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'DCAType' } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('price', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('reason', 'character varying(256)', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 256 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'multiplier_configuration',
        index: 'multiplier_configuration_multiplier_type_idx',
        columns: ['multiplier_type'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'multiplier_configuration',
        index: 'multiplier_configuration_multiplier_type_key',
        columns: ['multiplier_type'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'multiplier_configuration',
        index: 'multiplier_configuration_updated_at_idx',
        columns: ['updated_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'transactions',
        index: 'transactions_date_idx',
        columns: ['date'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'transactions',
        index: 'transactions_dca_type_idx',
        columns: ['dca_type'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
