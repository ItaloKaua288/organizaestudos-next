import mongoose from "mongoose";
import Exam from "../models/exam.model.js";
import Subject from "../models/subject.model.js";
import Topic from "../models/topic.model.js";
import { subjectScope } from "../middleware/profile.js";

const MAX_EXAMS = 200;
const MAX_TEXT = 100000;

const isId = (v) => mongoose.isValidObjectId(v);
const isCount = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

const serverError = (res, where, error) => {
    console.log(`error in ${where} `, error);
    res.status(500).json({ success: false, message: "Server error" });
};

/** Provas das matérias do perfil ativo, sem o texto completo. */
export const getExams = async (req, res) => {
    try {
        const subjects = await Subject.find(subjectScope(req, { active: { $ne: false } })).select("title").lean();
        const exams = await Exam.find({ user_id: req.userId, subject_id: { $in: subjects.map((s) => s._id) } })
            .sort({ updatedAt: -1 })
            .limit(MAX_EXAMS)
            .lean();
        const topics = await Topic.find({ _id: { $in: exams.map((e) => e.topic_id) } }).select("title").lean();

        const subjectTitles = new Map(subjects.map((s) => [String(s._id), s.title]));
        const topicTitles = new Map(topics.map((t) => [String(t._id), t.title]));

        res.status(200).json({
            success: true,
            exams: exams.map((exam) => ({
                id: String(exam._id),
                topicId: String(exam.topic_id),
                topicTitle: topicTitles.get(String(exam.topic_id)) ?? "Assunto removido",
                subjectTitle: subjectTitles.get(String(exam.subject_id)) ?? "",
                // Começo do texto sem o "Questão 01", só para reconhecer a prova na lista.
                preview: exam.text.replace(/^\s*quest[ãa]o\s*\d+\W*/i, "").replace(/\s+/g, " ").slice(0, 140),
                total: exam.total,
                lastCorrect: exam.lastCorrect,
                lastAnswered: exam.lastAnswered,
                lastAt: exam.lastAt,
            })),
        });
    } catch (error) {
        serverError(res, "getExams", error);
    }
};

export const getExam = async (req, res) => {
    try {
        if (!isId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid id" });

        const exam = await Exam.findOne({ _id: req.params.id, user_id: req.userId })
            .select("text topic_id lastCorrect lastAnswered lastAt lastAnswers")
            .lean();
        if (!exam) return res.status(404).json({ success: false, message: "Prova não encontrada." });

        res.status(200).json({
            success: true,
            exam: {
                id: String(exam._id),
                topicId: String(exam.topic_id),
                text: exam.text,
                lastCorrect: exam.lastCorrect,
                lastAnswered: exam.lastAnswered,
                lastAt: exam.lastAt,
                lastAnswers: exam.lastAnswers ?? null,
            },
        });
    } catch (error) {
        serverError(res, "getExam", error);
    }
};

export const saveExam = async (req, res) => {
    try {
        const { topic_id, total } = req.body;
        const text = typeof req.body.text === "string" ? req.body.text.trim() : "";

        if (!isId(topic_id)) return res.status(400).json({ success: false, message: "Escolha o assunto." });
        if (!text || text.length > MAX_TEXT) {
            return res.status(400).json({ success: false, message: "Texto vazio ou grande demais (máximo de 100 mil caracteres)." });
        }
        if (!isCount(total, 1, 1000)) return res.status(400).json({ success: false, message: "Número de questões inválido." });

        const topic = await Topic.findById(topic_id).select("subject_id").lean();
        const owned = topic && await Subject.exists({ _id: topic.subject_id, user_id: req.userId });
        if (!owned) return res.status(404).json({ success: false, message: "Assunto não encontrado." });

        // A mesma prova no mesmo assunto não é salva duas vezes.
        const same = { user_id: req.userId, topic_id, text };
        let exam = await Exam.findOne(same);
        if (!exam) {
            if (await Exam.countDocuments({ user_id: req.userId }) >= MAX_EXAMS) {
                return res.status(400).json({ success: false, message: `Limite de ${MAX_EXAMS} provas salvas. Exclua alguma para salvar outra.` });
            }
            exam = await Exam.create({ ...same, subject_id: topic.subject_id, total });
        }

        res.status(201).json({ success: true, message: "Prova salva.", id: String(exam._id) });
    } catch (error) {
        serverError(res, "saveExam", error);
    }
};

export const saveExamResult = async (req, res) => {
    try {
        const { correct, answered } = req.body;
        if (!isId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid id" });
        if (!isCount(answered, 1, 1000) || !isCount(correct, 0, answered)) {
            return res.status(400).json({ success: false, message: "Resultado inválido." });
        }

        // Respostas marcadas (opcional): guardadas para mostrar as questões resolvidas depois.
        let lastAnswers = null;
        if (Array.isArray(req.body.answers)) {
            if (req.body.answers.length > 1000) return res.status(400).json({ success: false, message: "Respostas inválidas." });
            lastAnswers = [];
            for (const item of req.body.answers) {
                const n = Number(item?.n);
                const marcada = typeof item?.marcada === "string" ? item.marcada.toUpperCase() : "";
                if (!Number.isInteger(n) || n < 1 || !(marcada === "" || /^[A-E]$/.test(marcada))) {
                    return res.status(400).json({ success: false, message: "Respostas inválidas." });
                }
                lastAnswers.push({ n, marcada });
            }
        }

        const exam = await Exam.findOneAndUpdate(
            { _id: req.params.id, user_id: req.userId },
            { lastCorrect: correct, lastAnswered: answered, lastAt: new Date(), ...(lastAnswers ? { lastAnswers } : {}) }
        );
        if (!exam) return res.status(404).json({ success: false, message: "Prova não encontrada." });

        res.status(200).json({ success: true, message: "Resultado salvo." });
    } catch (error) {
        serverError(res, "saveExamResult", error);
    }
};

export const deleteExam = async (req, res) => {
    try {
        if (!isId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid id" });

        const exam = await Exam.findOneAndDelete({ _id: req.params.id, user_id: req.userId });
        if (!exam) return res.status(404).json({ success: false, message: "Prova não encontrada." });

        res.status(200).json({ success: true, message: "Prova excluída." });
    } catch (error) {
        serverError(res, "deleteExam", error);
    }
};
