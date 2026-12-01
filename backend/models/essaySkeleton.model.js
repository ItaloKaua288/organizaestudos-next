import mongoose from "mongoose";

export const MAX_SKELETON_SECTIONS = 10;
export const MAX_SECTION_TITLE = 60;
export const MAX_SECTION_CONTENT = 1500;

// Esqueleto de redação cadastrado pelo usuário: um modelo com as partes do texto (introdução,
// desenvolvimentos, conclusão…) e o que escrever em cada uma. Vale para todos os perfis.
const essaySkeletonSchema = new mongoose.Schema({
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: [100, "O nome não pode exceder 100 caracteres"]
    },
    description: { type: String, default: "", trim: true, maxlength: [300, "A descrição não pode exceder 300 caracteres"] },
    sections: {
        type: [{
            _id: false,
            title: { type: String, required: true, trim: true, maxlength: MAX_SECTION_TITLE },
            content: { type: String, default: "", trim: true, maxlength: MAX_SECTION_CONTENT }
        }],
        default: []
    },
    favorite: { type: Boolean, default: false }
}, { timestamps: true });

essaySkeletonSchema.index({ user_id: 1, createdAt: -1 });

const EssaySkeleton = mongoose.model("EssaySkeleton", essaySkeletonSchema);

export default EssaySkeleton;
