import mongoose from "mongoose";
import Essay, { MAX_CRITERION_NAME, MAX_CRITERION_SCORE, MAX_ERROR_LENGTH, MAX_ESSAY_CRITERIA, MAX_ESSAY_ERRORS } from "../models/essay.model.js";
import Profile from "../models/profile.model.js";

// Critérios padrão (as 5 competências do Enem). Usados enquanto o perfil não define os próprios.
export const DEFAULT_ESSAY_CRITERIA = [
    { name: "Norma culta", max: 200 },
    { name: "Compreensão do tema", max: 200 },
    { name: "Argumentação", max: 200 },
    { name: "Coesão", max: 200 },
    { name: "Proposta de intervenção", max: 200 },
];

const MAX_ESSAYS_LISTED = 500;
const round = (value) => Math.round(value * 100) / 100;
const isId = (value) => mongoose.isValidObjectId(value);
const serverError = (res, label, error) => {
    console.log(`error in ${label} `, error);
    res.status(500).json({ success: false, message: "Server error" });
};

const presentCriteria = (profile) =>
    Array.isArray(profile?.essayCriteria) && profile.essayCriteria.length > 0
        ? profile.essayCriteria.map((c) => ({ name: c.name, max: c.max }))
        : DEFAULT_ESSAY_CRITERIA;

const present = (essay) => ({
    id: String(essay._id),
    theme: essay.theme,
    writtenAt: new Date(essay.writtenAt).toISOString().slice(0, 10),
    durationMinutes: essay.durationMinutes ?? null,
    lines: essay.lines ?? null,
    criteria: (essay.criteria ?? []).map((c) => ({ name: c.name, max: c.max, score: c.score })),
    errors: essay.errors ?? [],
    totalScore: essay.totalScore,
    maxScore: essay.maxScore,
    percent: essay.maxScore > 0 ? round((essay.totalScore / essay.maxScore) * 100) : 0,
    text: essay.text ?? "",
    textHtml: essay.textHtml ?? "",
    draft: essay.draft === true,
    scratch: essay.scratch ?? "",
    notes: essay.notes ?? "",
});

/** Valida a lista de critérios { name, max } do perfil. Retorna { criteria } ou { error }. */
function parseCriteriaDefinition(raw) {
    if (!Array.isArray(raw) || raw.length === 0) return { error: "Informe ao menos um critério." };
    if (raw.length > MAX_ESSAY_CRITERIA) return { error: `Use no máximo ${MAX_ESSAY_CRITERIA} critérios.` };

    const seen = new Set();
    const criteria = [];
    for (const item of raw) {
        const name = String(item?.name ?? "").trim().replace(/\s+/g, " ");
        const max = Number(item?.max);
        if (!name) return { error: "Todos os critérios precisam de um nome." };
        if (name.length > MAX_CRITERION_NAME) return { error: `O nome do critério não pode exceder ${MAX_CRITERION_NAME} caracteres.` };
        if (!Number.isFinite(max) || max < 0.5 || max > MAX_CRITERION_SCORE) return { error: `A nota máxima de cada critério deve ser de 0,5 a ${MAX_CRITERION_SCORE}.` };
        const key = name.toLowerCase();
        if (seen.has(key)) return { error: "Há critérios com o mesmo nome." };
        seen.add(key);
        criteria.push({ name, max: round(max) });
    }
    return { criteria };
}

const parseDay = (value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T12:00:00.000Z`);
    return Number.isNaN(date.getTime()) ? null : date;
};

const optionalInt = (value, label, max) => {
    if (value === null || value === undefined || value === "") return { value: null };
    const number = Number(value);
    if (!Number.isInteger(number) || number < 0 || number > max) return { error: `${label} deve ser um número inteiro de 0 a ${max}.` };
    return { value: number };
};

/** Erros marcados: sem vazios nem repetidos (ignora maiúsculas), até o limite. */
function parseErrors(raw) {
    if (raw === undefined || raw === null) return { errors: [] };
    if (!Array.isArray(raw)) return { error: "Lista de erros inválida." };

    const seen = new Set();
    const errors = [];
    for (const item of raw) {
        const name = String(item ?? "").trim().replace(/\s+/g, " ");
        if (!name) continue;
        if (name.length > MAX_ERROR_LENGTH) return { error: `O nome do erro não pode exceder ${MAX_ERROR_LENGTH} caracteres.` };
        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        errors.push(name);
    }
    if (errors.length > MAX_ESSAY_ERRORS) return { error: `Marque no máximo ${MAX_ESSAY_ERRORS} erros por redação.` };
    return { errors };
}

/** Valida o corpo de criar/editar. Retorna { data } ou { error }. */
function parseEssayBody(body) {
    const theme = String(body?.theme ?? "").trim();
    if (!theme) return { error: "Informe o tema da redação." };
    if (theme.length > 200) return { error: "O tema não pode exceder 200 caracteres." };

    const writtenAt = body?.writtenAt ? parseDay(body.writtenAt) : new Date();
    if (!writtenAt) return { error: "Data inválida." };

    const duration = optionalInt(body?.durationMinutes, "O tempo gasto", 600);
    if (duration.error) return { error: duration.error };
    const lines = optionalInt(body?.lines, "O número de linhas", 500);
    if (lines.error) return { error: lines.error };

    const definition = parseCriteriaDefinition(
        Array.isArray(body?.criteria) ? body.criteria.map((c) => ({ name: c?.name, max: c?.max })) : body?.criteria
    );
    if (definition.error) return { error: definition.error };

    const criteria = [];
    for (let i = 0; i < definition.criteria.length; i++) {
        const score = Number(body.criteria[i]?.score);
        const { name, max } = definition.criteria[i];
        if (!Number.isFinite(score) || score < 0 || score > max) return { error: `A nota de "${name}" deve ser de 0 a ${max}.` };
        criteria.push({ name, max, score: round(score) });
    }

    const text = typeof body?.text === "string" ? body.text : "";
    if (text.length > 20000) return { error: "O texto não pode exceder 20.000 caracteres." };
    const textHtml = typeof body?.textHtml === "string" ? body.textHtml : "";
    if (textHtml.length > 60000) return { error: "O texto formatado é grande demais." };
    const scratch = typeof body?.scratch === "string" ? body.scratch : "";
    if (scratch.length > 10000) return { error: "As anotações não podem exceder 10.000 caracteres." };
    const notes = typeof body?.notes === "string" ? body.notes.trim() : "";
    if (notes.length > 10000) return { error: "As observações não podem exceder 10.000 caracteres." };

    const parsedErrors = parseErrors(body?.errors);
    if (parsedErrors.error) return { error: parsedErrors.error };

    return {
        data: {
            theme,
            writtenAt,
            durationMinutes: duration.value,
            lines: lines.value,
            criteria,
            errors: parsedErrors.errors,
            totalScore: round(criteria.reduce((sum, c) => sum + c.score, 0)),
            maxScore: round(criteria.reduce((sum, c) => sum + c.max, 0)),
            text,
            textHtml,
            scratch,
            draft: body?.draft === true,
            notes,
        },
    };
}

const scope = (req) => ({ user_id: req.userId, profile_id: req.profileId });

// GET /api/essays  -> redações do perfil (mais recentes primeiro) e critérios atuais do perfil.
export const getEssays = async (req, res) => {
    try {
        const [essays, profile] = await Promise.all([
            Essay.find(scope(req)).sort({ writtenAt: -1, createdAt: -1 }).limit(MAX_ESSAYS_LISTED).lean(),
            Profile.findOne({ _id: req.profileId, user_id: req.userId }).select("essayCriteria").lean(),
        ]);

        res.status(200).json({
            success: true,
            essays: essays.map(present),
            criteria: presentCriteria(profile),
            isDefaultCriteria: !(profile?.essayCriteria?.length > 0),
        });
    } catch (error) {
        serverError(res, "getEssays", error);
    }
};

// POST /api/essays
export const createEssay = async (req, res) => {
    try {
        const parsed = parseEssayBody(req.body);
        if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });

        const essay = await Essay.create({ ...scope(req), ...parsed.data });
        res.status(201).json({ success: true, message: parsed.data.draft ? "Rascunho salvo!" : "Redação registrada!", essay: present(essay) });
    } catch (error) {
        if (error?.name === "ValidationError") return res.status(400).json({ success: false, message: Object.values(error.errors)[0].message });
        serverError(res, "createEssay", error);
    }
};

// PUT /api/essays/:id
export const updateEssay = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isId(id)) return res.status(404).json({ success: false, message: "Redação não encontrada." });

        const parsed = parseEssayBody(req.body);
        if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });

        const essay = await Essay.findOneAndUpdate({ _id: id, ...scope(req) }, { $set: parsed.data }, { new: true, runValidators: true });
        if (!essay) return res.status(404).json({ success: false, message: "Redação não encontrada." });

        res.status(200).json({ success: true, message: parsed.data.draft ? "Rascunho salvo!" : "Redação atualizada!", essay: present(essay) });
    } catch (error) {
        if (error?.name === "ValidationError") return res.status(400).json({ success: false, message: Object.values(error.errors)[0].message });
        serverError(res, "updateEssay", error);
    }
};

// DELETE /api/essays/:id
export const deleteEssay = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isId(id)) return res.status(404).json({ success: false, message: "Redação não encontrada." });

        const deleted = await Essay.findOneAndDelete({ _id: id, ...scope(req) });
        if (!deleted) return res.status(404).json({ success: false, message: "Redação não encontrada." });

        res.status(200).json({ success: true, message: "Redação excluída." });
    } catch (error) {
        serverError(res, "deleteEssay", error);
    }
};

// PUT /api/essays/criteria  -> define os critérios do perfil (corpo: { criteria: [{ name, max }] }).
export const updateCriteria = async (req, res) => {
    try {
        const parsed = parseCriteriaDefinition(req.body?.criteria);
        if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });

        const profile = await Profile.findOneAndUpdate(
            { _id: req.profileId, user_id: req.userId },
            { $set: { essayCriteria: parsed.criteria } },
            { new: true }
        ).select("essayCriteria");
        if (!profile) return res.status(404).json({ success: false, message: "Perfil não encontrado." });

        res.status(200).json({ success: true, message: "Critérios salvos!", criteria: presentCriteria(profile) });
    } catch (error) {
        serverError(res, "updateCriteria", error);
    }
};
