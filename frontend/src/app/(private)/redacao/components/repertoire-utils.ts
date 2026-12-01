import { RepertoireType } from "@/types/repertoire";
import { BarChart3, BookOpen, Film, Landmark, Lightbulb, Quote, Scale, type LucideIcon } from "lucide-react";

export const TYPE_META: Record<RepertoireType, { label: string; icon: LucideIcon; hint: string }> = {
    CITACAO: { label: "Citação", icon: Quote, hint: "Frase de um autor, pensador ou obra" },
    FILME: { label: "Filme ou série", icon: Film, hint: "Obra audiovisual e a ideia que ela traz" },
    LIVRO: { label: "Livro", icon: BookOpen, hint: "Obra literária ou acadêmica" },
    DADO: { label: "Dado ou pesquisa", icon: BarChart3, hint: "Número, estudo ou relatório" },
    FATO: { label: "Fato histórico", icon: Landmark, hint: "Acontecimento ou período histórico" },
    LEGISLACAO: { label: "Lei ou documento", icon: Scale, hint: "Constituição, lei, tratado, declaração" },
    OUTRO: { label: "Outro", icon: Lightbulb, hint: "Qualquer outro repertório" },
};

export const TYPE_ORDER: RepertoireType[] = ["CITACAO", "LIVRO", "FILME", "DADO", "FATO", "LEGISLACAO", "OUTRO"];

/** Eixos temáticos comuns (dá para criar outros). */
export const AXIS_PRESETS = [
    "Saúde",
    "Meio ambiente",
    "Tecnologia",
    "Educação",
    "Segurança pública",
    "Política",
    "Economia",
    "Cultura",
    "Direitos humanos",
    "Desigualdade social",
    "Trabalho",
    "Mídia e informação",
];

export const MAX_AXES_PER_ITEM = 6;
