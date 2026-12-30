"use client";

import { Button } from "@/components/ui/button";
import { calculate, formatResult } from "@/lib/calculator";
import { cn } from "@/lib/utils";
import { GripHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const KEYS = ["C", "(", ")", "⌫", "√", "^", "!", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ",", "%", "="];
const WIDTH = 256;

export function Calculator({ onClose }: { onClose: () => void }) {
    const [expression, setExpression] = useState("");
    const [error, setError] = useState(false);
    // null = posição inicial, no canto de baixo à esquerda.
    const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const grab = useRef<{ x: number; y: number } | null>(null);

    useEffect(() => {
        inputRef.current?.focus();
    }, []);

    const result = calculate(expression);

    const change = (next: string) => {
        setExpression(next);
        setError(false);
    };

    const solve = () => {
        if (result !== null) change(formatResult(result));
        else if (expression) setError(true);
    };

    const press = (key: string) => {
        if (key === "=") solve();
        else if (key === "C") change("");
        else if (key === "⌫") change(expression.slice(0, -1));
        else change(expression + key);
    };

    const drag = (event: React.PointerEvent) => {
        if (!grab.current || !panelRef.current) return;
        const { offsetWidth, offsetHeight } = panelRef.current;
        setPosition({
            x: Math.min(Math.max(event.clientX - grab.current.x, 0), window.innerWidth - offsetWidth),
            y: Math.min(Math.max(event.clientY - grab.current.y, 0), window.innerHeight - offsetHeight),
        });
    };

    return (
        <div
            ref={panelRef}
            role="group"
            aria-label="Calculadora"
            className={cn("glass-popover fixed z-50 flex flex-col gap-2 rounded-2xl p-3", !position && "bottom-56 left-3 xl:bottom-20")}
            style={{ width: WIDTH, ...(position ? { left: position.x, top: position.y } : {}) }}
            onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                event.stopPropagation();
                onClose();
            }}
        >
            <div
                className="flex cursor-move touch-none items-center justify-between gap-2 select-none"
                onPointerDown={(event) => {
                    if (event.button || !panelRef.current || (event.target as Element).closest("button")) return;
                    const box = panelRef.current.getBoundingClientRect();
                    grab.current = { x: event.clientX - box.left, y: event.clientY - box.top };
                    event.currentTarget.setPointerCapture(event.pointerId);
                }}
                onPointerMove={drag}
                onPointerUp={() => (grab.current = null)}
                onPointerCancel={() => (grab.current = null)}
            >
                <span className="flex items-center gap-1.5 text-sm font-medium">
                    <GripHorizontal className="size-4 text-muted-foreground" aria-hidden /> Calculadora
                </span>
                <Button variant="ghost" size="icon-sm" aria-label="Fechar calculadora" title="Fechar (Esc)" onClick={onClose}>
                    <X aria-hidden />
                </Button>
            </div>

            <div className="rounded-xl border bg-foreground/5 px-3 py-2 text-right">
                <input
                    ref={inputRef}
                    value={expression}
                    onChange={(event) => change(event.target.value.replace(/\*/g, "×").replace(/\//g, "÷").replace(/-/g, "−"))}
                    onKeyDown={(event) => {
                        if ((event.key === "Enter" && !event.ctrlKey && !event.metaKey) || event.key === "=") {
                            event.preventDefault();
                            solve();
                        }
                    }}
                    inputMode="none"
                    aria-label="Conta"
                    placeholder="0"
                    className="w-full bg-transparent text-right text-lg tabular-nums outline-none"
                />
                <p aria-live="polite" className={cn("h-4 text-xs tabular-nums", error ? "text-destructive" : "text-muted-foreground")}>
                    {error ? "Conta inválida" : result !== null && formatResult(result) !== expression ? `= ${formatResult(result)}` : ""}
                </p>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
                {KEYS.map((key) => (
                    <Button
                        key={key}
                        variant={key === "=" ? "default" : "outline"}
                        className="tabular-nums"
                        aria-label={key === "⌫" ? "Apagar último" : key === "C" ? "Limpar" : undefined}
                        // Mantém o foco no visor, para continuar digitando pelo teclado.
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={() => press(key)}
                    >
                        {key}
                    </Button>
                ))}
            </div>
        </div>
    );
}
