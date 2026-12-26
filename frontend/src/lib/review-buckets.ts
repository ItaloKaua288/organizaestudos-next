import { getTodayBR } from "@/lib/date";
import type { Topic } from "@/types/topic";

export type ReviewIndex = 1 | 2 | 3;

const REVIEW_SLOT = { 1: "first", 2: "second", 3: "third" } as const;

/** Dias até a revisão: negativo = atrasada, 0 = hoje. Mesma conta usada em cada linha da lista. */
export function getReviewDueDays(topic: Topic, reviewIndex: ReviewIndex): number {
    const date = new Date(topic.reviews[REVIEW_SLOT[reviewIndex]].date);
    date.setUTCHours(0, 0, 0, 0);
    return Math.round((date.getTime() - getTodayBR().getTime()) / 86_400_000);
}

/**
 * A revisão já venceu, mas uma anterior do mesmo assunto ainda não foi feita. Ela não entra nas listas:
 * ao concluir a anterior, esta é reagendada.
 */
export function isWaitingPrevious(topic: Topic, reviewIndex: ReviewIndex): boolean {
    const earlierPending = ([1, 2, 3] as const).some((index) => index < reviewIndex && !topic.reviews[REVIEW_SLOT[index]].concluded);
    return earlierPending && getReviewDueDays(topic, reviewIndex) <= 0;
}

export type DueBucket = "overdue" | "today" | "tomorrow" | "week" | "later";

export const DUE_BUCKETS: { key: DueBucket; label: string }[] = [
    { key: "overdue", label: "Atrasadas" },
    { key: "today", label: "Hoje" },
    { key: "tomorrow", label: "Amanhã" },
    { key: "week", label: "Próximos 7 dias" },
    { key: "later", label: "Mais adiante" },
];

export function bucketOf(days: number): DueBucket {
    if (days < 0) return "overdue";
    if (days === 0) return "today";
    if (days === 1) return "tomorrow";
    if (days <= 7) return "week";
    return "later";
}
