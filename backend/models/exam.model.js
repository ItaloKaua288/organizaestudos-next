import mongoose from "mongoose";

// Prova colada no Marcador de questões, guardada para ser refeita depois.
// Só o texto é salvo: as questões são montadas de novo pelo navegador.
const examSchema = new mongoose.Schema({
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    subject_id: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
    topic_id: { type: mongoose.Schema.Types.ObjectId, ref: "Topic", required: true },
    text: { type: String, required: true, maxlength: 100000 },
    total: { type: Number, required: true, min: 1, max: 1000 },
    // Resultado da última correção.
    lastCorrect: { type: Number, default: null },
    lastAnswered: { type: Number, default: null },
    lastAt: { type: Date, default: null },
    // Alternativas marcadas na última correção: [{ n, marcada }].
    lastAnswers: { type: mongoose.Schema.Types.Mixed, default: null }
}, { timestamps: true });

examSchema.index({ user_id: 1, updatedAt: -1 });
examSchema.index({ topic_id: 1 });

const Exam = mongoose.model("Exam", examSchema);

export default Exam;
