"use server";

import { getAuthHeaders, getBaseUrl } from "@/lib/api.utils";
import { Repertoire, RepertoireInput } from "@/types/repertoire";
import { revalidatePath } from "next/cache";

type Result<T = object> = ({ success: true; message: string } & T) | { success: false; message: string };

export async function getRepertoiresAction(): Promise<Repertoire[]> {
    try {
        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}/repertoires`, { headers, cache: "no-store" });
        if (!res.ok) {
            const errorData = await res.json().catch(() => ({}));
            throw new Error(errorData.message || "Falha ao buscar o repertório na API.");
        }

        const data = await res.json();
        return data.repertoires ?? [];
    } catch (error) {
        console.error("Erro interno ao buscar o repertório:", error);
        throw new Error("Não foi possível carregar o repertório. Tente novamente mais tarde.");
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

export async function createRepertoireAction(input: RepertoireInput) {
    return send<{ repertoire: Repertoire }>("/repertoires", "POST", input, "Falha da API ao salvar o repertório.", "Repertório salvo!");
}

export async function updateRepertoireAction(id: string, input: RepertoireInput) {
    if (!id) return { success: false as const, message: "Repertório inválido." };
    return send<{ repertoire: Repertoire }>(`/repertoires/${id}`, "PUT", input, "Falha da API ao atualizar o repertório.", "Repertório atualizado!");
}

export async function deleteRepertoireAction(id: string) {
    if (!id) return { success: false as const, message: "Repertório inválido." };
    return send(`/repertoires/${id}`, "DELETE", undefined, "Falha da API ao excluir o repertório.", "Repertório excluído.");
}
