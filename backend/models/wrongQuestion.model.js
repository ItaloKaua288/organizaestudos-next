import mongoose from "mongoose";

export const MAX_STATEMENT = 3000;
export const MAX_ANSWER = 2000;
export const MAX_SOURCE = 150;
// Por que errou ("" = não informado).
export const WRONG_REASONS = ["", "conteudo", "esquecimento", "interpretacao", "atencao", "chute"];

// Questão que o usuário errou, ligada a um assunto: aparece na próxima revisão do assunto.
const wrongQuestionSchema = new mongoose.Schema({
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    subject_id: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
    topic_id: { type: mongoose.Schema.Types.ObjectId, ref: "Topic", required: true },
    // O enunciado (ou um resumo da questão).
    statement: { type: String, required: true, trim: true, maxlength: MAX_STATEMENT },
    // Resposta certa e, se quiser, por que errou.
    answer: { type: String, default: "", trim: true, maxlength: MAX_ANSWER },
    // Banca, ano, caderno… (opcional).
    source: { type: String, default: "", trim: true, maxlength: MAX_SOURCE },
    reason: { type: String, enum: WRONG_REASONS, default: "" },
    // Resolvida = acertou ao rever. Volta a pendente se errar de novo.
    resolved: { type: Boolean, default: false },
    reviewCount: { type: Number, default: 0 },
    lastReviewedAt: { type: Date, default: null },
}, { timestamps: true });

wrongQuestionSchema.index({ user_id: 1, topic_id: 1, createdAt: -1 });
wrongQuestionSchema.index({ subject_id: 1 });

const WrongQuestion = mongoose.model("WrongQuestion", wrongQuestionSchema);

export default WrongQuestion;
