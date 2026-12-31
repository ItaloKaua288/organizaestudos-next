import mongoose from "mongoose";

export const MAX_ESSAY_CRITERIA = 10;
export const MAX_CRITERION_NAME = 60;
export const MAX_CRITERION_SCORE = 1000;
export const MAX_ESSAY_ERRORS = 15;
export const MAX_ERROR_LENGTH = 40;

// Redação (dissertativo-argumentativa) escrita pelo estudante. Pertence ao perfil de estudo ativo.
// Cada redação guarda uma cópia dos critérios usados (nome, nota máxima e nota obtida), então mudar os
// critérios do perfil depois não altera as redações antigas.
const essaySchema = new mongoose.Schema({
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    profile_id: { type: mongoose.Schema.Types.ObjectId, ref: "Profile", default: null },
    theme: {
        type: String,
        required: true,
        trim: true,
        maxlength: [200, "O tema não pode exceder 200 caracteres"]
    },
    // Dia em que a redação foi escrita.
    writtenAt: { type: Date, default: Date.now },
    durationMinutes: { type: Number, default: null, min: 0, max: 600 },
    lines: { type: Number, default: null, min: 0, max: 500 },
    criteria: [{
        _id: false,
        name: { type: String, required: true, trim: true, maxlength: MAX_CRITERION_NAME },
        max: { type: Number, required: true, min: 0.5, max: MAX_CRITERION_SCORE },
        score: { type: Number, required: true, min: 0, max: MAX_CRITERION_SCORE }
    }],
    // Erros observados na redação (ex.: "Fuga ao tema", "Crase"), para o ranking dos mais frequentes.
    errors: { type: [{ type: String, trim: true, maxlength: MAX_ERROR_LENGTH }], default: [] },
    totalScore: { type: Number, required: true, min: 0 },
    maxScore: { type: Number, required: true, min: 0.5 },
    // Texto da redação e observações/feedback do corretor.
    text: { type: String, default: "", maxlength: [20000, "O texto não pode exceder 20.000 caracteres"] },
    textHtml: { type: String, default: "", maxlength: [60000, "O texto formatado é grande demais"] },
    // Rascunho: ainda sem nota, fica fora das estatísticas.
    draft: { type: Boolean, default: false },
    scratch: { type: String, default: "", maxlength: [10000, "As anotações não podem exceder 10.000 caracteres"] },
    notes: { type: String, default: "", trim: true, maxlength: [10000, "As observações não podem exceder 10.000 caracteres"] }
}, { timestamps: true });

essaySchema.index({ user_id: 1, profile_id: 1, writtenAt: -1 });

const Essay = mongoose.model("Essay", essaySchema);

export default Essay;
