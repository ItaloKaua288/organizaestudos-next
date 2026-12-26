"use client";

import type { ReviewLoad } from "@/lib/review-limit";
import { createContext, useContext } from "react";

export type ReviewLimitInfo = {
    /** Máximo de revisões por dia no perfil ativo (null = sem limite). */
    limit: number | null;
    /** Revisões pendentes por dia (AAAA-MM-DD → quantidade). */
    load: ReviewLoad;
};

const ReviewLimitContext = createContext<ReviewLimitInfo>({ limit: null, load: {} });

/** Deixa o limite diário disponível onde quer que uma revisão possa ser concluída. */
export function ReviewLimitProvider({ value, children }: { value: ReviewLimitInfo; children: React.ReactNode }) {
    return <ReviewLimitContext.Provider value={value}>{children}</ReviewLimitContext.Provider>;
}

export const useReviewLimit = () => useContext(ReviewLimitContext);
