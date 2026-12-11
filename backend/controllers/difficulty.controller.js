import mongoose from "mongoose";
import { subjectScope } from "../middleware/profile.js";
import Profile from "../models/profile.model.js";
import QuestionLog from "../models/questionLog.model.js";
import Subject from "../models/subject.model.js";
import Topic from "../models/topic.model.js";
import WrongQuestion from "../models/wrongQuestion.model.js";
import { assessDifficulty, DEFAULT_DIFFICULTY_THRESHOLD, DIFFICULTY_MIN_QUESTIONS, parseDifficultyThreshold } from "../utils/difficulty.js";

// Assuntos com sinais de dificuldade no perfil ativo, do mais difícil para o menos difícil.
// Com ?topicId= devolve só aquele assunto (usado no painel do assunto).
export const getDifficulty = async (req, res) => {
    try {
        const profile = req.profileId
            ? await Profile.findOne({ _id: req.profileId, user_id: req.userId }).select("difficultyThreshold").lean()
            : null;
        const threshold = parseDifficultyThreshold(profile?.difficultyThreshold) ?? DEFAULT_DIFFICULTY_THRESHOLD;

        const subjects = await Subject.find(subjectScope(req, { active: { $ne: false } })).select("title color").lean();
        const subjectById = new Map(subjects.map((subject) => [String(subject._id), subject]));

        const topics = await Topic.find({ subject_id: { $in: subjects.map((subject) => subject._id) } })
            .select("title subject_id parent_id priority status reviewLog")
            .lean();

        // Assunto com subassuntos é só uma pasta: a dificuldade fica nos subassuntos.
        const parents = new Set(topics.filter((topic) => topic.parent_id).map((topic) => String(topic.parent_id)));
        let leaves = topics.filter((topic) => !parents.has(String(topic._id)));
        if (typeof req.query.topicId === "string" && req.query.topicId) {
            leaves = leaves.filter((topic) => String(topic._id) === req.query.topicId);
        }

        const topicIds = leaves.map((topic) => topic._id);
        const userId = new mongoose.Types.ObjectId(req.userId);

        const [questionRows, wrongRows] = await Promise.all([
            QuestionLog.aggregate([
                { $match: { user_id: userId, topic_id: { $in: topicIds } } },
                { $group: { _id: "$topic_id", total: { $sum: "$total" }, correct: { $sum: "$correct" } } },
            ]),
            WrongQuestion.aggregate([
                { $match: { user_id: userId, topic_id: { $in: topicIds }, resolved: false } },
                { $group: { _id: "$topic_id", pending: { $sum: 1 } } },
            ]),
        ]);
        const questionsByTopic = new Map(questionRows.map((row) => [String(row._id), row]));
        const wrongByTopic = new Map(wrongRows.map((row) => [String(row._id), row.pending]));

        const result = [];
        for (const topic of leaves) {
            const key = String(topic._id);
            const questions = questionsByTopic.get(key);
            const assessment = assessDifficulty({
                ratings: (topic.reviewLog ?? []).map((entry) => entry.performance),
                answered: questions?.total ?? 0,
                correct: questions?.correct ?? 0,
                wrongPending: wrongByTopic.get(key) ?? 0,
                threshold,
            });
            if (!assessment.level) continue;

            const subject = subjectById.get(String(topic.subject_id));
            result.push({
                topicId: topic._id,
                title: topic.title,
                subjectId: subject?._id,
                subjectTitle: subject?.title ?? "",
                subjectColor: subject?.color ?? "#64748b",
                priority: topic.priority ?? "NORMAL",
                level: assessment.level,
                score: assessment.score,
                reasons: assessment.reasons,
                accuracy: assessment.accuracy,
                answered: questions?.total ?? 0,
                wrongPending: wrongByTopic.get(key) ?? 0,
            });
        }
        result.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "pt-BR"));

        res.status(200).json({ success: true, threshold, minQuestions: DIFFICULTY_MIN_QUESTIONS, topics: result });
    } catch (error) {
        console.log("error in getDifficulty ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};
