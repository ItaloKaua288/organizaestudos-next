import { EssayCriterionDefinition } from "@/types/essay";

export const CRITERIA_PRESETS: { key: string; label: string; criteria: EssayCriterionDefinition[] }[] = [
    {
        key: "enem",
        label: "5 competências (Enem, 0–200)",
        criteria: [
            { name: "Norma culta", max: 200 },
            { name: "Compreensão do tema", max: 200 },
            { name: "Argumentação", max: 200 },
            { name: "Coesão", max: 200 },
            { name: "Proposta de intervenção", max: 200 },
        ],
    },
    {
        key: "tres",
        label: "3 critérios (0–10)",
        criteria: [
            { name: "Conteúdo", max: 10 },
            { name: "Estrutura", max: 10 },
            { name: "Linguagem", max: 10 },
        ],
    },
    { key: "unica", label: "Nota única (0–10)", criteria: [{ name: "Nota", max: 10 }] },
];

/** Hoje (AAAA-MM-DD) no horário de Brasília. */
export const todayBR = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

/** "AAAA-MM-DD" -> "DD/MM/AAAA". */
export const formatDay = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/** Número com até 2 casas, no formato brasileiro (vírgula). */
export const formatScore = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "").replace(".", ","));

/** Aceita "7,5" ou "7.5". Vazio vira NaN. */
export const parseScore = (value: string) => (value.trim() === "" ? NaN : Number(value.trim().replace(",", ".")));

export const formatDuration = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
};

/** Erros comuns de redação, para marcar com um toque (dá para criar outros). */
export const ERROR_PRESETS = [
    "Fuga ao tema",
    "Tangenciamento do tema",
    "Tese fraca",
    "Argumentação superficial",
    "Falta de repertório",
    "Conclusão fraca",
    "Proposta incompleta",
    "Coesão (conectivos)",
    "Repetição de palavras",
    "Concordância",
    "Regência",
    "Crase",
    "Pontuação",
    "Ortografia e acentuação",
    "Cópia dos textos de apoio",
    "Poucas linhas",
];

export const MAX_ERRORS_PER_ESSAY = 15;
