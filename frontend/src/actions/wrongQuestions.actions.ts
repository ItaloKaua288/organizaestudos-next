"use server";

import { getAuthHeaders, getBaseUrl } from "@/lib/api.utils";
import type { WrongQuestion, WrongQuestionInput } from "@/types/wrongQuestion";

type Result<T = object> = ({ success: true; message: string } & T) | { success: false; message: string };

async function send<T extends object>(path: string, method: string, body: unknown, fallback: string, done: string): Promise<Result<T>> {
    try {
        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}${path}`, { method, headers, cache: "no-store", ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { success: false, message: data.message || fallback };

        return { success: true, message: data.message || done, ...(data as T) };
    } catch (error) {
        console.error(`Erro interno (${method} ${path}):`, error);
        return { success: false, message: "Ocorreu um erro inesperado." };
    }
}

/** Todas as questões erradas do usuário (de qualquer assunto). */
export async function getAllWrongQuestionsAction() {
    return send<{ questions: WrongQuestion[] }>("/wrong-questions", "GET", undefined, "Falha ao buscar as questões.", "");
}

export async function getWrongQuestionsAction(topicId: string) {
    return send<{ questions: WrongQuestion[] }>(`/wrong-questions?topicId=${encodeURIComponent(topicId)}`, "GET", undefined, "Falha ao buscar as questões.", "");
}

/** Quantas questões pendentes cada assunto tem (id do assunto -> quantidade). */
export async function getWrongQuestionCountsAction(): Promise<Record<string, number>> {
    const result = await send<{ counts: Record<string, number> }>("/wrong-questions/counts", "GET", undefined, "Falha ao buscar as questões.", "");
    return result.success ? result.counts : {};
}

export async function createWrongQuestionAction(topicId: string, input: WrongQuestionInput) {
    return send<{ question: WrongQuestion }>("/wrong-questions", "POST", { topic_id: topicId, ...input }, "Falha da API ao salvar a questão.", "Questão salva!");
}

export async function updateWrongQuestionAction(id: string, input: WrongQuestionInput) {
    return send<{ question: WrongQuestion }>(`/wrong-questions/${id}`, "PUT", input, "Falha da API ao atualizar a questão.", "Questão atualizada!");
}

/** Resultado de rever a questão: acertou (resolvida) ou errou (continua pendente). */
export async function reviewWrongQuestionAction(id: string, correct: boolean) {
    return send<{ question: WrongQuestion }>(`/wrong-questions/${id}/review`, "POST", { correct }, "Falha da API ao registrar a revisão.", "Revisão registrada.");
}

export async function deleteWrongQuestionAction(id: string) {
    return send(`/wrong-questions/${id}`, "DELETE", undefined, "Falha da API ao excluir a questão.", "Questão removida.");
}
