import mongoose from "mongoose";
import QuestionLog from "../models/questionLog.model.js";
import Subject from "../models/subject.model.js";
import { subjectScope } from "../middleware/profile.js";
import Topic from "../models/topic.model.js";

const MAX_QUESTIONS = 10000;
const MAX_ENTRIES = 30;
const TREND_WEEKS = 12;
// Série diária usada pelos filtros do gráfico (Hoje, 7 dias, 30 dias, Sempre). "Sempre" vai até 3 anos para a resposta não crescer sem limite.
const DAILY_MAX_DAYS = 365 * 3;
const HOURLY_LOOKBACK_MS = 36 * 60 * 60 * 1000;
const TIMEZONE = "America/Sao_Paulo";

const isId = (v) => mongoose.isValidObjectId(v);

// Subassuntos aparecem como "Assunto › Subassunto" e vêm logo depois do assunto pai.
const TITLE_SEPARATOR = " › ";

const orderHierarchically = (topics) => {
    const ids = new Set(topics.map((t) => String(t._id)));
    const isChild = (t) => t.parent_id && ids.has(String(t.parent_id));
    const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

    const roots = topics.filter((t) => !isChild(t)).sort(byOrder);
    const childrenOf = new Map();
    topics.filter(isChild).forEach((t) => {
        const key = String(t.parent_id);
        childrenOf.set(key, [...(childrenOf.get(key) ?? []), t]);
    });

    return roots.flatMap((root) => [root, ...(childrenOf.get(String(root._id)) ?? []).sort(byOrder)]);
};

const percentOf = (correct, total) => (total > 0 ? Math.round((correct / total) * 1000) / 10 : 0);

/**
 * Valida e normaliza uma lista de { topic_id, total, correct } e confere que todos os
 * assuntos pertencem ao usuário (e a matérias ativas). Retorna { entries } ou { error }.
 * Quando `subjectId` é informado, todos os assuntos precisam ser dessa matéria.
 */
export const parseQuestionEntries = async (rawEntries, userId, subjectId = null) => {
    if (!Array.isArray(rawEntries) || rawEntries.length === 0) {
        return { error: "Informe ao menos um assunto com as questões feitas." };
    }
    if (rawEntries.length > MAX_ENTRIES) {
        return { error: `Informe no máximo ${MAX_ENTRIES} assuntos por vez.` };
    }

    const merged = new Map();

    for (const item of rawEntries) {
        const total = Number(item?.total);
        const correct = Number(item?.correct);

        if (!isId(item?.topic_id)) return { error: "Selecione o assunto de todas as linhas." };
        if (!Number.isInteger(total) || total < 1 || total > MAX_QUESTIONS) {
            return { error: `O número de questões feitas deve ser de 1 a ${MAX_QUESTIONS}.` };
        }
        if (!Number.isInteger(correct) || correct < 0 || correct > total) {
            return { error: "O número de acertos deve ser de 0 até o total de questões feitas." };
        }

        // Mesmo assunto repetido na lista: soma as linhas.
        const key = String(item.topic_id);
        const prev = merged.get(key);
        merged.set(key, { topic_id: key, total: (prev?.total ?? 0) + total, correct: (prev?.correct ?? 0) + correct });
    }

    const topics = await Topic.find({ _id: { $in: [...merged.keys()] } }).select("subject_id").lean();
    if (topics.length !== merged.size) return { error: "Assunto não encontrado." };

    // Assunto com subassuntos é só organizador: as questões devem ser registradas nos subassuntos.
    if (await Topic.exists({ parent_id: { $in: [...merged.keys()] } })) {
        return { error: "Assuntos com subassuntos não recebem questões. Escolha um subassunto." };
    }

    const subjectIds = [...new Set(topics.map((t) => String(t.subject_id)))];
    const subjects = await Subject.find({ _id: { $in: subjectIds }, user_id: userId }).select("active").lean();
    if (subjects.length !== subjectIds.length) return { error: "Assunto não encontrado." };
    if (subjects.some((s) => s.active === false)) {
        return { error: "Matéria desativada. Reative-a para registrar questões." };
    }

    const subjectByTopic = new Map(topics.map((t) => [String(t._id), String(t.subject_id)]));

    if (subjectId && [...subjectByTopic.values()].some((s) => s !== String(subjectId))) {
        return { error: "Os assuntos precisam ser da matéria da sessão." };
    }

    const entries = [...merged.values()].map((entry) => ({
        ...entry,
        subject_id: subjectByTopic.get(entry.topic_id),
    }));

    if (entries.some((e) => e.correct > e.total || e.total > MAX_QUESTIONS)) {
        return { error: `O número de questões por assunto deve ser de no máximo ${MAX_QUESTIONS}.` };
    }

    return { entries };
};

export const createQuestionLogs = async (req, res) => {
    try {
        const { entries: rawEntries } = req.body;

        const parsed = await parseQuestionEntries(rawEntries, req.userId);
        if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });

        // `answeredAt` opcional: usado ao desfazer a remoção de um registro (mantém a data original).
        // Datas inválidas ou no futuro são ignoradas e valem "agora".
        const now = new Date();
        const requested = req.body.answeredAt ? new Date(req.body.answeredAt) : null;
        const answeredAt = requested && !isNaN(requested.getTime()) && requested <= now ? requested : now;

        await QuestionLog.insertMany(parsed.entries.map((entry) => ({
            user_id: req.userId,
            subject_id: entry.subject_id,
            topic_id: entry.topic_id,
            total: entry.total,
            correct: entry.correct,
            answeredAt,
        })));

        res.status(201).json({ success: true, message: "Questões registradas com sucesso!" });
    } catch (error) {
        console.log("error in createQuestionLogs ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

export const getQuestionStats = async (req, res) => {
    try {
        const subjects = await Subject.find(subjectScope(req, { active: { $ne: false } }))
            .select("title color")
            .sort({ createdAt: 1 })
            .lean();
        const subjectIds = subjects.map((s) => s._id);

        const trendSince = new Date(Date.now() - TREND_WEEKS * 7 * 24 * 60 * 60 * 1000);
        const dailySince = new Date(Date.now() - DAILY_MAX_DAYS * 24 * 60 * 60 * 1000);
        const hourlySince = new Date(Date.now() - HOURLY_LOOKBACK_MS);
        const userObjectId = new mongoose.Types.ObjectId(req.userId);

        // "Hoje" no fuso de São Paulo (AAAA-MM-DD). O front usa este valor como âncora dos filtros.
        const today = new Date().toLocaleDateString("en-CA", { timeZone: TIMEZONE });

        const [topics, byTopic, recent, byWeek, byDay, byHour, bySubjectDay, bySubjectHour, byTopicDay] = await Promise.all([
            Topic.find({ subject_id: { $in: subjectIds } }).select("title subject_id order parent_id").sort({ order: 1 }).lean(),
            QuestionLog.aggregate([
                { $match: { user_id: new mongoose.Types.ObjectId(req.userId), subject_id: { $in: subjectIds } } },
                {
                    $group: {
                        _id: "$topic_id",
                        subject_id: { $first: "$subject_id" },
                        total: { $sum: "$total" },
                        correct: { $sum: "$correct" },
                        sessions: { $sum: 1 },
                        lastAnsweredAt: { $max: "$answeredAt" },
                    },
                },
            ]),
            QuestionLog.find({ user_id: req.userId, subject_id: { $in: subjectIds } })
                .sort({ answeredAt: -1 })
                .limit(15)
                .lean(),
            // Evolução: questões e acertos somados por semana (semana começa na segunda, fuso de São Paulo).
            QuestionLog.aggregate([
                {
                    $match: {
                        user_id: new mongoose.Types.ObjectId(req.userId),
                        subject_id: { $in: subjectIds },
                        answeredAt: { $gte: trendSince },
                    },
                },
                {
                    $group: {
                        _id: { $dateTrunc: { date: "$answeredAt", unit: "week", startOfWeek: "monday", timezone: TIMEZONE } },
                        total: { $sum: "$total" },
                        correct: { $sum: "$correct" },
                    },
                },
                { $sort: { _id: 1 } },
            ]),
            // Evolução diária: questões e acertos somados por dia (fuso de São Paulo).
            QuestionLog.aggregate([
                { $match: { user_id: userObjectId, subject_id: { $in: subjectIds }, answeredAt: { $gte: dailySince } } },
                {
                    $group: {
                        _id: { $dateToString: { format: "%Y-%m-%d", date: "$answeredAt", timezone: TIMEZONE } },
                        total: { $sum: "$total" },
                        correct: { $sum: "$correct" },
                    },
                },
                { $sort: { _id: 1 } },
            ]),
            // Hoje, hora a hora: pega as últimas 36h e filtra pelo dia de hoje no fuso de São Paulo.
            QuestionLog.aggregate([
                { $match: { user_id: userObjectId, subject_id: { $in: subjectIds }, answeredAt: { $gte: hourlySince } } },
                {
                    $project: {
                        total: 1,
                        correct: 1,
                        day: { $dateToString: { format: "%Y-%m-%d", date: "$answeredAt", timezone: TIMEZONE } },
                        hour: { $hour: { date: "$answeredAt", timezone: TIMEZONE } },
                    },
                },
                { $match: { day: today } },
                { $group: { _id: "$hour", total: { $sum: "$total" }, correct: { $sum: "$correct" } } },
                { $sort: { _id: 1 } },
            ]),
            // Mesma evolução diária, separada por matéria (o gráfico pode filtrar por uma matéria).
            QuestionLog.aggregate([
                { $match: { user_id: userObjectId, subject_id: { $in: subjectIds }, answeredAt: { $gte: dailySince } } },
                {
                    $group: {
                        _id: {
                            subject: "$subject_id",
                            date: { $dateToString: { format: "%Y-%m-%d", date: "$answeredAt", timezone: TIMEZONE } },
                        },
                        total: { $sum: "$total" },
                        correct: { $sum: "$correct" },
                    },
                },
                { $sort: { "_id.date": 1 } },
            ]),
            // Hoje, hora a hora, por matéria.
            QuestionLog.aggregate([
                { $match: { user_id: userObjectId, subject_id: { $in: subjectIds }, answeredAt: { $gte: hourlySince } } },
                {
                    $project: {
                        subject_id: 1,
                        total: 1,
                        correct: 1,
                        day: { $dateToString: { format: "%Y-%m-%d", date: "$answeredAt", timezone: TIMEZONE } },
                        hour: { $hour: { date: "$answeredAt", timezone: TIMEZONE } },
                    },
                },
                { $match: { day: today } },
                { $group: { _id: { subject: "$subject_id", hour: "$hour" }, total: { $sum: "$total" }, correct: { $sum: "$correct" } } },
                { $sort: { "_id.hour": 1 } },
            ]),
            // Evolução diária por assunto (gráfico de evolução de cada assunto).
            QuestionLog.aggregate([
                { $match: { user_id: userObjectId, subject_id: { $in: subjectIds }, topic_id: { $ne: null }, answeredAt: { $gte: dailySince } } },
                {
                    $group: {
                        _id: {
                            topic: "$topic_id",
                            date: { $dateToString: { format: "%Y-%m-%d", date: "$answeredAt", timezone: TIMEZONE } },
                        },
                        total: { $sum: "$total" },
                        correct: { $sum: "$correct" },
                    },
                },
                { $sort: { "_id.date": 1 } },
            ]),
        ]);

        const topicDaily = byTopicDay.map((row) => ({
            topicId: String(row._id.topic),
            date: row._id.date,
            total: row.total,
            correct: row.correct,
        }));

        const subjectDaily = bySubjectDay.map((row) => ({
            subjectId: String(row._id.subject),
            date: row._id.date,
            total: row.total,
            correct: row.correct,
        }));

        const subjectHourly = bySubjectHour.map((row) => ({
            subjectId: String(row._id.subject),
            hour: row._id.hour,
            total: row.total,
            correct: row.correct,
        }));

        const daily = byDay.map((day) => ({
            date: day._id,
            total: day.total,
            correct: day.correct,
            percent: percentOf(day.correct, day.total),
        }));

        const hourly = byHour.map((hour) => ({
            hour: hour._id,
            total: hour.total,
            correct: hour.correct,
            percent: percentOf(hour.correct, hour.total),
        }));

        const trend = byWeek.map((week) => ({
            weekStart: week._id,
            total: week.total,
            correct: week.correct,
            percent: percentOf(week.correct, week.total),
        }));

        // Assuntos com subassuntos são só organizadores e não entram na lista de assuntos das estatísticas.
        const parentIdSet = new Set(topics.filter((t) => t.parent_id).map((t) => String(t.parent_id)));

        const topicStats = new Map(byTopic.map((row) => [String(row._id), row]));
        const rawTitles = new Map(topics.map((t) => [String(t._id), t.title]));
        const fullTitle = (t) =>
            t.parent_id && rawTitles.has(String(t.parent_id))
                ? `${rawTitles.get(String(t.parent_id))}${TITLE_SEPARATOR}${t.title}`
                : t.title;
        const topicTitles = new Map(topics.map((t) => [String(t._id), fullTitle(t)]));

        const result = subjects.map((subject) => {
            const subjectId = String(subject._id);

            // Total da matéria soma TODOS os registros dela (inclusive de assuntos já apagados).
            const subjectRows = byTopic.filter((row) => String(row.subject_id) === subjectId);
            const total = subjectRows.reduce((sum, row) => sum + row.total, 0);
            const correct = subjectRows.reduce((sum, row) => sum + row.correct, 0);

            const subjectTopics = orderHierarchically(topics.filter((t) => String(t.subject_id) === subjectId))
                .filter((t) => !parentIdSet.has(String(t._id)))
                .map((t) => {
                    const stats = topicStats.get(String(t._id));
                    return {
                        id: String(t._id),
                        title: topicTitles.get(String(t._id)) ?? t.title,
                        total: stats?.total ?? 0,
                        correct: stats?.correct ?? 0,
                        wrong: (stats?.total ?? 0) - (stats?.correct ?? 0),
                        percent: percentOf(stats?.correct ?? 0, stats?.total ?? 0),
                        sessions: stats?.sessions ?? 0,
                        lastAnsweredAt: stats?.lastAnsweredAt ?? null,
                    };
                });

            return {
                id: subjectId,
                title: subject.title,
                color: subject.color,
                total,
                correct,
                wrong: total - correct,
                percent: percentOf(correct, total),
                topics: subjectTopics,
            };
        });

        const overallTotal = result.reduce((sum, s) => sum + s.total, 0);
        const overallCorrect = result.reduce((sum, s) => sum + s.correct, 0);
        const subjectMap = new Map(subjects.map((s) => [String(s._id), s]));

        res.status(200).json({
            success: true,
            overall: {
                total: overallTotal,
                correct: overallCorrect,
                wrong: overallTotal - overallCorrect,
                percent: percentOf(overallCorrect, overallTotal),
            },
            subjects: result,
            trend,
            today,
            daily,
            hourly,
            subjectDaily,
            topicDaily,
            subjectHourly,
            recent: recent.map((log) => ({
                id: String(log._id),
                subjectId: String(log.subject_id),
                subjectTitle: subjectMap.get(String(log.subject_id))?.title ?? "",
                subjectColor: subjectMap.get(String(log.subject_id))?.color ?? "#6b7280",
                topicId: String(log.topic_id),
                topicTitle: topicTitles.get(String(log.topic_id)) ?? "Assunto removido",
                total: log.total,
                correct: log.correct,
                percent: percentOf(log.correct, log.total),
                answeredAt: log.answeredAt,
            })),
        });
    } catch (error) {
        console.log("error in getQuestionStats ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

export const deleteQuestionLog = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isId(id)) return res.status(400).json({ success: false, message: "Invalid id" });

        const log = await QuestionLog.findOneAndDelete({ _id: id, user_id: req.userId });
        if (!log) return res.status(404).json({ success: false, message: "Registro não encontrado." });

        res.status(200).json({ success: true, message: "Registro removido." });
    } catch (error) {
        console.log("error in deleteQuestionLog ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};
