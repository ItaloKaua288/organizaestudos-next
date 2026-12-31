"use client";

import { cn } from "@/lib/utils";
import { useRef, useState } from "react";

const MIN = 240;
const MAX = 640;
// Cada painel usa no máximo 40% da tela, para sobrar espaço para a folha.
const clamp = (width: number) => Math.round(Math.max(MIN, Math.min(width, MAX, window.innerWidth * 0.4)));

type Props = {
    /** Nome do painel (também identifica a largura salva neste navegador). */
    label: string;
    open: boolean;
    defaultWidth: number;
    className?: string;
    children: React.ReactNode;
};

/** Painel lateral que muda de largura arrastando a borda (telas grandes). */
export function ResizablePanel({ label, open, defaultWidth, className, children }: Props) {
    const key = `essay-panel-width:${label}`;
    const [width, setWidth] = useState(() => {
        try { return Number(localStorage.getItem(key)) || defaultWidth; } catch { return defaultWidth; }
    });
    const content = useRef<HTMLDivElement>(null);
    const drag = useRef({ x: 0, width: 0 });

    const resize = (next: number) => {
        const value = clamp(next);
        setWidth(value);
        try { localStorage.setItem(key, String(value)); } catch {}
    };

    if (!open) return null;

    return (
        <div className={cn("flex shrink-0 flex-col border-b lg:min-h-0 lg:flex-row lg:border-b-0", className)}>
            <div className="hidden w-2 shrink-0 border-l lg:block">
                <div role="separator" tabIndex={0} aria-orientation="vertical" aria-label={`Largura do painel ${label}`} aria-valuenow={width} aria-valuemin={MIN} aria-valuemax={MAX}
                    title="Arraste para redimensionar (duplo clique volta ao padrão)"
                    className="h-full w-full cursor-col-resize touch-none select-none transition-colors outline-none hover:bg-primary/40 focus-visible:bg-primary/60 active:bg-primary/60"
                    onPointerDown={(event) => {
                        if (event.button !== 0) return;
                        event.preventDefault();
                        event.currentTarget.setPointerCapture(event.pointerId);
                        drag.current = { x: event.clientX, width: content.current!.offsetWidth };
                    }}
                    onPointerMove={(event) => {
                        if (event.currentTarget.hasPointerCapture(event.pointerId)) resize(drag.current.width + drag.current.x - event.clientX);
                    }}
                    onDoubleClick={() => resize(defaultWidth)}
                    onKeyDown={(event) => {
                        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                        event.preventDefault();
                        resize(content.current!.offsetWidth + (event.key === "ArrowLeft" ? 24 : -24));
                    }} />
            </div>
            <div ref={content} className="flex min-h-0 min-w-0 flex-col lg:w-[min(var(--panel-width),40vw)]" style={{ "--panel-width": `${width}px` } as React.CSSProperties}>
                {children}
            </div>
        </div>
    );
}
