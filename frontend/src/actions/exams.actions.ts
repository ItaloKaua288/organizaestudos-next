"use server";

import { getAuthHeaders, getBaseUrl } from "@/lib/api.utils";
import type { ExamDetail, SavedExam, SavedExamAnswer } from "@/types/exam";

type Result<T = object> = ({ success: true; message: string } & T) | { success: false; message: string };

async function send<T extends object>(path: string, method: string, body: unknown, fallback: string): Promise<Result<T>> {
    try {
        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}/exams${path}`, { method, headers, cache: "no-store", ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { success: false, message: data.message || fallback };

        return { ...(data as T), success: true, message: data.message ?? "" };
    } catch (error) {
        console.error(`Erro interno (${method} /exams${path}):`, error);
        return { success: false, message: "Ocorreu um erro inesperado." };
    }
}

export async function getExamsAction() {
    return send<{ exams: SavedExam[] }>("", "GET", undefined, "Falha ao buscar as provas salvas.");
}

export async function getExamAction(id: string) {
    return send<{ exam: ExamDetail }>(`/${encodeURIComponent(id)}`, "GET", undefined, "Falha ao abrir a prova.");
}

export async function saveExamAction(topicId: string, text: string, total: number) {
    return send<{ id: string }>("", "POST", { topic_id: topicId, text, total }, "Falha da API ao salvar a prova.");
}

export async function saveExamResultAction(id: string, correct: number, answered: number, answers?: SavedExamAnswer[]) {
    return send(`/${encodeURIComponent(id)}/result`, "PATCH", { correct, answered, ...(answers ? { answers } : {}) }, "Falha da API ao salvar o resultado.");
}

export async function deleteExamAction(id: string) {
    return send(`/${encodeURIComponent(id)}`, "DELETE", undefined, "Falha da API ao excluir a prova.");
}
