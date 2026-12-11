"use server";

import { getAuthHeaders, getBaseUrl } from "@/lib/api.utils";
import type { DifficultyState } from "@/types/difficulty";

const EMPTY: DifficultyState = { status: "error", threshold: 60, minQuestions: 10, topics: [] };

/** Assuntos com sinais de dificuldade no perfil ativo (ou só o assunto informado). */
export async function getDifficultyAction(topicId?: string): Promise<DifficultyState> {
    try {
        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();
        const query = topicId ? `?topicId=${encodeURIComponent(topicId)}` : "";

        const res = await fetch(`${baseUrl}/difficulty${query}`, { headers, cache: "no-store" });
        if (!res.ok) return EMPTY;

        const data = await res.json();
        return {
            status: "ok",
            threshold: data.threshold ?? 60,
            minQuestions: data.minQuestions ?? 10,
            topics: data.topics ?? [],
        };
    } catch (error) {
        console.error("Erro interno ao buscar a dificuldade dos assuntos:", error);
        return EMPTY;
    }
}
