"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Calculator as CalculatorIcon, Eraser, Highlighter, MousePointer2, PencilLine, Redo2, Trash2, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Calculator } from "./calculator";
import { ToolWheel, type WheelItem } from "./tool-wheel";

/** Um traço preso a uma questão, em posições relativas ao cartão dela (acompanha a rolagem). */
export type Stroke = {
    c: string;
    /** Borracha. */
    e: boolean;
    /** Marca-texto. */
    m: boolean;
    /** Índice da questão. */
    a: number;
    w: number;
    h: number;
    p: [number, number][];
};

const COLORS = [
    { value: "#2f7df6", label: "Azul" },
    { value: "#e5484d", label: "Vermelho" },
    { value: "#22a06b", label: "Verde" },
];
const HIGHLIGHT = "#ffd60a";

type Tool = { kind: "pen"; color: string } | { kind: "marker" } | { kind: "eraser" };

type Props = {
    listRef: React.RefObject<HTMLDivElement | null>;
    initial: Stroke[];
    onChange: (strokes: Stroke[]) => void;
};

function ToolButton({ label, hint, pressed = false, onClick, children }: { label: string; hint: string; pressed?: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
        <Button variant="ghost" size="icon" aria-label={label} title={`${label} (${hint})`} aria-pressed={pressed} onClick={onClick} className={cn("glass-popover rounded-full", pressed && "ring-3 ring-primary")}>
            {children}
        </Button>
    );
}

/** Rabiscos por cima da prova: caneta, marca-texto e borracha. */
export function DrawingLayer({ listRef, initial, onChange }: Props) {
    const [active, setActive] = useState(false);
    const [calculating, setCalculating] = useState(false);
    const [tool, setTool] = useState<Tool>({ kind: "pen", color: COLORS[0].value });
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const strokes = useRef<Stroke[]>(initial);
    const current = useRef<Stroke | null>(null);
    const fingers = useRef(new Map<number, number>());
    const middle = useRef(0);
    // Estados anteriores dos rabiscos (para desfazer) e os desfeitos (para refazer).
    const past = useRef<Stroke[][]>(initial.map((_, index) => initial.slice(0, index)));
    const future = useRef<Stroke[][]>([]);
    const goKeyAt = useRef(0);

    const card = useCallback((index: number) => listRef.current?.children[index], [listRef]);

    const paint = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas || !canvas.clientWidth) return;
        const ratio = window.devicePixelRatio || 1;
        canvas.width = canvas.clientWidth * ratio;
        canvas.height = canvas.clientHeight * ratio;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.scale(ratio, ratio);
        ctx.lineCap = ctx.lineJoin = "round";

        for (const stroke of strokes.current) {
            const box = card(stroke.a)?.getBoundingClientRect();
            if (!box) continue;
            const sx = box.width / stroke.w;
            const sy = Math.abs(box.width - stroke.w) < 1 ? 1 : box.height / stroke.h;
            ctx.globalCompositeOperation = stroke.e ? "destination-out" : "source-over";
            ctx.strokeStyle = stroke.c;
            ctx.lineWidth = stroke.e ? 24 : stroke.m ? 18 : 3;
            ctx.globalAlpha = stroke.m && !stroke.e ? 0.4 : 1;
            ctx.beginPath();
            stroke.p.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](box.left + x * sx, box.top + y * sy));
            const [lastX, lastY] = stroke.p[stroke.p.length - 1];
            ctx.lineTo(box.left + lastX * sx + 0.1, box.top + lastY * sy);
            ctx.stroke();
        }
    }, [card]);

    useEffect(() => {
        paint();
        window.addEventListener("scroll", paint, { passive: true });
        window.addEventListener("resize", paint);
        // Menu recolhido, correção exibida etc. mudam o tamanho da prova.
        const observer = new ResizeObserver(paint);
        if (listRef.current) observer.observe(listRef.current);
        return () => {
            window.removeEventListener("scroll", paint);
            window.removeEventListener("resize", paint);
            observer.disconnect();
        };
    }, [paint, listRef]);

    const nearestCard = (y: number) => {
        let best = 0;
        let distance = Infinity;
        Array.from(listRef.current?.children ?? []).forEach((child, index) => {
            const box = child.getBoundingClientRect();
            const gap = Math.max(box.top - y, y - box.bottom, 0);
            if (gap < distance) {
                distance = gap;
                best = index;
            }
        });
        return best;
    };

    const addPoint = (stroke: Stroke, event: React.PointerEvent) => {
        const box = card(stroke.a)?.getBoundingClientRect();
        if (box) stroke.p.push([Math.round(event.clientX - box.left), Math.round(event.clientY - box.top)]);
    };

    const average = () => [...fingers.current.values()].reduce((sum, y) => sum + y, 0) / fingers.current.size;

    const start = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (event.button) return;
        event.currentTarget.setPointerCapture(event.pointerId);

        // Com dois dedos, rola a página em vez de desenhar.
        if (event.pointerType === "touch") {
            fingers.current.set(event.pointerId, event.clientY);
            if (fingers.current.size > 1) {
                if (current.current) strokes.current = past.current.pop() ?? [];
                current.current = null;
                middle.current = average();
                paint();
                return;
            }
        }

        const index = nearestCard(event.clientY);
        const box = card(index)?.getBoundingClientRect();
        if (!box) return;
        const stroke: Stroke = {
            c: tool.kind === "marker" ? HIGHLIGHT : tool.kind === "pen" ? tool.color : "#000",
            e: tool.kind === "eraser",
            m: tool.kind === "marker",
            a: index,
            w: box.width,
            h: box.height,
            p: [],
        };
        addPoint(stroke, event);
        past.current.push(strokes.current);
        future.current = [];
        current.current = stroke;
        strokes.current = [...strokes.current, stroke];
        paint();
    };

    const move = (event: React.PointerEvent) => {
        if (fingers.current.has(event.pointerId)) {
            fingers.current.set(event.pointerId, event.clientY);
            if (fingers.current.size > 1) {
                const next = average();
                window.scrollBy(0, middle.current - next);
                middle.current = next;
                return;
            }
        }
        if (current.current) {
            addPoint(current.current, event);
            paint();
        }
    };

    const end = (event: React.PointerEvent) => {
        fingers.current.delete(event.pointerId);
        if (!current.current) return;
        current.current = null;
        onChange(strokes.current);
    };

    const show = (next: Stroke[]) => {
        strokes.current = next;
        paint();
        onChange(next);
    };

    const undo = () => {
        const previous = past.current.pop();
        if (!previous) return;
        future.current.push(strokes.current);
        show(previous);
    };

    const redo = () => {
        const next = future.current.pop();
        if (!next) return;
        past.current.push(strokes.current);
        show(next);
    };

    const clear = () => {
        if (strokes.current.length === 0) return;
        past.current.push(strokes.current);
        future.current = [];
        show([]);
    };

    const choose = (next: Tool) => {
        setTool(next);
        setActive(true);
    };

    // Atalhos (a lista aparece com "?"). Sem lista de dependências: sempre usa o estado atual.
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
            if (document.querySelector('[role="dialog"]') || event.altKey) return;

            const key = event.key.toLowerCase();

            if (event.ctrlKey || event.metaKey) {
                if (key === "z" && !event.shiftKey) undo();
                else if (key === "y" || (key === "z" && event.shiftKey)) redo();
                else return;
                event.preventDefault();
                return;
            }

            if (event.repeat) return;

            // Depois de "G", a letra seguinte é do atalho de navegação do site.
            if (key === "g") {
                goKeyAt.current = event.timeStamp;
                return;
            }
            if (goKeyAt.current && event.timeStamp - goKeyAt.current < 1500) {
                goKeyAt.current = 0;
                return;
            }

            if (key === "r") setActive((value) => !value);
            else if (key === "escape") setActive(false);
            else if (key === "c") setCalculating((value) => !value);
            else if (key === "m") choose({ kind: "marker" });
            else if (key === "b") choose({ kind: "eraser" });
            else if (key === "delete") clear();
            else if (COLORS[Number(key) - 1]) choose({ kind: "pen", color: COLORS[Number(key) - 1].value });
            else return;
            event.preventDefault();
        };

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    });

    const dot = (color: string) => <span className="size-6 rounded-full" style={{ backgroundColor: color }} />;
    // As funções só rodam ao escolher um item, nunca durante a renderização.
    const wheel: WheelItem[] = [
        ...COLORS.map((color) => ({
            label: color.label,
            content: dot(color.value),
            active: active && tool.kind === "pen" && tool.color === color.value,
            onSelect: () => choose({ kind: "pen", color: color.value }),
        })),
        { label: "Marca-texto", content: <Highlighter className="size-5" />, active: active && tool.kind === "marker", onSelect: () => choose({ kind: "marker" }) },
        { label: "Borracha", content: <Eraser className="size-5" />, active: active && tool.kind === "eraser", onSelect: () => choose({ kind: "eraser" }) },
        { label: "Desfazer", content: <Undo2 className="size-5" />, onSelect: () => undo() },
        { label: "Refazer", content: <Redo2 className="size-5" />, onSelect: () => redo() },
        { label: "Apagar tudo", content: <Trash2 className="size-5" />, onSelect: () => clear() },
        { label: "Calculadora", content: <CalculatorIcon className="size-5" />, active: calculating, onSelect: () => setCalculating((value) => !value) },
        { label: "Cursor", content: <MousePointer2 className="size-5" />, active: !active, onSelect: () => setActive(false) },
    ];

    return (
        <>
            <ToolWheel items={wheel} />
            {calculating && <Calculator onClose={() => setCalculating(false)} />}
            <canvas
                ref={canvasRef}
                aria-hidden
                onPointerDown={start}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
                className={cn("fixed inset-0 z-30 h-full w-full", active ? "cursor-crosshair touch-none" : "pointer-events-none")}
            />
            {/* No canto de baixo: em cima fica a barra de navegação. */}
            <div className="fixed right-3 bottom-60 z-40 flex flex-col-reverse items-center gap-2 xl:bottom-6">
                <ToolButton label={active ? "Parar de rabiscar" : "Rabiscar"} hint="R" pressed={active} onClick={() => setActive((value) => !value)}>
                    <PencilLine aria-hidden />
                </ToolButton>
                <ToolButton label="Calculadora" hint="C" pressed={calculating} onClick={() => setCalculating((value) => !value)}>
                    <CalculatorIcon aria-hidden />
                </ToolButton>
                {active && (
                    <>
                        {COLORS.map((color, index) => {
                            const pressed = tool.kind === "pen" && tool.color === color.value;
                            return (
                                <button
                                    key={color.value}
                                    type="button"
                                    aria-label={color.label}
                                    title={`${color.label} (${index + 1})`}
                                    aria-pressed={pressed}
                                    onClick={() => setTool({ kind: "pen", color: color.value })}
                                    className={cn("size-7 cursor-pointer rounded-full border-2 border-background outline-none focus-visible:ring-3 focus-visible:ring-ring/60", pressed && "ring-3 ring-primary")}
                                    style={{ backgroundColor: color.value }}
                                />
                            );
                        })}
                        <ToolButton label="Marca-texto" hint="M" pressed={tool.kind === "marker"} onClick={() => setTool({ kind: "marker" })}><Highlighter aria-hidden /></ToolButton>
                        <ToolButton label="Borracha" hint="B" pressed={tool.kind === "eraser"} onClick={() => setTool({ kind: "eraser" })}><Eraser aria-hidden /></ToolButton>
                        <ToolButton label="Desfazer" hint="Ctrl+Z" onClick={() => undo()}><Undo2 aria-hidden /></ToolButton>
                        <ToolButton label="Apagar rabiscos" hint="Delete" onClick={() => clear()}><Trash2 aria-hidden /></ToolButton>
                    </>
                )}
            </div>
        </>
    );
}
