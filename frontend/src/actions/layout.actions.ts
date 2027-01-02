"use server";

import { getAuthHeaders, getBaseUrl } from "@/lib/api.utils";
import { PREF_COOKIES, readPrefs, serializePref, type AppearancePrefs } from "@/lib/layout-preference";
import { cookies } from "next/headers";

const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * Preferências salvas na conta. `null` quando não foi possível consultar (sem login ou API fora do ar),
 * para não confundir com uma conta que nunca salvou nada (`{}`).
 */
export async function getAppearanceAction(): Promise<Partial<AppearancePrefs> | null> {
    try {
        const res = await fetch(`${await getBaseUrl()}/users/appearance`, { headers: await getAuthHeaders(), cache: "no-store" });
        if (!res.ok) return null;
        const data = await res.json();
        return (data.appearance ?? {}) as Partial<AppearancePrefs>;
    } catch (error) {
        console.error("Erro interno ao buscar a aparência:", error);
        return null;
    }
}

/** Salva preferências de aparência (layout, lado, recolhida, densidade, largura) na conta e nos cookies. */
export async function setAppearanceAction(patch: Partial<AppearancePrefs>): Promise<{ success: boolean }> {
    const cookieStore = await cookies();

    // Valida passando por readPrefs: valores inválidos viram o padrão, nunca chegam ao cookie.
    const incoming = new Map<string, string>();
    for (const key of Object.keys(PREF_COOKIES) as (keyof AppearancePrefs)[]) {
        if (patch[key] !== undefined) incoming.set(PREF_COOKIES[key], serializePref(key, patch[key]));
    }
    const safe = readPrefs((name) => incoming.get(name));

    if (cookieStore.get("token")) {
        const changes = Object.fromEntries(
            (Object.keys(PREF_COOKIES) as (keyof AppearancePrefs)[])
                .filter((key) => patch[key] !== undefined)
                .map((key) => [key, safe[key]])
        );
        try {
            const res = await fetch(`${await getBaseUrl()}/users/appearance`, {
                method: "PUT",
                headers: await getAuthHeaders(),
                body: JSON.stringify(changes),
            });
            if (!res.ok) return { success: false };
        } catch (error) {
            console.error("Erro interno ao salvar a aparência:", error);
            return { success: false };
        }
    }

    for (const key of Object.keys(PREF_COOKIES) as (keyof AppearancePrefs)[]) {
        if (patch[key] === undefined) continue;
        cookieStore.set(PREF_COOKIES[key], serializePref(key, safe[key]), {
            path: "/",
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            maxAge: ONE_YEAR,
        });
    }
    return { success: true };
}
