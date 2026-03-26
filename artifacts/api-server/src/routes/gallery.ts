import { Router, type IRouter } from "express";
import { db, galleryPlansTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";

const router: IRouter = Router();

router.get("/gallery", async (_req, res) => {
  try {
    const plans = await db
      .select({
        id: galleryPlansTable.id,
        title: galleryPlansTable.title,
        thumbnail: galleryPlansTable.thumbnail,
        createdAt: galleryPlansTable.createdAt,
      })
      .from(galleryPlansTable)
      .orderBy(desc(galleryPlansTable.createdAt));
    res.json(plans);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch gallery" });
  }
});

router.get("/gallery/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [plan] = await db
      .select()
      .from(galleryPlansTable)
      .where(eq(galleryPlansTable.id, id));
    if (!plan) {
      res.status(404).json({ error: "Plan not found" });
      return;
    }
    res.json(plan);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch plan" });
  }
});

router.post("/gallery", async (req, res) => {
  try {
    const { title, thumbnail, planJson } = req.body;
    if (!title || !thumbnail || !planJson) {
      res.status(400).json({ error: "title, thumbnail, planJson are required" });
      return;
    }
    const [plan] = await db
      .insert(galleryPlansTable)
      .values({ title, thumbnail, planJson })
      .returning();
    res.status(201).json(plan);
  } catch (err) {
    res.status(500).json({ error: "Failed to save plan" });
  }
});

router.delete("/gallery/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(galleryPlansTable).where(eq(galleryPlansTable.id, id));
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete plan" });
  }
});

export default router;
