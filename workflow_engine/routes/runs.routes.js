import { Router } from "express";
import * as runController from "../controllers/run.controller.js";
const router = Router();

router.post("/v1/runs", runController.startWorkflowRun);
router.get("/v1/runs/:id", runController.findWorkflowRun);
router.get("/v1/runs", runController.findAllRuns);
router.get("/health", runController.health);

export default router;