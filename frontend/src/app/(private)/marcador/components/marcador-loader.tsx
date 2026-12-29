"use client";

import dynamic from "next/dynamic";

// A prova em andamento fica salva no navegador, então a tela só é montada no cliente.
export const MarcadorLoader = dynamic(() => import("./marcador-client").then((m) => m.MarcadorClient), {
    ssr: false,
    loading: () => <div className="h-72 animate-pulse rounded-2xl bg-foreground/10" aria-label="Carregando o marcador" />,
});
