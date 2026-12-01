import express from 'express';
import { createRepertoire, deleteRepertoire, getRepertoires, updateRepertoire } from '../controllers/repertoire.controller.js';
import { verifyToken } from '../middleware/verifyToken.js';

const router = express.Router();

router.get('/', verifyToken, getRepertoires)
router.post('/', verifyToken, createRepertoire)
router.put('/:id', verifyToken, updateRepertoire)
router.delete('/:id', verifyToken, deleteRepertoire)

export default router;
