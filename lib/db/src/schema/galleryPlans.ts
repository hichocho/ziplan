import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const galleryPlansTable = pgTable("gallery_plans", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  thumbnail: text("thumbnail").notNull(),
  planJson: text("plan_json").notNull(),
  floorType: text("floor_type").default("").notNull(),
  roomCount: integer("room_count").default(0).notNull(),
  bathroomCount: integer("bathroom_count").default(0).notNull(),
  region: text("region").default("").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertGalleryPlanSchema = createInsertSchema(galleryPlansTable).omit({ id: true, createdAt: true });
export type InsertGalleryPlan = z.infer<typeof insertGalleryPlanSchema>;
export type GalleryPlan = typeof galleryPlansTable.$inferSelect;
