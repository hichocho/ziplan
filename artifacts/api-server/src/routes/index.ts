import { Router, type IRouter } from "express";
import healthRouter from "./health";
import extractFloorPlanRouter from "./extractFloorPlan";
import galleryRouter from "./gallery";

const router: IRouter = Router();

router.use(healthRouter);
router.use(extractFloorPlanRouter);
router.use(galleryRouter);

export default router;
