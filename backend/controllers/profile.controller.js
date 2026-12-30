import mongoose from "mongoose";
import CycleHistory from "../models/cycleHistory.model.js";
import Note from "../models/note.model.js";
import Profile from "../models/profile.model.js";
import QuestionLog from "../models/questionLog.model.js";
import WrongQuestion from "../models/wrongQuestion.model.js";
import Exam from "../models/exam.model.js";
import StudyCycle from "../models/studyCycle.model.js";
import Subject from "../models/subject.model.js";
import TimeLine from "../models/timeLine.model.js";
import Topic from "../models/topic.model.js";
import cloudinary from "../utils/cloudinary.js";
import { deleteNotesWithAttachments } from "../utils/noteAttachments.js";
import Deck from "../models/deck.model.js";
import Essay from "../models/essay.model.js";
import Flashcard from "../models/flashcard.model.js";
import { clearProfileCache } from "../middleware/profile.js";
import { parseReviewDailyLimit } from "../utils/reviewLimit.js";
import { DEFAULT_DIFFICULTY_THRESHOLD, parseDifficultyThreshold } from "../utils/difficulty.js";
import { normalizeReviewSpacing, parseCustomIntervals, REVIEW_SPACINGS } from "../utils/reviewSpacing.js";

const MAX_PROFILES = 20;

const cleanName = (value) => String(value ?? "").trim().replace(/\s+/g, " ");

const present = (profile, subjectsCount = 0) => ({
    id: String(profile._id),
    name: profile.name,
    subjectsCount,
    // Dia da prova no formato AAAA-MM-DD (ou null).
    examDate: profile.examDate ? new Date(profile.examDate).toISOString().slice(0, 10) : null,
    // Máximo de revisões por dia (ou null = sem limite).
    reviewDailyLimit: Number.isInteger(profile.reviewDailyLimit) ? profile.reviewDailyLimit : null,
    // Modo de espaçamento da 3ª revisão: curto, padrao ou longo.
    reviewSpacing: normalizeReviewSpacing(profile.reviewSpacing),
    reviewCustomIntervals: parseCustomIntervals(profile.reviewCustomIntervals),
    // Assuntos importantes/críticos voltam em intervalos menores na 3ª revisão.
    reviewPriorityBoost: profile.reviewPriorityBoost !== false,
    // % de acerto abaixo do qual um assunto é sugerido como difícil.
    difficultyThreshold: parseDifficultyThreshold(profile.difficultyThreshold) ?? DEFAULT_DIFFICULTY_THRESHOLD,
});

// Converte "AAAA-MM-DD" (ou vazio/null para limpar) em Date. Rejeita datas inexistentes (ex.: 2026-02-31).
const parseExamDate = (value) => {
    if (value === null || value === "") return { ok: true, date: null };
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return { ok: false };

    const date = new Date(`${value}T12:00:00.000Z`);
    const year = Number(value.slice(0, 4));

    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value || year < 2000 || year > 2100) {
        return { ok: false };
    }
    return { ok: true, date };
};

const countSubjects = async (userId) => {
    const rows = await Subject.aggregate([
        { $match: { user_id: new mongoose.Types.ObjectId(userId) } },
        { $group: { _id: "$profile_id", count: { $sum: 1 } } },
    ]);
    return new Map(rows.map((row) => [String(row._id), row.count]));
};

// Lista os perfis do usuário e informa qual é o ativo (o attachProfile já resolveu isso).
export const getProfiles = async (req, res) => {
    try {
        const [profiles, counts] = await Promise.all([
            Profile.find({ user_id: req.userId }).sort({ createdAt: 1, _id: 1 }).lean(),
            countSubjects(req.userId),
        ]);

        res.status(200).json({
            success: true,
            activeProfileId: String(req.profileId),
            profiles: profiles.map((profile) => present(profile, counts.get(String(profile._id)) ?? 0)),
        });
    } catch (error) {
        console.log("error in getProfiles ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

export const createProfile = async (req, res) => {
    try {
        const name = cleanName(req.body?.name);

        if (!name) return res.status(400).json({ success: false, message: "O nome do perfil é obrigatório." });
        if (name.length > 60) return res.status(400).json({ success: false, message: "O nome do perfil pode ter no máximo 60 caracteres." });

        const total = await Profile.countDocuments({ user_id: req.userId });
        if (total >= MAX_PROFILES) {
            return res.status(400).json({ success: false, message: `Você pode ter no máximo ${MAX_PROFILES} perfis.` });
        }

        const profile = await Profile.create({ user_id: req.userId, name });

        res.status(201).json({ success: true, message: "Perfil criado com sucesso!", profile: present(profile) });
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({ success: false, message: "Já existe um perfil com esse nome." });
        }
        console.log("error in createProfile ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Atualiza o nome, a data da prova e/ou o limite diário de revisões do perfil (envie só o que quer mudar).
export const updateProfile = async (req, res) => {
    try {
        const { id } = req.params;
        const body = req.body ?? {};
        const hasName = body.name !== undefined;
        const hasExamDate = body.examDate !== undefined;
        const hasReviewLimit = body.reviewDailyLimit !== undefined;
        const hasSpacing = body.reviewSpacing !== undefined;
        const hasBoost = body.reviewPriorityBoost !== undefined;
        const hasDifficulty = body.difficultyThreshold !== undefined;

        if (!mongoose.isValidObjectId(id)) return res.status(404).json({ success: false, message: "Perfil não encontrado." });
        if (!hasName && !hasExamDate && !hasReviewLimit && !hasSpacing && !hasBoost && !hasDifficulty) return res.status(400).json({ success: false, message: "Nada para atualizar." });

        let name;
        if (hasName) {
            name = cleanName(body.name);
            if (!name) return res.status(400).json({ success: false, message: "O nome do perfil é obrigatório." });
            if (name.length > 60) return res.status(400).json({ success: false, message: "O nome do perfil pode ter no máximo 60 caracteres." });
        }

        let examDate;
        if (hasExamDate) {
            const parsed = parseExamDate(body.examDate);
            if (!parsed.ok) return res.status(400).json({ success: false, message: "Data da prova inválida." });
            examDate = parsed.date;
        }

        let reviewDailyLimit;
        if (hasReviewLimit) {
            const parsed = parseReviewDailyLimit(body.reviewDailyLimit);
            if (!parsed.ok) return res.status(400).json({ success: false, message: "O limite diário deve ser um número inteiro de 1 a 200." });
            reviewDailyLimit = parsed.limit;
        }

        if (hasDifficulty && parseDifficultyThreshold(body.difficultyThreshold) === null) {
            return res.status(400).json({ success: false, message: "Use um limite de acerto inteiro entre 30% e 90%." });
        }

        if (hasBoost && typeof body.reviewPriorityBoost !== "boolean") {
            return res.status(400).json({ success: false, message: "Valor inválido para a prioridade nas revisões." });
        }

        if (hasSpacing && !REVIEW_SPACINGS.includes(body.reviewSpacing)) {
            return res.status(400).json({ success: false, message: "Modo de espaçamento inválido." });
        }

        let customIntervals;
        if (hasSpacing && body.reviewSpacing === "personalizado") {
            customIntervals = parseCustomIntervals(body.reviewCustomIntervals);
            if (!customIntervals) {
                return res.status(400).json({ success: false, message: "Use dias inteiros de 1 a 60, cada um maior que o anterior." });
            }
        }

        const profile = await Profile.findOne({ _id: id, user_id: req.userId });
        if (!profile) return res.status(404).json({ success: false, message: "Perfil não encontrado." });

        if (hasName) profile.name = name;
        if (hasExamDate) profile.examDate = examDate;
        if (hasReviewLimit) profile.reviewDailyLimit = reviewDailyLimit;
        if (hasBoost) profile.reviewPriorityBoost = body.reviewPriorityBoost;
        if (hasDifficulty) profile.difficultyThreshold = body.difficultyThreshold;
        if (hasSpacing) {
            profile.reviewSpacing = body.reviewSpacing;
            if (customIntervals) profile.reviewCustomIntervals = customIntervals;
        }
        await profile.save();

        if ((hasSpacing || hasBoost || hasDifficulty) && !hasName && !hasExamDate && !hasReviewLimit) {
            return res.status(200).json({ success: true, message: "Configurações das revisões salvas!", profile: present(profile) });
        }

        if (hasReviewLimit && !hasName && !hasExamDate) {
            const limitMessage = reviewDailyLimit
                ? `Limite de ${reviewDailyLimit} ${reviewDailyLimit === 1 ? "revisão" : "revisões"} por dia salvo!`
                : "Limite diário removido.";
            return res.status(200).json({ success: true, message: limitMessage, profile: present(profile) });
        }

        const message = hasName && hasExamDate
            ? "Perfil atualizado com sucesso!"
            : hasName
                ? "Perfil renomeado com sucesso!"
                : examDate ? "Data da prova salva!" : "Data da prova removida.";

        res.status(200).json({ success: true, message, profile: present(profile) });
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({ success: false, message: "Já existe um perfil com esse nome." });
        }
        console.log("error in updateProfile ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Exclui o perfil e TUDO que pertence a ele (matérias, assuntos, anexos, notas, cronograma, questões e ciclo).
export const deleteProfile = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) return res.status(404).json({ success: false, message: "Perfil não encontrado." });

        const profile = await Profile.findOne({ _id: id, user_id: req.userId });
        if (!profile) return res.status(404).json({ success: false, message: "Perfil não encontrado." });

        const total = await Profile.countDocuments({ user_id: req.userId });
        if (total <= 1) {
            return res.status(400).json({ success: false, message: "Você precisa ter pelo menos um perfil." });
        }

        const subjects = await Subject.find({ user_id: req.userId, profile_id: profile._id }).select("_id").lean();
        const subjectIds = subjects.map((subject) => subject._id);

        const topics = await Topic.find({ subject_id: { $in: subjectIds } }).select("attachments").lean();
        for (const topic of topics) {
            if (topic.attachments?.length) {
                await Promise.all(topic.attachments.map((file) => cloudinary.uploader.destroy(file.public_id)));
            }
        }

        // O perfil pode ter vários ciclos: apaga todos e o histórico de cada um.
        const cycles = await StudyCycle.find({ user_id: req.userId, profile_id: profile._id }).select("_id").lean();
        if (cycles.length > 0) {
            const cycleIds = cycles.map((cycle) => cycle._id);
            await CycleHistory.deleteMany({ cycle_id: { $in: cycleIds } });
            await StudyCycle.deleteMany({ _id: { $in: cycleIds } });
        }

        await deleteNotesWithAttachments({ subject_id: { $in: subjectIds } });
        await TimeLine.deleteMany({ subject_id: { $in: subjectIds } });
        await QuestionLog.deleteMany({ subject_id: { $in: subjectIds } });
        await WrongQuestion.deleteMany({ subject_id: { $in: subjectIds } });
        await Exam.deleteMany({ subject_id: { $in: subjectIds } });
        await Topic.deleteMany({ subject_id: { $in: subjectIds } });
        await Subject.deleteMany({ _id: { $in: subjectIds } });
        // Baralhos e cartões de flashcards do perfil.
        const decks = await Deck.find({ user_id: req.userId, profile_id: profile._id }).select("_id").lean();
        await Flashcard.deleteMany({ deck_id: { $in: decks.map((deck) => deck._id) } });
        await Essay.deleteMany({ user_id: req.userId, profile_id: profile._id });
        await Deck.deleteMany({ user_id: req.userId, profile_id: profile._id });
        await profile.deleteOne();
        clearProfileCache(req.userId);

        res.status(200).json({ success: true, message: "Perfil excluído com sucesso." });
    } catch (error) {
        console.log("error in deleteProfile ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

