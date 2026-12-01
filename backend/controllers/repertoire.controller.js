import mongoose from "mongoose";
import Repertoire, { MAX_AXIS_LENGTH, MAX_REPERTOIRE_AXES, REPERTOIRE_TYPES } from "../models/repertoire.model.js";

const MAX_ITEMS_LISTED = 1000;
const isId = (value) => mongoose.isValidObjectId(value);
const serverError = (res, label, error) => {
    console.log(`error in ${label} `, error);
    res.status(500).json({ success: false, message: "Server error" });
};

const present = (item) => ({
    id: String(item._id),
    type: item.type,
    title: item.title,
    source: item.source ?? "",
    content: item.content ?? "",
    usage: item.usage ?? "",
    axes: item.axes ?? [],
    favorite: !!item.favorite,
    createdAt: item.createdAt,
});

/** Eixos: sem vazios nem repetidos (ignora maiúsculas), até o limite. */
function parseAxes(raw) {
    if (raw === undefined || raw === null) return { axes: [] };
    if (!Array.isArray(raw)) return { error: "Lista de eixos inválida." };

    const seen = new Set();
    const axes = [];
    for (const item of raw) {
        const name = String(item ?? "").trim().replace(/\s+/g, " ");
        if (!name) continue;
        if (name.length > MAX_AXIS_LENGTH) return { error: `O nome do eixo não pode exceder ${MAX_AXIS_LENGTH} caracteres.` };
        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        axes.push(name);
    }
    if (axes.length > MAX_REPERTOIRE_AXES) return { error: `Use no máximo ${MAX_REPERTOIRE_AXES} eixos por item.` };
    return { axes };
}

const text = (value, label, max) => {
    const result = typeof value === "string" ? value.trim() : "";
    if (result.length > max) return { error: `${label} não pode exceder ${max} caracteres.` };
    return { value: result };
};

/** Valida o corpo de criar/editar. Retorna { data } ou { error }. */
function parseBody(body) {
    const title = text(body?.title, "O título", 150);
    if (title.error) return { error: title.error };
    if (!title.value) return { error: "Informe o título do repertório." };

    const type = body?.type ?? "OUTRO";
    if (!REPERTOIRE_TYPES.includes(type)) return { error: "Tipo inválido." };

    const source = text(body?.source, "A fonte", 150);
    if (source.error) return { error: source.error };
    const content = text(body?.content, "O conteúdo", 1500);
    if (content.error) return { error: content.error };
    const usage = text(body?.usage, "O campo \"como usar\"", 800);
    if (usage.error) return { error: usage.error };
    const axes = parseAxes(body?.axes);
    if (axes.error) return { error: axes.error };

    return {
        data: { type, title: title.value, source: source.value, content: content.value, usage: usage.value, axes: axes.axes, favorite: body?.favorite === true },
    };
}

// GET /api/repertoires
export const getRepertoires = async (req, res) => {
    try {
        const items = await Repertoire.find({ user_id: req.userId }).sort({ createdAt: -1 }).limit(MAX_ITEMS_LISTED).lean();
        res.status(200).json({ success: true, repertoires: items.map(present) });
    } catch (error) {
        serverError(res, "getRepertoires", error);
    }
};

// POST /api/repertoires
export const createRepertoire = async (req, res) => {
    try {
        const parsed = parseBody(req.body);
        if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });

        const item = await Repertoire.create({ user_id: req.userId, ...parsed.data });
        res.status(201).json({ success: true, message: "Repertório salvo!", repertoire: present(item) });
    } catch (error) {
        if (error?.name === "ValidationError") return res.status(400).json({ success: false, message: Object.values(error.errors)[0].message });
        serverError(res, "createRepertoire", error);
    }
};

// PUT /api/repertoires/:id
export const updateRepertoire = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isId(id)) return res.status(404).json({ success: false, message: "Repertório não encontrado." });

        const parsed = parseBody(req.body);
        if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });

        const item = await Repertoire.findOneAndUpdate({ _id: id, user_id: req.userId }, { $set: parsed.data }, { new: true, runValidators: true });
        if (!item) return res.status(404).json({ success: false, message: "Repertório não encontrado." });

        res.status(200).json({ success: true, message: "Repertório atualizado!", repertoire: present(item) });
    } catch (error) {
        if (error?.name === "ValidationError") return res.status(400).json({ success: false, message: Object.values(error.errors)[0].message });
        serverError(res, "updateRepertoire", error);
    }
};

// DELETE /api/repertoires/:id
export const deleteRepertoire = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isId(id)) return res.status(404).json({ success: false, message: "Repertório não encontrado." });

        const deleted = await Repertoire.findOneAndDelete({ _id: id, user_id: req.userId });
        if (!deleted) return res.status(404).json({ success: false, message: "Repertório não encontrado." });

        res.status(200).json({ success: true, message: "Repertório excluído." });
    } catch (error) {
        serverError(res, "deleteRepertoire", error);
    }
};
