"use client";

import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type WheelItem = {
    label: string;
    content: React.ReactNode;
    active?: boolean;
    onSelect: () => void;
};

const HOLD_MS = 300;
const MOVE_TOLERANCE = 12;
const RADIUS = 104;
const DEAD_ZONE = 40;
const OUTER_LIMIT = 160;
const MARGIN = RADIUS + 36;

type Point = { x: number; y: number };

/** Qual ferramenta está na direção do ponteiro (null = no centro ou longe demais). */
function itemAt(center: Point, x: number, y: number, count: number): number | null {
    const dx = x - center.x;
    const dy = y - center.y;
    const distance = Math.hypot(dx, dy);
    if (distance < DEAD_ZONE || distance > OUTER_LIMIT) return null;

    // 0 fica no topo; segue no sentido horário.
    const turn = (Math.atan2(dy, dx) / (2 * Math.PI) + 1.25) % 1;
    return Math.round(turn * count) % count;
}

/**
 * Roleta de ferramentas: segurar o botão direito abre no lugar do mouse. Soltar sobre uma ferramenta a
 * escolhe; soltar no centro deixa a roleta aberta para clicar.
 */
export function ToolWheel({ items }: { items: WheelItem[] }) {
    const [center, setCenter] = useState<Point | null>(null);
    const [hover, setHover] = useState<number | null>(null);
    // Os ouvintes são registrados uma vez só (o cronômetro redesenha a tela a cada segundo).
    const itemsRef = useRef(items);
    const centerRef = useRef<Point | null>(null);

    useEffect(() => {
        itemsRef.current = items;
    });

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | null = null;
        let pressed: Point | null = null;

        const cancelHold = () => {
            if (timer) clearTimeout(timer);
            timer = null;
            pressed = null;
        };
        const open = (point: Point | null) => {
            centerRef.current = point;
            setCenter(point);
            setHover(null);
        };
        // Campos de texto e links continuam com o menu normal do navegador.
        const keepsBrowserMenu = (target: EventTarget | null) => target instanceof Element && Boolean(target.closest("input, textarea, a, [role=dialog]"));

        const down = (event: PointerEvent) => {
            if (centerRef.current) {
                event.preventDefault();
                return;
            }
            if (event.button !== 2 || event.pointerType !== "mouse" || keepsBrowserMenu(event.target)) return;

            pressed = { x: event.clientX, y: event.clientY };
            const { x, y } = pressed;
            timer = setTimeout(() => {
                timer = null;
                open({
                    x: Math.min(Math.max(x, MARGIN), window.innerWidth - MARGIN),
                    y: Math.min(Math.max(y, MARGIN), window.innerHeight - MARGIN),
                });
            }, HOLD_MS);
        };

        const move = (event: PointerEvent) => {
            if (centerRef.current) setHover(itemAt(centerRef.current, event.clientX, event.clientY, itemsRef.current.length));
            else if (pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > MOVE_TOLERANCE) cancelHold();
        };

        const up = (event: PointerEvent) => {
            cancelHold();
            if (!centerRef.current) return;

            const index = itemAt(centerRef.current, event.clientX, event.clientY, itemsRef.current.length);
            if (index !== null) itemsRef.current[index].onSelect();
            // Soltar o botão direito no centro mantém a roleta aberta; um clique fora das opções fecha.
            else if (event.button === 2) return;
            open(null);
        };

        // Em alguns sistemas o menu do navegador abre já ao apertar, por isso ele é bloqueado na prova.
        const menu = (event: MouseEvent) => {
            if (centerRef.current || !keepsBrowserMenu(event.target)) event.preventDefault();
        };
        const key = (event: KeyboardEvent) => {
            if (event.key === "Escape") open(null);
        };
        const dismiss = () => {
            cancelHold();
            open(null);
        };

        window.addEventListener("pointerdown", down, true);
        window.addEventListener("pointermove", move, true);
        window.addEventListener("pointerup", up, true);
        window.addEventListener("contextmenu", menu);
        window.addEventListener("keydown", key);
        window.addEventListener("blur", dismiss);
        return () => {
            cancelHold();
            window.removeEventListener("pointerdown", down, true);
            window.removeEventListener("pointermove", move, true);
            window.removeEventListener("pointerup", up, true);
            window.removeEventListener("contextmenu", menu);
            window.removeEventListener("keydown", key);
            window.removeEventListener("blur", dismiss);
        };
    }, []);

    if (!center) return null;

    return (
        <div className="fixed inset-0 z-[60] select-none">
            <div className="absolute size-0" style={{ left: center.x, top: center.y }}>
                <div aria-hidden className="glass-popover absolute rounded-full" style={{ width: (RADIUS + 34) * 2, height: (RADIUS + 34) * 2, left: -(RADIUS + 34), top: -(RADIUS + 34) }} />
                <div className="absolute -top-9 -left-9 flex size-18 flex-col items-center justify-center rounded-full border text-center text-[11px] leading-tight text-muted-foreground">
                    {hover === null ? <X className="size-4" aria-label="Fechar" /> : <span className="px-1 font-medium text-foreground">{items[hover].label}</span>}
                </div>
                <div role="menu" aria-label="Roleta de ferramentas">
                    {items.map((item, index) => {
                        const angle = (index / items.length) * 2 * Math.PI - Math.PI / 2;
                        return (
                            <button
                                key={item.label}
                                type="button"
                                role="menuitem"
                                aria-label={item.label}
                                className={cn(
                                    "absolute flex size-12 cursor-pointer items-center justify-center rounded-full border bg-background/70 transition-transform",
                                    item.active && "border-primary ring-2 ring-primary",
                                    hover === index && "scale-115 bg-primary/25"
                                )}
                                style={{ left: Math.cos(angle) * RADIUS - 24, top: Math.sin(angle) * RADIUS - 24 }}
                            >
                                {item.content}
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
