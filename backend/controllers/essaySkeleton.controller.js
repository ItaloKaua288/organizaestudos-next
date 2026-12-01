import mongoose from "mongoose";
import EssaySkeleton, { MAX_SECTION_CONTENT, MAX_SECTION_TITLE, MAX_SKELETON_SECTIONS } from "../models/essaySkeleton.model.js";

const MAX_ITEMS_LISTED = 200;
const isId = (value) => mongoose.isValidObjectId(value);
const serverError = (res, label, error) => {
    console.log(`error in ${label} `, error);
    res.status(500).json({ success: false, message: "Server error" });
};

const present = (item) => ({
    id: String(item._id),
    name: item.name,
    description: item.description ?? "",
    sections: (item.sections ?? []).map((section) => ({ title: section.title, content: section.content ?? "" })),
    favorite: !!item.favorite,
    createdAt: item.createdAt,
});

/** Valida o corpo de criar/editar. Retorna { data } ou { error }. */
function parseBody(body) {
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name) return { error: "Dê um nome ao esqueleto." };
    if (name.length > 100) return { error: "O nome não pode exceder 100 caracteres." };

    const description = typeof body?.description === "string" ? body.description.trim() : "";
    if (description.length > 300) return { error: "A descrição não pode exceder 300 caracteres." };

    if (!Array.isArray(body?.sections) || body.sections.length === 0) return { error: "Adicione ao menos uma parte ao esqueleto." };
    if (body.sections.length > MAX_SKELETON_SECTIONS) return { error: `Use no máximo ${MAX_SKELETON_SECTIONS} partes.` };

    const sections = [];
    for (const raw of body.sections) {
        const title = typeof raw?.title === "string" ? raw.title.trim().replace(/\s+/g, " ") : "";
        const content = typeof raw?.content === "string" ? raw.content.trim() : "";
        if (!title) return { error: "Todas as partes precisam de um título." };
        if (title.length > MAX_SECTION_TITLE) return { error: `O título da parte não pode exceder ${MAX_SECTION_TITLE} caracteres.` };
        if (content.length > MAX_SECTION_CONTENT) return { error: `O texto de "${title}" não pode exceder ${MAX_SECTION_CONTENT} caracteres.` };
        sections.push({ title, content });
    }

    return { data: { name, description, sections, favorite: body?.favorite === true } };
}

// GET /api/essay-skeletons
export const getSkeletons = async (req, res) => {
    try {
        const items = await EssaySkeleton.find({ user_id: req.userId }).sort({ createdAt: -1 }).limit(MAX_ITEMS_LISTED).lean();
        res.status(200).json({ success: true, skeletons: items.map(present) });
    } catch (error) {
        serverError(res, "getSkeletons", error);
    }
};

// POST /api/essay-skeletons
export const createSkeleton = async (req, res) => {
    try {
        const parsed = parseBody(req.body);
        if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });

        const item = await EssaySkeleton.create({ user_id: req.userId, ...parsed.data });
        res.status(201).json({ success: true, message: "Esqueleto salvo!", skeleton: present(item) });
    } catch (error) {
        if (error?.name === "ValidationError") return res.status(400).json({ success: false, message: Object.values(error.errors)[0].message });
        serverError(res, "createSkeleton", error);
    }
};

// PUT /api/essay-skeletons/:id
export const updateSkeleton = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isId(id)) return res.status(404).json({ success: false, message: "Esqueleto não encontrado." });

        const parsed = parseBody(req.body);
        if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });

        const item = await EssaySkeleton.findOneAndUpdate({ _id: id, user_id: req.userId }, { $set: parsed.data }, { new: true, runValidators: true });
        if (!item) return res.status(404).json({ success: false, message: "Esqueleto não encontrado." });

        res.status(200).json({ success: true, message: "Esqueleto atualizado!", skeleton: present(item) });
    } catch (error) {
        if (error?.name === "ValidationError") return res.status(400).json({ success: false, message: Object.values(error.errors)[0].message });
        serverError(res, "updateSkeleton", error);
    }
};

// DELETE /api/essay-skeletons/:id
export const deleteSkeleton = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isId(id)) return res.status(404).json({ success: false, message: "Esqueleto não encontrado." });

        const deleted = await EssaySkeleton.findOneAndDelete({ _id: id, user_id: req.userId });
        if (!deleted) return res.status(404).json({ success: false, message: "Esqueleto não encontrado." });

        res.status(200).json({ success: true, message: "Esqueleto excluído." });
    } catch (error) {
        serverError(res, "deleteSkeleton", error);
    }
};
