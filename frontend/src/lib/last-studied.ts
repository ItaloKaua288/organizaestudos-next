/** Data mais recente do registro de revisões concluídas (ISO) ou null. */
export function lastReviewedAtOf(log?: { at?: string }[]): string | null {
    let latest: string | null = null;
    for (const item of log ?? []) if (item.at && (!latest || item.at > latest)) latest = item.at;
    return latest;
}

/** "Último estudo" = o mais recente entre a última revisão concluída e a última questão respondida. */
export function lastStudiedAt(reviewedAt?: string | null, answeredAt?: string | null): string | null {
    if (reviewedAt && answeredAt) return new Date(reviewedAt) > new Date(answeredAt) ? reviewedAt : answeredAt;
    return reviewedAt ?? answeredAt ?? null;
}
