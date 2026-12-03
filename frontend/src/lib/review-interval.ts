import type { ReviewPerformance } from "@/actions/review.actions";

// Espelha as regras do backend (topic.controller.js) para a revisão que se repete (a 3ª).
const RECURRING_FACTOR: Record<ReviewPerformance, number> = { ERROU: 0.3, DIFICIL: 0.6, BOM: 1.5, FACIL: 2.5 };
const ORDER: ReviewPerformance[] = ["ERROU", "DIFICIL", "BOM", "FACIL"];
export const RECURRING_MIN_DAYS = 7;
export const RECURRING_MAX_DAYS = 60;
export const DEFAULT_RECURRING_DAYS = 30;

const gap = (days: number) => Math.max(1, Math.round(days * 0.2));

/** Em quantos dias volta a revisão para cada avaliação; cada nível fica acima do anterior (sem datas repetidas), respeitando o máximo. */
export function recurringIntervals(interval: number | undefined | null): Record<ReviewPerformance, number> {
    const current = Math.min(RECURRING_MAX_DAYS, interval || DEFAULT_RECURRING_DAYS);
    const days = {} as Record<ReviewPerformance, number>;

    let previous: number | null = null;
    for (const rating of ORDER) {
        let value = Math.max(RECURRING_MIN_DAYS, Math.round(current * RECURRING_FACTOR[rating]));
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
