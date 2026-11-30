"use server";

import { getAuthHeaders, getBaseUrl } from "@/lib/api.utils";
import { Essay, EssayCriterionDefinition, EssayInput, EssaysState } from "@/types/essay";
import { revalidatePath } from "next/cache";

type Result<T = object> = ({ success: true; message: string } & T) | { success: false; message: string };

export async function getEssaysAction(): Promise<EssaysState> {
    try {
        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}/essays`, { headers, cache: "no-store" });
        if (!res.ok) {
            const errorData = await res.json().catch(() => ({}));
            throw new Error(errorData.message || "Falha ao buscar as redações na API.");
        }

        const data = await res.json();
        return { essays: data.essays ?? [], criteria: data.criteria ?? [], isDefaultCriteria: !!data.isDefaultCriteria };
    } catch (error) {
        console.error("Erro interno ao buscar as redações:", error);
        throw new Error("Não foi possível carregar as redações. Tente novamente mais tarde.");
    }
}

async function send<T extends object>(path: string, method: string, body: unknown, fallback: string, done: string): Promise<Result<T>> {
    try {
        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}${path}`, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { success: false, message: data.message || fallback };

        revalidatePath("/redacao");
        return { success: true, message: data.message || done, ...(data as T) };
    } catch (error) {
        console.error(`Erro interno (${method} ${path}):`, error);
        return { success: false, message: "Ocorreu um erro inesperado." };
    }
}

export async function createEssayAction(input: EssayInput) {
    return send<{ essay: Essay }>("/essays", "POST", input, "Falha da API ao registrar a redação.", "Redação registrada!");
}

export async function updateEssayAction(id: string, input: EssayInput) {
    if (!id) return { success: false as const, message: "Redação inválida." };
    return send<{ essay: Essay }>(`/essays/${id}`, "PUT", input, "Falha da API ao atualizar a redação.", "Redação atualizada!");
}

export async function deleteEssayAction(id: string) {
    if (!id) return { success: false as const, message: "Redação inválida." };
    return send(`/essays/${id}`, "DELETE", undefined, "Falha da API ao excluir a redação.", "Redação excluída.");
}

export async function updateEssayCriteriaAction(criteria: EssayCriterionDefinition[]) {
    return send<{ criteria: EssayCriterionDefinition[] }>("/essays/criteria", "PUT", { criteria }, "Falha da API ao salvar os critérios.", "Critérios salvos!");
}
