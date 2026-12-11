import express from "express";
import { getDifficulty } from "../controllers/difficulty.controller.js";
import { verifyToken } from "../middleware/verifyToken.js";

const router = express.Router();

router.get("/", verifyToken, getDifficulty);

export default router;
