/*
 * ESPAÇAMENTO DA 3ª REVISÃO (a que se repete)
 * Cada perfil escolhe um modo (Profile.reviewSpacing) que muda o quanto o intervalo cresce ou encolhe
 * a cada avaliação. O máximo é sempre 60 dias e cada nível fica acima do anterior (sem datas repetidas).
 */
export const REVIEW_SPACINGS = ["muito_curto", "curto", "padrao", "longo"];
export const DEFAULT_REVIEW_SPACING = "padrao";

const MODES = {
    muito_curto: { factor: { ERROU: 0.15, DIFICIL: 0.3, BOM: 0.8, FACIL: 1.3 }, min: 3 },
    curto: { factor: { ERROU: 0.2, DIFICIL: 0.4, BOM: 1, FACIL: 1.6 }, min: 4 },
    padrao: { factor: { ERROU: 0.3, DIFICIL: 0.6, BOM: 1.5, FACIL: 2.5 }, min: 7 },
    longo: { factor: { ERROU: 0.4, DIFICIL: 0.8, BOM: 2, FACIL: 3 }, min: 10 },
};

export const RECURRING_MAX_DAYS = 60;
export const DEFAULT_RECURRING_DAYS = 30;

const ORDER = ["ERROU", "DIFICIL", "BOM", "FACIL"];
const gap = (days) => Math.max(1, Math.round(days * 0.2));

export const normalizeReviewSpacing = (value) => (REVIEW_SPACINGS.includes(value) ? value : DEFAULT_REVIEW_SPACING);

/** Em quantos dias volta a 3ª revisão para cada avaliação, no modo de espaçamento escolhido. */
export const recurringIntervals = (current, spacing = DEFAULT_REVIEW_SPACING) => {
    const { factor, min } = MODES[normalizeReviewSpacing(spacing)];
    const days = {};

    let previous = null;
    for (const rating of ORDER) {
        let value = Math.max(min, Math.round(current * factor[rating]));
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
