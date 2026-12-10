import type { ReviewPerformance } from "@/actions/review.actions";
import type { ReviewSpacing } from "@/types/profile";

// Espelha as regras do backend (utils/reviewSpacing.js) para a revisão que se repete (a 3ª).
export const REVIEW_SPACINGS: { value: ReviewSpacing; label: string; description: string }[] = [
    { value: "muito_curto", label: "Muito curto", description: "Revisa o tempo todo. Bom para a reta final antes da prova." },
    { value: "curto", label: "Curto", description: "Revisa com mais frequência. Bom para quem está perto da prova." },
    { value: "padrao", label: "Padrão", description: "O equilíbrio de sempre." },
    { value: "longo", label: "Longo", description: "Espaça mais as revisões. Bom para quem tem bastante tempo até a prova." },
];

const MODES: Record<ReviewSpacing, { factor: Record<ReviewPerformance, number>; min: number }> = {
    muito_curto: { factor: { ERROU: 0.15, DIFICIL: 0.3, BOM: 0.8, FACIL: 1.3 }, min: 3 },
    curto: { factor: { ERROU: 0.2, DIFICIL: 0.4, BOM: 1, FACIL: 1.6 }, min: 4 },
    padrao: { factor: { ERROU: 0.3, DIFICIL: 0.6, BOM: 1.5, FACIL: 2.5 }, min: 7 },
    longo: { factor: { ERROU: 0.4, DIFICIL: 0.8, BOM: 2, FACIL: 3 }, min: 10 },
};
const ORDER: ReviewPerformance[] = ["ERROU", "DIFICIL", "BOM", "FACIL"];
export const RECURRING_MAX_DAYS = 60;
export const DEFAULT_RECURRING_DAYS = 30;

const gap = (days: number) => Math.max(1, Math.round(days * 0.2));

/** Em quantos dias volta a revisão para cada avaliação; cada nível fica acima do anterior (sem datas repetidas), respeitando o máximo. */
export function recurringIntervals(
    interval: number | undefined | null,
    spacing: ReviewSpacing | undefined | null = "padrao"
): Record<ReviewPerformance, number> {
    const { factor, min } = MODES[spacing && spacing in MODES ? spacing : "padrao"];
    const current = Math.min(RECURRING_MAX_DAYS, interval || DEFAULT_RECURRING_DAYS);
    const days = {} as Record<ReviewPerformance, number>;

    let previous: number | null = null;
    for (const rating of ORDER) {
        let value = Math.max(min, Math.round(current * factor[rating]));
        if (previous !== null) value = Math.max(value, previous + gap(previous));
        days[rating] = previous = value;
    }

    let next: number | null = null;
    for (const rating of [...ORDER].reverse()) {
        let value = Math.min(RECURRING_MAX_DAYS, days[rating]);
        if (next !== null && value >= next) value = next - gap(next);
        days[rating] = next = value;
    }
    return days;
}
