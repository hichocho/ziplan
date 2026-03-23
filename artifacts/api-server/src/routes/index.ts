import { Router, type IRouter } from "express";
import healthRouter from "./health";
import extractFloorPlanRouter from "./extractFloorPlan";

const router: IRouter = Router();

router.use(healthRouter);
router.use(extractFloorPlanRouter);

export default router;
