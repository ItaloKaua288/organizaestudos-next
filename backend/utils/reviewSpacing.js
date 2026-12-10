/*
 * ESPAÇAMENTO DA 3ª REVISÃO (a que se repete)
 * Cada perfil escolhe um modo (Profile.reviewSpacing) que muda o quanto o intervalo cresce ou encolhe
 * a cada avaliação. O máximo é sempre 60 dias e cada nível fica acima do anterior (sem datas repetidas).
 */
export const REVIEW_SPACINGS = ["muito_curto", "curto", "padrao", "longo", "personalizado"];
export const DEFAULT_REVIEW_SPACING = "padrao";

const MODES = {
    muito_curto: { factor: { ERROU: 0.15, DIFICIL: 0.3, BOM: 0.8, FACIL: 1.3 }, min: 3 },
    curto: { factor: { ERROU: 0.2, DIFICIL: 0.4, BOM: 1, FACIL: 1.6 }, min: 4 },
    padrao: { factor: { ERROU: 0.3, DIFICIL: 0.6, BOM: 1.5, FACIL: 2.5 }, min: 7 },
    longo: { factor: { ERROU: 0.4, DIFICIL: 0.8, BOM: 2, FACIL: 3 }, min: 10 },
};

export const REVIEW_PRIORITIES = ["NORMAL", "IMPORTANTE", "CRITICO"];
// Quanto o intervalo da 3ª revisão encolhe para assuntos com ênfase (só nos modos que não são personalizados).
const PRIORITY_FACTOR = { NORMAL: 1, IMPORTANTE: 0.8, CRITICO: 0.6 };

export const RECURRING_MAX_DAYS = 60;
export const DEFAULT_RECURRING_DAYS = 30;

const ORDER = ["ERROU", "DIFICIL", "BOM", "FACIL"];
const gap = (days) => Math.max(1, Math.round(days * 0.2));

const ORDER_KEYS = ["ERROU", "DIFICIL", "BOM", "FACIL"];

/**
 * Intervalos personalizados: um número inteiro de dias (1 a 60) para cada avaliação, sempre crescentes
 * (nenhuma data repetida). Devolve o objeto limpo ou null quando for inválido.
 */
export const parseCustomIntervals = (value) => {
    if (!value || typeof value !== "object") return null;
    const result = {};
    let previous = 0;
    for (const key of ORDER_KEYS) {
        const days = value[key];
        if (!Number.isInteger(days) || days < 1 || days > RECURRING_MAX_DAYS || days <= previous) return null;
        result[key] = previous = days;
    }
    return result;
};

export const normalizeReviewSpacing = (value) => (REVIEW_SPACINGS.includes(value) ? value : DEFAULT_REVIEW_SPACING);

/** Em quantos dias volta a 3ª revisão para cada avaliação, no modo de espaçamento escolhido. */
export const recurringIntervals = (current, spacing = DEFAULT_REVIEW_SPACING, custom = null, priority = "NORMAL") => {
    // Personalizado: os dias de cada avaliação são fixos, não dependem do intervalo atual.
    if (spacing === "personalizado") {
        const fixed = parseCustomIntervals(custom);
        if (fixed) return fixed;
    }
    const { factor, min } = MODES[MODES[spacing] ? spacing : DEFAULT_REVIEW_SPACING];
    const days = {};
    const boost = PRIORITY_FACTOR[priority] ?? 1;

    let previous = null;
    for (const rating of ORDER) {
        let value = Math.max(min, Math.round(current * factor[rating] * boost));
        if (previous !== null) value = Math.max(value, previous + gap(previous));
        days[rating] = previous = value;
    }

    let next = null;
    for (const rating of [...ORDER].reverse()) {
        let value = Math.min(RECURRING_MAX_DAYS, days[rating]);
        if (next !== null && value >= next) value = next - gap(next);
        days[rating] = next = value;
    }
    return days;
};
