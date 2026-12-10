"use client";

import { updateTopicPriorityAction } from "@/actions/topics.actions";
import { PRIORITIES, isPrioritized, priorityLabel } from "@/lib/topic-priority";
import { describeFailure, toastError } from "@/lib/toast-feedback";
import { cn } from "@/lib/utils";
import type { TopicPriority } from "@/types/topic";
import { Flag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";

const MARK_COLOR: Record<TopicPriority, string> = {
    NORMAL: "",
    IMPORTANTE: "text-amber-500",
    CRITICO: "text-red-500",
};

/** Bandeirinha ao lado do título: só aparece em assuntos importantes ou críticos. */
export function PriorityMark({ priority, className }: { priority?: TopicPriority | null; className?: string }) {
    if (!isPrioritized(priority)) return null;
    const value = priority as TopicPriority;

    return (
        <span className={cn("inline-flex shrink-0", MARK_COLOR[value], className)} title={`Prioridade: ${priorityLabel(value).toLowerCase()}`}>
            <Flag aria-hidden className="size-3.5 fill-current" />
            <span className="sr-only">Prioridade {priorityLabel(value).toLowerCase()}</span>
        </span>
    );
}

/** Seletor de prioridade do assunto (três opções lado a lado). Salva ao escolher. */
export function PriorityPicker({ topicId, priority }: { topicId: string; priority?: TopicPriority }) {
    const router = useRouter();
    const [value, setValue] = useState<TopicPriority>(priority ?? "NORMAL");
    const [isBusy, setIsBusy] = useState(false);

    const choose = async (next: TopicPriority) => {
        if (isBusy || next === value) return;
        const previous = value;
        setValue(next);
        setIsBusy(true);
        const toastId = "topic-priority";

        try {
            const result = await updateTopicPriorityAction(topicId, next);
            if (!result.success) {
                setValue(previous);
                toastError(describeFailure("Não foi possível salvar a prioridade", result.message), { id: toastId });
                return;
            }
            toast.success(next === "NORMAL" ? "Prioridade removida." : `Marcado como ${priorityLabel(next).toLowerCase()}.`, { id: toastId });
            router.refresh();
        } catch (error) {
            setValue(previous);
            toastError(describeFailure("Erro ao salvar a prioridade", error), { id: toastId, retry: () => void choose(next) });
        } finally {
            setIsBusy(false);
        }
    };

    const current = PRIORITIES.find((item) => item.value === value);

    return (
        <div className="flex flex-col gap-1.5">
            <div role="radiogroup" aria-label="Prioridade do assunto" className="flex gap-1 rounded-xl border border-border bg-foreground/4 p-1 text-sm">
                {PRIORITIES.map((item) => {
                    const active = value === item.value;
                    return (
                        <button
                            key={item.value}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            disabled={isBusy}
                            onClick={() => void choose(item.value)}
                            className={cn(
                                "flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed motion-reduce:transition-none",
                                active ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            {item.value !== "NORMAL" && <Flag aria-hidden className={cn("size-3.5", active ? cn("fill-current", MARK_COLOR[item.value]) : "")} />}
                            {item.label}
                        </button>
                    );
                })}
            </div>
            <p className="text-xs text-muted-foreground">{current?.description}</p>
        </div>
    );
}
