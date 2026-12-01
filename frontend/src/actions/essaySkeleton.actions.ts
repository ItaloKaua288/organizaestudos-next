"use server";

import { getAuthHeaders, getBaseUrl } from "@/lib/api.utils";
import { EssaySkeleton, EssaySkeletonInput } from "@/types/essaySkeleton";
import { revalidatePath } from "next/cache";

type Result<T = object> = ({ success: true; message: string } & T) | { success: false; message: string };

export async function getSkeletonsAction(): Promise<EssaySkeleton[]> {
    try {
        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}/essay-skeletons`, { headers, cache: "no-store" });
        if (!res.ok) {
            const errorData = await res.json().catch(() => ({}));
            throw new Error(errorData.message || "Falha ao buscar os esqueletos na API.");
        }

        const data = await res.json();
        return data.skeletons ?? [];
    } catch (error) {
        console.error("Erro interno ao buscar os esqueletos:", error);
        throw new Error("Não foi possível carregar os esqueletos. Tente novamente mais tarde.");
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

export async function createSkeletonAction(input: EssaySkeletonInput) {
    return send<{ skeleton: EssaySkeleton }>("/essay-skeletons", "POST", input, "Falha da API ao salvar o esqueleto.", "Esqueleto salvo!");
}

export async function updateSkeletonAction(id: string, input: EssaySkeletonInput) {
    if (!id) return { success: false as const, message: "Esqueleto inválido." };
    return send<{ skeleton: EssaySkeleton }>(`/essay-skeletons/${id}`, "PUT", input, "Falha da API ao atualizar o esqueleto.", "Esqueleto atualizado!");
}

export async function deleteSkeletonAction(id: string) {
    if (!id) return { success: false as const, message: "Esqueleto inválido." };
    return send(`/essay-skeletons/${id}`, "DELETE", undefined, "Falha da API ao excluir o esqueleto.", "Esqueleto excluído.");
}
