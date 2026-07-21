import { Router } from "express";

import { protect } from "../middleware/auth.middleware.js";

import {
  list,
  latest,
  get,
  destroy,
} from "../controllers/report.controller.js";

const router = Router();

router.use(protect);

router.get("/bugs/:bugId/reports", list);
router.get("/bugs/:bugId/reports/latest", latest);

router.get("/reports/:reportId", get);
router.delete("/reports/:reportId", destroy);

export default router;