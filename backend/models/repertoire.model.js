import mongoose from "mongoose";

export const REPERTOIRE_TYPES = ["CITACAO", "FILME", "LIVRO", "DADO", "FATO", "LEGISLACAO", "OUTRO"];
export const MAX_REPERTOIRE_AXES = 6;
export const MAX_AXIS_LENGTH = 40;

// Item do banco de repertório (citações, filmes, livros, dados, fatos históricos…) para usar nas redações.
// É do usuário (vale para todos os perfis), porque o repertório serve para qualquer prova.
const repertoireSchema = new mongoose.Schema({
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: REPERTOIRE_TYPES, default: "OUTRO" },
    title: {
        type: String,
        required: true,
        trim: true,
        maxlength: [150, "O título não pode exceder 150 caracteres"]
    },
    // Autor, obra, ano ou instituição (ex.: "Zygmunt Bauman, 2001" ou "IBGE, 2022").
    source: { type: String, default: "", trim: true, maxlength: [150, "A fonte não pode exceder 150 caracteres"] },
    // A citação, o resumo do filme/livro ou o dado em si.
    content: { type: String, default: "", trim: true, maxlength: [1500, "O conteúdo não pode exceder 1.500 caracteres"] },
    // Em que tipo de tema ou argumento este repertório funciona.
    usage: { type: String, default: "", trim: true, maxlength: [800, "O campo \"como usar\" não pode exceder 800 caracteres"] },
    // Eixos temáticos (saúde, meio ambiente, tecnologia…).
    axes: { type: [{ type: String, trim: true, maxlength: MAX_AXIS_LENGTH }], default: [] },
    favorite: { type: Boolean, default: false }
}, { timestamps: true });

repertoireSchema.index({ user_id: 1, createdAt: -1 });

const Repertoire = mongoose.model("Repertoire", repertoireSchema);

export default Repertoire;
