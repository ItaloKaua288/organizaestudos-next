import mongoose from "mongoose";
import StudyCycle, { normalizeCycleName } from "../models/studyCycle.model.js";
import CycleHistory from "../models/cycleHistory.model.js";
import Subject from "../models/subject.model.js";
import QuestionLog from "../models/questionLog.model.js";
import Topic from "../models/topic.model.js";
import { subjectScope } from "../middleware/profile.js";
import { parseQuestionEntries } from "./questionLog.controller.js";
import { getTodayBR } from "../utils/date.js";

/*
 * REGRAS DO CICLO DE ESTUDOS
 * - A ordem de `sessions` é a ordem oficial; o ciclo é uma fila circular.
 * - A posição atual (`currentSessionId`) só muda quando o estudante conclui/pula uma sessão
 *   (ou edita/reinicia o ciclo). Passagem de dias NUNCA altera nada.
 * - Concluir: marca CONCLUIDA, conta no total, grava no histórico e avança.
 * - Pular: marca PULADA (não conta como concluída nem no percentual), grava no histórico e avança.
 * - Iniciar: PENDENTE -> EM_ANDAMENTO. Cancelar: EM_ANDAMENTO -> PENDENTE (nada é contabilizado).
 *   Sair no meio de uma sessão preserva o estado EM_ANDAMENTO até concluir, pular ou cancelar.
 * - Ao terminar a última sessão da volta, nasce uma nova volta (lap + 1) com tudo PENDENTE.
 * - Editar: preserva o status das sessões existentes (por id) e a posição atual quando possível.
 *   Trocar a matéria de uma sessão em andamento a cancela.
 * - Reiniciar volta: lap + 1, tudo PENDENTE, volta para a primeira sessão (histórico preservado).
 * - Matérias desativadas/removidas: suas sessões ficam fora do percentual e são ignoradas ao avançar.
 * - Questões: ao concluir, o corpo pode trazer `questions: [{ topic_id, total, correct }]` (assuntos da
 *   matéria da sessão). Elas viram registros de QuestionLog, base do % de acerto por assunto/matéria.
 *   Tudo é validado ANTES de avançar o ciclo, e só é gravado se a sessão foi contabilizada agora.
 * - Assunto: ao concluir, o corpo também pode trazer `topic_id` (o assunto pendente mostrado na sessão).
 *   Se ele for da matéria da sessão, não for organizador (com subassuntos) e ainda não estiver
 *   concluído, vira CONCLUIDO e agenda as revisões (mesma regra de PUT /topics/:id). Pular não conclui.
 * - Revisão: uma sessão especial (`kind: "REVISAO"`, sem matéria) que funciona como qualquer outra no
 *   ciclo (ordem, duração, concluir/pular), mas que na tela mostra as revisões do dia. Nunca fica
 *   inativa, não registra questões e não conclui assunto. O front a envia como `subject_id: "__revisao__"`.
 * - Idempotência: concluir/pular exigem { sessionId, lap } da sessão atual. Um clique duplicado
 *   encontra outra sessão como atual e vira no-op (409 com o estado atual). Além disso há
 *   optimisticConcurrency no ciclo e índice único no histórico (ciclo + volta + sessão).
 */

const OPEN_STATUS = ["PENDENTE", "EM_ANDAMENTO"];
const MAX_SESSIONS = 50;

const isId = (v) => mongoose.isValidObjectId(v);

// Id "virtual" usado pelo front para a sessão de revisão (ela não tem matéria no banco).
const REVIEW_ID = "__revisao__";
const REVIEW_SUBJECT = { title: "Revisão", color: "#8b5cf6" };

const isReviewSession = (session) => session?.kind === "REVISAO";

const MAX_CYCLES = 20;

// Cada perfil tem os próprios ciclos e só enxerga as matérias do próprio perfil.
const cycleScope = (req) => ({ user_id: req.userId, profile_id: req.profileId });

// Ciclo ATIVO da requisição: o do header `x-cycle-id` (se for deste usuário e deste perfil); caso
// contrário, o primeiro ciclo do perfil. Null quando o perfil ainda não tem nenhum ciclo.
const resolveCycle = async (req) => {
    const requested = req.headers["x-cycle-id"];
    if (typeof requested === "string" && isId(requested)) {
        const found = await StudyCycle.findOne({ _id: requested, ...cycleScope(req) });
        if (found) return found;
    }
    return StudyCycle.findOne(cycleScope(req)).sort({ createdAt: 1, _id: 1 });
};

const cleanName = (value) => String(value ?? "").trim().replace(/\s+/g, " ");

// "Ciclo 1", "Ciclo 2"... o primeiro nome ainda livre no perfil.
const nextDefaultName = async (req) => {
    const rows = await StudyCycle.find(cycleScope(req)).select("nameKey").lean();
    const used = new Set(rows.map((row) => row.nameKey));
    let n = rows.length + 1;
    while (used.has(normalizeCycleName(`Ciclo ${n}`))) n += 1;
    return `Ciclo ${n}`;
};

const loadSubjectMap = async (req) => {
    const subjects = await Subject.find(subjectScope(req)).select("title color active").lean();
    return new Map(subjects.map((s) => [String(s._id), s]));
};

const isUsable = (session, subjectMap) => {
    if (isReviewSession(session)) return true;
    const subject = subjectMap.get(String(session.subject_id));
    return !!subject && subject.active !== false;
};

const startNewLap = (cycle, firstSession) => {
    cycle.lap += 1;
    cycle.sessions.forEach((s) => {
        s.status = "PENDENTE";
        s.startedAt = null;
    });
    cycle.currentSessionId = firstSession ? firstSession._id : null;
};

// Garante que a posição atual aponte para uma sessão válida e pendente.
const resolvePointer = (cycle, subjectMap) => {
    const usable = cycle.sessions.filter((s) => isUsable(s, subjectMap));

    if (usable.length === 0) {
        cycle.currentSessionId = null;
        return;
    }

    const current = usable.find((s) => String(s._id) === String(cycle.currentSessionId));
    if (current && OPEN_STATUS.includes(current.status)) return;

    const next = usable.find((s) => OPEN_STATUS.includes(s.status));
    if (next) {
        cycle.currentSessionId = next._id;
        return;
    }

    // Todas finalizadas: a última sessão leva à primeira da próxima volta.
    startNewLap(cycle, usable[0]);
};

const buildView = async (cycle, subjectMap) => {
    const sessions = cycle.sessions.map((s) => {
        if (isReviewSession(s)) {
            return {
                id: String(s._id),
                kind: "REVISAO",
                subject: { id: REVIEW_ID, ...REVIEW_SUBJECT },
                duration: s.duration,
                status: s.status,
                startedAt: s.startedAt,
                inactive: false,
                removed: false,
            };
        }

        const subject = subjectMap.get(String(s.subject_id));
        return {
            id: String(s._id),
            kind: "MATERIA",
            subject: {
                id: String(s.subject_id),
                title: subject ? subject.title : "Matéria removida",
                color: subject ? subject.color : "#6b7280",
            },
            duration: s.duration,
            status: s.status,
            startedAt: s.startedAt,
            inactive: !subject || subject.active === false,
            removed: !subject,
        };
    });

    const counted = sessions.filter((s) => !s.inactive);
    const completed = counted.filter((s) => s.status === "CONCLUIDA").length;
    const skipped = counted.filter((s) => s.status === "PULADA").length;

    const history = await CycleHistory.find({ cycle_id: cycle._id })
        .sort({ finishedAt: -1 })
        .limit(20)
        .lean();

    // Última sessão finalizada que ainda pode ser desfeita (mesma volta ou a volta anterior, se a nova ainda está zerada).
    const latest = history[0];
    const canUndo = !!latest
        && cycle.sessions.some((s) => String(s._id) === String(latest.session_id))
        && (latest.lap === cycle.lap || latest.lap === cycle.lap - 1);

    return {
        id: String(cycle._id),
        name: cycle.name || "Ciclo",
        lastFinished: canUndo ? { subjectTitle: latest.subject_title, status: latest.status } : null,
        lap: cycle.lap,
        sessionsPerDay: cycle.sessionsPerDay ?? 0,
        totalCompleted: cycle.totalCompleted,
        currentSessionId: cycle.currentSessionId ? String(cycle.currentSessionId) : null,
        sessions,
        progress: {
            completed,
            skipped,
            total: counted.length,
            percent: counted.length ? Math.round((completed / counted.length) * 100) : 0,
        },
        history: history.map((h) => ({
            id: String(h._id),
            subjectTitle: h.subject_title,
            subjectColor: h.subject_color,
            lap: h.lap,
            duration: h.duration,
            status: h.status,
            finishedAt: h.finishedAt,
        })),
    };
};

const respond = async (res, status, cycle, subjectMap, extra = {}) => {
    const view = await buildView(cycle, subjectMap);
    return res.status(status).json({ success: true, cycle: view, ...extra });
};

const handleError = (res, error, label) => {
    if (error?.name === "VersionError") {
        return res.status(409).json({ success: false, conflict: true, message: "O ciclo foi atualizado em outro lugar. Atualize a página." });
    }
    console.log(`error in ${label} `, error);
    return res.status(500).json({ success: false, message: "Server error" });
};

// Carrega o ciclo + matérias e normaliza a posição. Responde 404 quando não existe.
const loadCycle = async (req, res) => {
    const cycle = await resolveCycle(req);
    if (!cycle) {
        res.status(404).json({ success: false, message: "Você ainda não criou um ciclo de estudos." });
        return null;
    }
    const subjectMap = await loadSubjectMap(req);
    resolvePointer(cycle, subjectMap);
    return { cycle, subjectMap };
};

export const getCycle = async (req, res) => {
    try {
        const cycle = await resolveCycle(req);
        if (!cycle) return res.status(200).json({ success: true, cycle: null });

        const subjectMap = await loadSubjectMap(req);
        resolvePointer(cycle, subjectMap);

        // Só persiste se a normalização mudou algo (ex.: matéria desativada). Falha de concorrência é inofensiva aqui.
        if (cycle.isModified()) {
            try { await cycle.save(); } catch (e) { if (e?.name !== "VersionError") throw e; }
        }

        return await respond(res, 200, cycle, subjectMap);
    } catch (error) {
        return handleError(res, error, "getCycle");
    }
};

export const saveCycle = async (req, res) => {
    try {
        const { sessions, sessionsPerDay } = req.body;

        // Opcional: se não vier (ex.: ao reordenar), mantém o valor atual. 0 = sem divisão por dia.
        if (sessionsPerDay !== undefined && (!Number.isInteger(sessionsPerDay) || sessionsPerDay < 0 || sessionsPerDay > 50)) {
            return res.status(400).json({ success: false, message: "Matérias por dia deve ser um número inteiro de 0 a 50." });
        }

        if (!Array.isArray(sessions) || sessions.length === 0 || sessions.length > MAX_SESSIONS) {
            return res.status(400).json({ success: false, message: `O ciclo precisa ter de 1 a ${MAX_SESSIONS} sessões.` });
        }

        const subjectMap = await loadSubjectMap(req);
        let cycle = await resolveCycle(req);
        const existing = new Map((cycle?.sessions ?? []).map((s) => [String(s._id), s]));
        const seenIds = new Set();
        const next = [];

        for (const item of sessions) {
            const duration = Number(item?.duration);
            if (!Number.isInteger(duration) || duration < 1 || duration > 720) {
                return res.status(400).json({ success: false, message: "A duração de cada sessão deve ser de 1 a 720 minutos." });
            }
            const isReview = item?.kind === "REVISAO" || item?.subject_id === REVIEW_ID;
            if (!isReview && !isId(item?.subject_id)) {
                return res.status(400).json({ success: false, message: "Selecione a matéria de todas as sessões." });
            }

            const old = item.id && existing.has(String(item.id)) ? existing.get(String(item.id)) : null;

            if (isReview) {
                // Sessão de revisão: sem matéria. Se já existia como revisão, preserva status e início.
                const oldReview = old && isReviewSession(old) ? old : null;
                if (old) {
                    if (seenIds.has(String(old._id))) {
                        return res.status(400).json({ success: false, message: "Sessão duplicada na requisição." });
                    }
                    seenIds.add(String(old._id));
                }
                next.push({
                    _id: oldReview ? oldReview._id : new mongoose.Types.ObjectId(),
                    kind: "REVISAO",
                    duration,
                    status: oldReview ? oldReview.status : "PENDENTE",
                    startedAt: oldReview ? oldReview.startedAt : null,
                });
                continue;
            }

            const subjectId = String(item.subject_id);
            const subject = subjectMap.get(subjectId);

            if (old) {
                if (seenIds.has(String(old._id))) {
                    return res.status(400).json({ success: false, message: "Sessão duplicada na requisição." });
                }
                seenIds.add(String(old._id));
                // Sessão cuja matéria foi removida e que não foi alterada: descarta em silêncio.
                if (!subject && !isReviewSession(old) && String(old.subject_id) === subjectId) continue;
            }

            if (!subject) return res.status(404).json({ success: false, message: "Matéria não encontrada." });

            // Uma sessão que era de revisão e virou matéria conta como troca (volta para PENDENTE).
            const subjectChanged = !old || isReviewSession(old) || String(old.subject_id) !== subjectId;
            if (subjectChanged && subject.active === false) {
                return res.status(403).json({ success: false, message: `A matéria "${subject.title}" está desativada. Reative-a para usá-la no ciclo.` });
            }

            next.push({
                _id: old ? old._id : new mongoose.Types.ObjectId(),
                kind: "MATERIA",
                subject_id: subject._id,
                duration,
                // Trocar a matéria de uma sessão em andamento a cancela.
                status: old && !(subjectChanged && old.status === "EM_ANDAMENTO") ? old.status : "PENDENTE",
                startedAt: old && !(subjectChanged && old.status === "EM_ANDAMENTO") ? old.startedAt : null,
            });
        }

        if (next.length === 0) {
            return res.status(400).json({ success: false, message: "O ciclo precisa ter pelo menos uma sessão." });
        }

        if (!cycle) {
            // Perfil sem nenhum ciclo ainda: cria o primeiro (com o nome enviado ou "Ciclo 1").
            const name = cleanName(req.body?.name) || await nextDefaultName(req);
            cycle = new StudyCycle({ user_id: req.userId, profile_id: req.profileId, name, sessions: next, lap: 1, totalCompleted: 0, sessionsPerDay: sessionsPerDay ?? 0 });
            cycle.currentSessionId = next[0]._id;
        } else {
            cycle.sessions = next;
            if (sessionsPerDay !== undefined) cycle.sessionsPerDay = sessionsPerDay;
        }

        resolvePointer(cycle, subjectMap);
        const created = cycle.isNew;
        await cycle.save();

        return await respond(res, created ? 201 : 200, cycle, subjectMap);
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({ success: false, conflict: true, message: "O ciclo já existe. Atualize a página." });
        }
        return handleError(res, error, "saveCycle");
    }
};

// Exclui o ciclo ativo (ou o indicado em /:id) e o histórico dele. Os outros ciclos do perfil ficam intactos.
export const deleteCycle = async (req, res) => {
    try {
        let target;
        if (req.params?.id !== undefined) {
            target = isId(req.params.id) ? await StudyCycle.findOne({ _id: req.params.id, ...cycleScope(req) }) : null;
        } else {
            target = await resolveCycle(req);
        }
        if (!target) return res.status(404).json({ success: false, message: "Ciclo não encontrado." });

        const cycle = await StudyCycle.findOneAndDelete({ _id: target._id });
        if (!cycle) return res.status(404).json({ success: false, message: "Ciclo não encontrado." });

        await CycleHistory.deleteMany({ cycle_id: cycle._id });
        return res.status(200).json({ success: true, message: "Ciclo excluído com sucesso." });
    } catch (error) {
        return handleError(res, error, "deleteCycle");
    }
};

// Valida que a requisição se refere à sessão atual da volta atual (proteção contra duplo clique).
const isStale = (cycle, { sessionId, lap }) => {
    if (!isId(sessionId)) return true;
    if (String(cycle.currentSessionId) !== String(sessionId)) return true;
    return lap !== undefined && Number(lap) !== cycle.lap;
};

const staleResponse = (res, cycle, subjectMap) =>
    respond(res, 409, cycle, subjectMap, {
        stale: true,
        message: "Essa sessão já foi atualizada. Mostrando a posição atual do ciclo.",
    }).catch(() => null);

export const startSession = async (req, res) => {
    try {
        const loaded = await loadCycle(req, res);
        if (!loaded) return;
        const { cycle, subjectMap } = loaded;

        if (isStale(cycle, req.body)) return await staleResponse(res, cycle, subjectMap);

        const session = cycle.sessions.id(cycle.currentSessionId);
        if (session.status === "PENDENTE") {
            session.status = "EM_ANDAMENTO";
            session.startedAt = new Date();
        }

        await cycle.save();
        return await respond(res, 200, cycle, subjectMap, { message: "Sessão iniciada." });
    } catch (error) {
        return handleError(res, error, "startSession");
    }
};

export const cancelSession = async (req, res) => {
    try {
        const loaded = await loadCycle(req, res);
        if (!loaded) return;
        const { cycle, subjectMap } = loaded;

        if (isStale(cycle, req.body)) return await staleResponse(res, cycle, subjectMap);

        const session = cycle.sessions.id(cycle.currentSessionId);
        if (session.status === "EM_ANDAMENTO") {
            session.status = "PENDENTE";
            session.startedAt = null;
        }

        await cycle.save();
        return await respond(res, 200, cycle, subjectMap, { message: "Sessão cancelada. Nada foi contabilizado." });
    } catch (error) {
        return handleError(res, error, "cancelSession");
    }
};

const DAY_MS = 24 * 60 * 60 * 1000;

// Marca o assunto da sessão como CONCLUIDO e agenda as revisões (24h, 7 dias e 30 dias),
// seguindo a mesma regra de updateTopic. Nunca lança: uma falha aqui não pode desfazer a sessão
// já contabilizada. Retorna {id, title, prevStatus} do assunto concluído ou null quando nada foi alterado.
const concludeSessionTopic = async (topicId, subjectId) => {
    if (!isId(topicId)) return null;

    try {
        const topic = await Topic.findOne({ _id: topicId, subject_id: subjectId });
        if (!topic || topic.status === "CONCLUIDO") return null;

        // Assunto com subassuntos é só organizador: não tem status nem revisões próprias.
        if (await Topic.exists({ parent_id: topic._id })) return null;

        const prevStatus = topic.status;

        const today = getTodayBR();
        topic.status = "CONCLUIDO";
        topic.review1 = new Date(today.getTime() + 1 * DAY_MS);
        topic.review2 = new Date(today.getTime() + 7 * DAY_MS);
        topic.review3 = new Date(today.getTime() + 30 * DAY_MS);
        topic.review1_concluded = false;
        topic.review2_concluded = false;
        topic.review3_concluded = false;
        topic.review3_interval = 30;
        topic.reviewLog = [];
        await topic.save();

        return { id: topic._id, title: topic.title, prevStatus };
    } catch (e) {
        console.log("error in concludeSessionTopic ", e);
        return null;
    }
};

const finishSession = (status, successMessage, label) => async (req, res) => {
    try {
        const loaded = await loadCycle(req, res);
        if (!loaded) return;
        const { cycle, subjectMap } = loaded;

        if (isStale(cycle, req.body)) return await staleResponse(res, cycle, subjectMap);

        const lap = cycle.lap;
        const session = cycle.sessions.id(cycle.currentSessionId);
        const isReview = isReviewSession(session);
        const subject = isReview ? REVIEW_SUBJECT : subjectMap.get(String(session.subject_id));
        const finishedAt = new Date();
        const startedAt = session.startedAt; // capturado antes: uma nova volta zera startedAt
        let concludedTopic = null;

        // Questões feitas na sessão (opcional, só ao concluir). Validadas antes de mexer no ciclo.
        let questionEntries = [];
        const rawQuestions = req.body?.questions;
        if (!isReview && status === "CONCLUIDA" && Array.isArray(rawQuestions) && rawQuestions.length > 0) {
            const parsed = await parseQuestionEntries(rawQuestions, req.userId, session.subject_id);
            if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });
            questionEntries = parsed.entries;
        }

        session.status = status;
        if (status === "CONCLUIDA") cycle.totalCompleted += 1;

        resolvePointer(cycle, subjectMap); // avança (ou abre nova volta após a última sessão)

        // O save com controle de versão é a trava principal: se outro clique já avançou, lança VersionError.
        await cycle.save();

        try {
            await CycleHistory.create({
                user_id: req.userId,
                cycle_id: cycle._id,
                session_id: session._id,
                subject_id: isReview ? undefined : session.subject_id,
                subject_title: subject?.title ?? "",
                subject_color: subject?.color ?? "#000000",
                lap,
                duration: session.duration,
                status,
                startedAt,
                finishedAt,
            });

            if (questionEntries.length > 0) {
                await QuestionLog.insertMany(questionEntries.map((entry) => ({
                    user_id: req.userId,
                    subject_id: entry.subject_id,
                    topic_id: entry.topic_id,
                    total: entry.total,
                    correct: entry.correct,
                    cycle_id: cycle._id,
                    session_id: session._id,
                    lap,
                    answeredAt: finishedAt,
                })));
            }

            // Só chega aqui se a sessão foi contabilizada agora (duplicata cai no catch abaixo).
            if (status === "CONCLUIDA" && !isReview) {
                concludedTopic = await concludeSessionTopic(req.body?.topic_id, session.subject_id);
                if (concludedTopic) {
                    await CycleHistory.updateOne(
                        { cycle_id: cycle._id, lap, session_id: session._id },
                        { $set: { topic_id: concludedTopic.id, topicPrevStatus: concludedTopic.prevStatus } },
                    );
                }
            }
        } catch (e) {
            if (e?.code !== 11000) throw e; // já registrada nesta volta (as questões não são gravadas de novo)
        }

        const message = concludedTopic
            ? `${successMessage} Assunto "${concludedTopic.title}" marcado como concluído.`
            : successMessage;

        return await respond(res, 200, cycle, subjectMap, { message, topicConcluded: concludedTopic !== null });
    } catch (error) {
        if (error?.name === "VersionError") {
            // Outro clique/aba já avançou o ciclo: devolve a posição atual sem contabilizar de novo.
            const fresh = await resolveCycle(req);
            if (fresh) {
                const subjectMap = await loadSubjectMap(req);
                return await staleResponse(res, fresh, subjectMap);
            }
        }
        return handleError(res, error, label);
    }
};

// Desfaz a última sessão concluída/pulada: volta a ser a sessão atual e reverte o que ela registrou.
export const undoLastSession = async (req, res) => {
    try {
        const loaded = await loadCycle(req, res);
        if (!loaded) return;
        const { cycle, subjectMap } = loaded;

        const latest = await CycleHistory.findOne({ cycle_id: cycle._id }).sort({ finishedAt: -1, _id: -1 });
        const session = latest ? cycle.sessions.id(latest.session_id) : null;
        const sameLap = latest && latest.lap === cycle.lap;
        const previousLap = latest && latest.lap === cycle.lap - 1;

        if (!latest || !session || (!sameLap && !previousLap)) {
            return res.status(409).json({ success: false, message: "Não há uma sessão recente para desfazer." });
        }

        if (previousLap) {
            // A conclusão abriu uma nova volta: volta para a anterior com os estados que ela tinha.
            const lapHistory = await CycleHistory.find({ cycle_id: cycle._id, lap: latest.lap }).lean();
            const statusBySession = new Map(lapHistory.map((h) => [String(h.session_id), h.status]));
            cycle.lap = latest.lap;
            cycle.sessions.forEach((s) => {
                s.status = statusBySession.get(String(s._id)) ?? "PENDENTE";
                s.startedAt = null;
            });
        }

        session.status = "PENDENTE";
        session.startedAt = null;
        cycle.currentSessionId = session._id;
        if (latest.status === "CONCLUIDA") cycle.totalCompleted = Math.max(0, cycle.totalCompleted - 1);

        // Trava de versão: se outra aba mexeu no ciclo, lança VersionError antes de apagar qualquer coisa.
        await cycle.save();

        await CycleHistory.deleteOne({ _id: latest._id });
        await QuestionLog.deleteMany({ user_id: req.userId, cycle_id: cycle._id, session_id: session._id, lap: latest.lap });

        // Reverte o assunto concluído por essa sessão, desde que ele ainda não tenha sido revisado.
        let topicReverted = false;
        if (latest.topic_id) {
            const topic = await Topic.findById(latest.topic_id);
            const untouched = topic && topic.status === "CONCLUIDO"
                && !topic.review1_concluded && !topic.review2_concluded && !topic.review3_concluded
                && (topic.reviewLog?.length ?? 0) === 0;
            if (untouched) {
                topic.status = latest.topicPrevStatus || "PENDENTE";
                topic.review1 = null;
                topic.review2 = null;
                topic.review3 = null;
                topic.review3_interval = 30;
                await topic.save();
                topicReverted = true;
            }
        }

        const message = topicReverted
            ? "Sessão desfeita. O assunto voltou ao status anterior."
            : "Sessão desfeita.";
        return await respond(res, 200, cycle, subjectMap, { message, topicReverted });
    } catch (error) {
        return handleError(res, error, "undoLastSession");
    }
};

export const completeSession = finishSession("CONCLUIDA", "Sessão concluída!", "completeSession");
export const skipSession = finishSession("PULADA", "Sessão pulada.", "skipSession");

export const restartLap = async (req, res) => {
    try {
        const loaded = await loadCycle(req, res);
        if (!loaded) return;
        const { cycle, subjectMap } = loaded;

        const first = cycle.sessions.find((s) => isUsable(s, subjectMap));
        startNewLap(cycle, first);

        await cycle.save();
        return await respond(res, 200, cycle, subjectMap, { message: "Volta reiniciada." });
    } catch (error) {
        return handleError(res, error, "restartLap");
    }
};


// ---------------------------------------------------------------------------
// Perfis de ciclo: vários ciclos por perfil de estudo, com troca rápida entre eles.
// ---------------------------------------------------------------------------

const presentSummary = (cycle) => ({
    id: String(cycle._id),
    name: cycle.name || "Ciclo",
    sessionsCount: cycle.sessions?.length ?? 0,
    lap: cycle.lap,
});

// Lista os ciclos do perfil ativo e informa qual é o ativo.
export const listCycles = async (req, res) => {
    try {
        const [cycles, active] = await Promise.all([
            StudyCycle.find(cycleScope(req)).sort({ createdAt: 1, _id: 1 }).select("name sessions lap").lean(),
            resolveCycle(req),
        ]);

        return res.status(200).json({
            success: true,
            activeCycleId: active ? String(active._id) : null,
            cycles: cycles.map(presentSummary),
        });
    } catch (error) {
        return handleError(res, error, "listCycles");
    }
};

// Cria um ciclo vazio (as sessões são montadas no editor logo em seguida).
export const createCycle = async (req, res) => {
    try {
        const name = cleanName(req.body?.name) || await nextDefaultName(req);
        if (name.length > 60) return res.status(400).json({ success: false, message: "O nome do ciclo pode ter no máximo 60 caracteres." });

        const total = await StudyCycle.countDocuments(cycleScope(req));
        if (total >= MAX_CYCLES) {
            return res.status(400).json({ success: false, message: `Você pode ter no máximo ${MAX_CYCLES} ciclos por perfil.` });
        }

        const cycle = await StudyCycle.create({
            user_id: req.userId,
            profile_id: req.profileId,
            name,
            sessions: [],
            lap: 1,
            totalCompleted: 0,
            sessionsPerDay: 0,
        });

        const subjectMap = await loadSubjectMap(req);
        return await respond(res, 201, cycle, subjectMap, { message: "Ciclo criado com sucesso!" });
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({ success: false, message: "Já existe um ciclo com esse nome neste perfil." });
        }
        return handleError(res, error, "createCycle");
    }
};

export const renameCycle = async (req, res) => {
    try {
        const { id } = req.params;
        const name = cleanName(req.body?.name);

        if (!isId(id)) return res.status(404).json({ success: false, message: "Ciclo não encontrado." });
        if (!name) return res.status(400).json({ success: false, message: "O nome do ciclo é obrigatório." });
        if (name.length > 60) return res.status(400).json({ success: false, message: "O nome do ciclo pode ter no máximo 60 caracteres." });

        const cycle = await StudyCycle.findOne({ _id: id, ...cycleScope(req) });
        if (!cycle) return res.status(404).json({ success: false, message: "Ciclo não encontrado." });

        cycle.name = name;
        await cycle.save();

        return res.status(200).json({ success: true, message: "Ciclo renomeado com sucesso!", cycle: presentSummary(cycle) });
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({ success: false, message: "Já existe um ciclo com esse nome neste perfil." });
        }
        return handleError(res, error, "renameCycle");
    }
};
