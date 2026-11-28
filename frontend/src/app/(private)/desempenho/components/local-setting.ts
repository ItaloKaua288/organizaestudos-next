"use client";

import { useCallback, useSyncExternalStore } from "react";

const EVENT = "desempenho-setting-change";

const subscribe = (callback: () => void) => {
    window.addEventListener(EVENT, callback);
    window.addEventListener("storage", callback);
    return () => {
        window.removeEventListener(EVENT, callback);
        window.removeEventListener("storage", callback);
    };
};

/**
 * Texto guardado no localStorage deste navegador. No servidor e na hidratação devolve `fallback`.
 * Se o localStorage estiver indisponível, o valor vale só até recarregar a página.
 */
export function useLocalSetting(key: string, fallback = ""): [string, (value: string) => void] {
    const value = useSyncExternalStore(
        subscribe,
        () => {
            try {
                return localStorage.getItem(key) ?? fallback;
            } catch {
                return fallback;
            }
        },
        () => fallback
    );

    const setValue = useCallback(
        (next: string) => {
            try {
                if (next === "") localStorage.removeItem(key);
                else localStorage.setItem(key, next);
            } catch {
                // sem localStorage vale só até recarregar
            }
            window.dispatchEvent(new Event(EVENT));
        },
        [key]
    );

    return [value, setValue];
}
