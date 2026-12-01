import express from 'express';
import { createSkeleton, deleteSkeleton, getSkeletons, updateSkeleton } from '../controllers/essaySkeleton.controller.js';
import { verifyToken } from '../middleware/verifyToken.js';

const router = express.Router();

router.get('/', verifyToken, getSkeletons)
router.post('/', verifyToken, createSkeleton)
router.put('/:id', verifyToken, updateSkeleton)
router.delete('/:id', verifyToken, deleteSkeleton)

export default router;
