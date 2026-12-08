import express from 'express';
import { createWrongQuestion, deleteWrongQuestion, getWrongQuestionCounts, getWrongQuestions, reviewWrongQuestion, updateWrongQuestion } from '../controllers/wrongQuestion.controller.js';
import { verifyToken } from '../middleware/verifyToken.js';

const router = express.Router();

router.get('/', verifyToken, getWrongQuestions)
router.get('/counts', verifyToken, getWrongQuestionCounts)
router.post('/', verifyToken, createWrongQuestion)
router.put('/:id', verifyToken, updateWrongQuestion)
router.post('/:id/review', verifyToken, reviewWrongQuestion)
router.delete('/:id', verifyToken, deleteWrongQuestion)

export default router;
