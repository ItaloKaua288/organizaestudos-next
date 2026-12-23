import mongoose from "mongoose";
import Subject from "../models/subject.model.js";
import Topic from "../models/topic.model.js";
import WrongQuestion, { MAX_ANSWER, MAX_SOURCE, MAX_STATEMENT, WRONG_REASONS } from "../models/wrongQuestion.model.js";

const isId = (v) => mongoose.isValidObjectId(v);
const MAX_LIST = 1000;

const present = (q) => ({
    id: String(q._id),
    topicId: String(q.topic_id),
    statement: q.statement,
    answer: q.answer ?? "",
    source: q.source ?? "",
    reason: q.reason ?? "",
    resolved: Boolean(q.resolved),
    reviewCount: q.reviewCount ?? 0,
    lastReviewedAt: q.lastReviewedAt ?? null,
    createdAt: q.createdAt,
});

const parseBody = (body) => {
    const statement = typeof body?.statement === "string" ? body.statement.trim() : "";
    const answer = typeof body?.answer === "string" ? body.answer.trim() : "";
    const source = typeof body?.source === "string" ? body.source.trim() : "";

    if (!statement) return { error: "Escreva a questão." };
    if (statement.length > MAX_STATEMENT) return { error: `A questão deve ter no máximo ${MAX_STATEMENT} caracteres.` };
    if (answer.length > MAX_ANSWER) return { error: `A resposta deve ter no máximo ${MAX_ANSWER} caracteres.` };
    if (source.length > MAX_SOURCE) return { error: `A origem deve ter no máximo ${MAX_SOURCE} caracteres.` };

    // Sem o campo, mantém o que já estava salvo.
    const { reason } = body ?? {};
    if (reason !== undefined && !WRONG_REASONS.includes(reason)) return { error: "Motivo inválido." };

    return { data: { statement, answer, source, ...(reason !== undefined ? { reason } : {}) } };
};

// Confere que o assunto existe, é do usuário e não é só um organizador (tem subassuntos).
const ownedTopic = async (topicId, userId) => {
    if (!isId(topicId)) return { error: "Assunto inválido.", status: 400 };

    const topic = await Topic.findById(topicId).select("subject_id").lean();
    if (!topic) return { error: "Assunto não encontrado.", status: 404 };

    const subject = await Subject.findOne({ _id: topic.subject_id, user_id: userId }).select("_id").lean();
    if (!subject) return { error: "Assunto não encontrado.", status: 404 };

    return { topic };
};

export const getWrongQuestions = async (req, res) => {
    try {
        const { topicId } = req.query;

        // Sem assunto: todas as questões do usuário (aba "Questões erradas" do Desempenho).
        if (!topicId) {
            const all = await WrongQuestion.find({ user_id: req.userId }).sort({ createdAt: -1 }).limit(MAX_LIST).lean();
            return res.status(200).json({ success: true, questions: all.map(present) });
        }

        const owned = await ownedTopic(topicId, req.userId);
        if (owned.error) return res.status(owned.status).json({ success: false, message: owned.error });

        const items = await WrongQuestion.find({ user_id: req.userId, topic_id: topicId }).sort({ resolved: 1, createdAt: -1 }).lean();

        res.status(200).json({ success: true, questions: items.map(present) });
    } catch (error) {
        console.log("error in getWrongQuestions ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Quantas questões pendentes cada assunto tem (para os avisos nas revisões).
export const getWrongQuestionCounts = async (req, res) => {
    try {
        const rows = await WrongQuestion.aggregate([
            { $match: { user_id: new mongoose.Types.ObjectId(req.userId), resolved: false } },
            { $group: { _id: "$topic_id", count: { $sum: 1 } } },
        ]);

        res.status(200).json({ success: true, counts: Object.fromEntries(rows.map((row) => [String(row._id), row.count])) });
    } catch (error) {
        console.log("error in getWrongQuestionCounts ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

export const createWrongQuestion = async (req, res) => {
    try {
        const owned = await ownedTopic(req.body?.topic_id, req.userId);
        if (owned.error) return res.status(owned.status).json({ success: false, message: owned.error });

        const parsed = parseBody(req.body);
        if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });

        // Assunto com subassuntos é só organizador: a questão vai em um subassunto.
        if (await Topic.exists({ parent_id: req.body.topic_id })) {
            return res.status(400).json({ success: false, message: "Assuntos com subassuntos não recebem questões. Escolha um subassunto." });
        }

        const created = await WrongQuestion.create({
            user_id: req.userId,
            subject_id: owned.topic.subject_id,
            topic_id: req.body.topic_id,
            ...parsed.data,
        });

        res.status(201).json({ success: true, message: "Questão salva!", question: present(created) });
    } catch (error) {
        console.log("error in createWrongQuestion ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

export const updateWrongQuestion = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isId(id)) return res.status(400).json({ success: false, message: "Invalid id" });

        const parsed = parseBody(req.body);
        if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });

        const updated = await WrongQuestion.findOneAndUpdate(
            { _id: id, user_id: req.userId },
            { $set: { ...parsed.data, ...(typeof req.body?.resolved === "boolean" ? { resolved: req.body.resolved } : {}) } },
            { new: true }
        ).lean();
        if (!updated) return res.status(404).json({ success: false, message: "Questão não encontrada." });

        res.status(200).json({ success: true, message: "Questão atualizada!", question: present(updated) });
    } catch (error) {
        console.log("error in updateWrongQuestion ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Resultado de uma revisão da questão: acertou -> resolvida; errou -> continua (ou volta a ser) pendente.
export const reviewWrongQuestion = async (req, res) => {
    try {
        const { id } = req.params;
        const { correct } = req.body ?? {};
        if (!isId(id)) return res.status(400).json({ success: false, message: "Invalid id" });
        if (typeof correct !== "boolean") return res.status(400).json({ success: false, message: "Informe se você acertou." });

        const updated = await WrongQuestion.findOneAndUpdate(
            { _id: id, user_id: req.userId },
            { $set: { resolved: correct, lastReviewedAt: new Date() }, $inc: { reviewCount: 1 } },
            { new: true }
        ).lean();
        if (!updated) return res.status(404).json({ success: false, message: "Questão não encontrada." });

        res.status(200).json({ success: true, message: correct ? "Boa! Marcada como resolvida." : "Ela volta na próxima revisão.", question: present(updated) });
    } catch (error) {
        console.log("error in reviewWrongQuestion ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

export const deleteWrongQuestion = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isId(id)) return res.status(400).json({ success: false, message: "Invalid id" });

        const removed = await WrongQuestion.findOneAndDelete({ _id: id, user_id: req.userId });
        if (!removed) return res.status(404).json({ success: false, message: "Questão não encontrada." });

        res.status(200).json({ success: true, message: "Questão removida." });
    } catch (error) {
        console.log("error in deleteWrongQuestion ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};
