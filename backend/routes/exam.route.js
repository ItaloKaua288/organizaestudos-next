import express from 'express';
import { deleteExam, getExam, getExams, saveExam, saveExamResult } from '../controllers/exam.controller.js';
import { verifyToken } from '../middleware/verifyToken.js';

const router = express.Router();

router.get('/', verifyToken, getExams)
router.post('/', verifyToken, saveExam)
router.get('/:id', verifyToken, getExam)
router.patch('/:id/result', verifyToken, saveExamResult)
router.delete('/:id', verifyToken, deleteExam)

export default router;
