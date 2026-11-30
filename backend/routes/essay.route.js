import express from 'express';
import { createEssay, deleteEssay, getEssays, updateCriteria, updateEssay } from '../controllers/essay.controller.js';
import { verifyToken } from '../middleware/verifyToken.js';

const router = express.Router();

router.get('/', verifyToken, getEssays)
router.post('/', verifyToken, createEssay)
// Antes de "/:id" para "criteria" não ser lido como um id.
router.put('/criteria', verifyToken, updateCriteria)
router.put('/:id', verifyToken, updateEssay)
router.delete('/:id', verifyToken, deleteEssay)

export default router;
