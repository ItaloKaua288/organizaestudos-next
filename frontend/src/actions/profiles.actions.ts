"use server";

import { getAuthHeaders, getBaseUrl } from "@/lib/api.utils";
import { PROFILE_COOKIE } from "@/lib/profile-cookie";
import { validateCustomIntervals } from "@/lib/review-interval";
import { CustomIntervals, Profile, ProfileActionResult, ProfilesState, ReviewSpacing } from "@/types/profile";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

const ONE_YEAR = 60 * 60 * 24 * 365;

async function setActiveProfileCookie(profileId: string) {
    const cookieStore = await cookies();
    cookieStore.set(PROFILE_COOKIE, profileId, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: ONE_YEAR,
    });
}

// Tudo que depende das matérias do perfil precisa ser recarregado quando o perfil muda.
function revalidateEverything() {
    revalidatePath("/", "layout");
}

export async function getProfilesAction(): Promise<ProfilesState> {
    try {
        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}/profiles`, { headers, cache: "no-store" });

        if (!res.ok) return { profiles: [], activeProfileId: null };

        const data = await res.json();
        return {
            profiles: (data.profiles ?? []) as Profile[],
            activeProfileId: data.activeProfileId ?? null,
        };
    } catch (error) {
        console.error("Erro interno ao buscar os perfis:", error);
        return { profiles: [], activeProfileId: null };
    }
}

/** Modo de espaçamento da 3ª revisão do perfil ativo (padrão quando não há perfil). */
export async function getActiveReviewSpacing(): Promise<{ spacing: ReviewSpacing; custom: CustomIntervals | null; boost: boolean }> {
    const { profiles, activeProfileId } = await getProfilesAction();
    const active = profiles.find((profile) => profile.id === activeProfileId);
    return { spacing: active?.reviewSpacing ?? "padrao", custom: active?.reviewCustomIntervals ?? null, boost: active?.reviewPriorityBoost !== false };
}

export async function switchProfileAction(profileId: string): Promise<ProfileActionResult> {
    try {
        if (!profileId) return { success: false, message: "Perfil inválido." };

        // Confirma na API que o perfil existe e é do usuário antes de gravar o cookie.
        const baseUrl = await getBaseUrl();
        const headers = { ...(await getAuthHeaders()), "x-profile-id": profileId };
        const res = await fetch(`${baseUrl}/profiles`, { headers, cache: "no-store" });
        const data = await res.json().catch(() => ({}));

        if (!res.ok || data.activeProfileId !== profileId) {
            return { success: false, message: "Perfil não encontrado." };
        }

        await setActiveProfileCookie(profileId);
        revalidateEverything();

        return { success: true, message: "Perfil alterado!" };
    } catch (error) {
        console.error("Erro interno ao trocar de perfil:", error);
        return { success: false, message: "Ocorreu um erro inesperado." };
    }
}

export async function createProfileAction(name: string): Promise<ProfileActionResult> {
    try {
        const trimmed = name.trim();
        if (!trimmed) return { success: false, message: "O nome do perfil é obrigatório." };

        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}/profiles`, {
            method: "POST",
            headers,
            body: JSON.stringify({ name: trimmed }),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) return { success: false, message: data.message || "Falha da API ao criar o perfil." };

        // O perfil recém-criado já vira o perfil ativo.
        await setActiveProfileCookie(data.profile.id);
        revalidateEverything();

        return { success: true, message: "Perfil criado com sucesso!", profile: data.profile };
    } catch (error) {
        console.error("Erro interno ao criar perfil:", error);
        return { success: false, message: "Ocorreu um erro inesperado." };
    }
}

export async function renameProfileAction(profileId: string, name: string): Promise<ProfileActionResult> {
    try {
        const trimmed = name.trim();
        if (!trimmed) return { success: false, message: "O nome do perfil é obrigatório." };

        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}/profiles/${profileId}`, {
            method: "PUT",
            headers,
            body: JSON.stringify({ name: trimmed }),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) return { success: false, message: data.message || "Falha da API ao renomear o perfil." };

        revalidateEverything();

        return { success: true, message: "Perfil renomeado com sucesso!", profile: data.profile };
    } catch (error) {
        console.error("Erro interno ao renomear perfil:", error);
        return { success: false, message: "Ocorreu um erro inesperado." };
    }
}

/** Define (AAAA-MM-DD) ou remove (null) a data da prova do perfil. */
export async function updateProfileExamDateAction(profileId: string, examDate: string | null): Promise<ProfileActionResult> {
    try {
        if (!profileId) return { success: false, message: "Perfil inválido." };
        if (examDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) {
            return { success: false, message: "Informe uma data válida." };
        }

        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}/profiles/${profileId}`, {
            method: "PUT",
            headers,
            body: JSON.stringify({ examDate }),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) return { success: false, message: data.message || "Falha da API ao salvar a data da prova." };

        revalidateEverything();

        return { success: true, message: data.message || "Data da prova salva!", profile: data.profile };
    } catch (error) {
        console.error("Erro interno ao salvar a data da prova:", error);
        return { success: false, message: "Ocorreu um erro inesperado." };
    }
}

/** Define (inteiro de 1 a 200) ou remove (null) o limite diário de revisões do perfil. */
export async function updateProfileReviewLimitAction(profileId: string, limit: number | null): Promise<ProfileActionResult> {
    try {
        if (!profileId) return { success: false, message: "Perfil inválido." };
        if (limit !== null && (!Number.isInteger(limit) || limit < 1 || limit > 200)) {
            return { success: false, message: "Informe um número inteiro de 1 a 200." };
        }

        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}/profiles/${profileId}`, {
            method: "PUT",
            headers,
            body: JSON.stringify({ reviewDailyLimit: limit }),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) return { success: false, message: data.message || "Falha da API ao salvar o limite diário." };

        revalidateEverything();

        return { success: true, message: data.message || "Limite diário salvo!", profile: data.profile };
    } catch (error) {
        console.error("Erro interno ao salvar o limite diário de revisões:", error);
        return { success: false, message: "Ocorreu um erro inesperado." };
    }
}

/** Define o modo de espaçamento da 3ª revisão do perfil (curto, padrão ou longo). */
export async function updateProfileReviewSpacingAction(
    profileId: string,
    spacing: ReviewSpacing,
    custom?: CustomIntervals,
    boost?: boolean
): Promise<ProfileActionResult> {
    try {
        if (!profileId) return { success: false, message: "Perfil inválido." };
        if (!["muito_curto", "curto", "padrao", "longo", "personalizado"].includes(spacing)) return { success: false, message: "Modo de espaçamento inválido." };
        if (spacing === "personalizado") {
            const problem = custom ? validateCustomIntervals(custom) : "Informe os dias de cada avaliação.";
            if (problem) return { success: false, message: problem };
        }

        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}/profiles/${profileId}`, {
            method: "PUT",
            headers,
            body: JSON.stringify({
                reviewSpacing: spacing,
                ...(spacing === "personalizado" ? { reviewCustomIntervals: custom } : {}),
                ...(boost !== undefined ? { reviewPriorityBoost: boost } : {}),
            }),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) return { success: false, message: data.message || "Falha da API ao salvar o espaçamento." };

        revalidateEverything();

        return { success: true, message: data.message || "Espaçamento das revisões salvo!", profile: data.profile };
    } catch (error) {
        console.error("Erro interno ao salvar o espaçamento das revisões:", error);
        return { success: false, message: "Ocorreu um erro inesperado." };
    }
}

/** Define o limite de acerto (30 a 90%) abaixo do qual um assunto é sugerido como difícil. */
export async function updateProfileDifficultyThresholdAction(profileId: string, threshold: number): Promise<ProfileActionResult> {
    try {
        if (!profileId) return { success: false, message: "Perfil inválido." };
        if (!Number.isInteger(threshold) || threshold < 30 || threshold > 90) {
            return { success: false, message: "Use um limite de acerto inteiro entre 30% e 90%." };
        }

        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}/profiles/${profileId}`, {
            method: "PUT",
            headers,
            body: JSON.stringify({ difficultyThreshold: threshold }),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) return { success: false, message: data.message || "Falha da API ao salvar o limite." };

        revalidateEverything();

        return { success: true, message: "Limite de acerto salvo!", profile: data.profile };
    } catch (error) {
        console.error("Erro interno ao salvar o limite de acerto:", error);
        return { success: false, message: "Ocorreu um erro inesperado." };
    }
}

export async function deleteProfileAction(profileId: string): Promise<ProfileActionResult> {
    try {
        const baseUrl = await getBaseUrl();
        const headers = await getAuthHeaders();

        const res = await fetch(`${baseUrl}/profiles/${profileId}`, { method: "DELETE", headers });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) return { success: false, message: data.message || "Falha da API ao excluir o perfil." };

        // Se o perfil excluído era o ativo, o cookie fica inválido e a API volta para o primeiro perfil.
        const cookieStore = await cookies();
        if (cookieStore.get(PROFILE_COOKIE)?.value === profileId) cookieStore.delete(PROFILE_COOKIE);

        revalidateEverything();

        return { success: true, message: "Perfil excluído com sucesso." };
    } catch (error) {
        console.error("Erro interno ao excluir perfil:", error);
        return { success: false, message: "Ocorreu um erro inesperado." };
    }
}
