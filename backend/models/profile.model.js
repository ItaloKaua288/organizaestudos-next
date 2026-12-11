import mongoose from "mongoose";

// Perfil de estudo (ex.: "PMPE", "AGENTE CENSITÁRIO DE INFORMÁTICA").
// Cada perfil tem as próprias matérias e, por consequência, os próprios assuntos,
// revisões, notas, cronograma, ciclo de estudos e desempenho.
const profileSchema = new mongoose.Schema({
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: [60, "O nome do perfil não pode exceder 60 caracteres"]
    },
    // Nome normalizado (minúsculo, sem acentos) só para impedir dois perfis com o mesmo nome.
    nameKey: {
        type: String,
        required: true
    },
    // Data da prova do concurso deste perfil (só o dia, guardada às 12:00 UTC para não "voltar" um dia
    // por causa de fuso horário). null = ainda não informada.
    examDate: {
        type: Date,
        default: null
    },
    // Máximo de revisões em um mesmo dia (para não acumular). null = sem limite.
    // Ao agendar uma revisão em um dia cheio, ela vai para o dia seguinte mais próximo com vaga.
    reviewDailyLimit: {
        type: Number,
        default: null,
        min: 1,
        max: 200
    },
    // Modo de espaçamento da 3ª revisão (a que se repete): muito_curto, curto, padrao ou longo.
    reviewSpacing: {
        type: String,
        enum: ["muito_curto", "curto", "padrao", "longo", "personalizado"],
        default: "padrao"
    },
    // Dias de cada avaliação no modo "personalizado" (crescentes, de 1 a 60). Sem valores = não definido.
    reviewCustomIntervals: {
        ERROU: { type: Number, min: 1, max: 60 },
        DIFICIL: { type: Number, min: 1, max: 60 },
        BOM: { type: Number, min: 1, max: 60 },
        FACIL: { type: Number, min: 1, max: 60 }
    },
    // Quando true (padrão), assuntos importantes/críticos voltam em intervalos menores na 3ª revisão.
    reviewPriorityBoost: {
        type: Boolean,
        default: true
    },
    // % de acerto abaixo do qual o sistema sugere dar prioridade a um assunto (30 a 90).
    difficultyThreshold: {
        type: Number,
        min: 30,
        max: 90,
        default: 60
    },
    // Critérios de correção das redações deste perfil (nome e nota máxima). Vazio = critérios padrão (Enem).
    essayCriteria: {
        type: [{
            _id: false,
            name: { type: String, required: true, trim: true, maxlength: 60 },
            max: { type: Number, required: true, min: 0.5, max: 1000 }
        }],
        default: []
    }
}, { timestamps: true });

export const normalizeProfileName = (name = "") =>
    String(name).trim().replace(/\s+/g, " ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

profileSchema.pre("validate", function () {
    this.nameKey = normalizeProfileName(this.name);
});

profileSchema.index({ user_id: 1, nameKey: 1 }, { unique: true });

const Profile = mongoose.model("Profile", profileSchema);

export default Profile;
