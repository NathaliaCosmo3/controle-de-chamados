import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
export const workspaces = sqliteTable("workspaces", {
  owner: text("owner").primaryKey(),
  data: text("data").notNull(),
  revision: integer("revision").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
});
export const bridgeKeys=sqliteTable('bridge_keys',{owner:text('owner').primaryKey(),tokenHash:text('token_hash').notNull().unique()});
export const printerReports=sqliteTable('printer_reports',{key:text('key').primaryKey(),owner:text('owner').notNull(),printerId:text('printer_id').notNull(),payload:text('payload').notNull(),seen:text('seen').notNull()});
