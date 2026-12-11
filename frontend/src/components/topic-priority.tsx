"use client";

import { updateTopicPriorityAction } from "@/actions/topics.actions";
import { PRIORITIES, isPrioritized, priorityLabel } from "@/lib/topic-priority";
import { describeFailure, toastError } from "@/lib/toast-feedback";
import { cn } from "@/lib/utils";
import type { TopicPriority } from "@/types/topic";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Check, ChevronDown, Flag } from "lucide-react";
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

/** Prioridade do assunto: um botão discreto que abre as três opções. Salva ao escolher. */
export function PriorityPicker({
    topicId,
    priority,
    compact = false,
    onChange,
}: {
    topicId: string;
    priority?: TopicPriority;
    compact?: boolean;
    /** Avisa quando a prioridade foi salva (para quem mostra o valor em outro lugar). */
    onChange?: (priority: TopicPriority) => void;
}) {
    const router = useRouter();
    const [value, setValue] = useState<TopicPriority>(priority ?? "NORMAL");
    const [open, setOpen] = useState(false);
    const [isBusy, setIsBusy] = useState(false);

    const choose = async (next: TopicPriority) => {
        setOpen(false);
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
            onChange?.(next);
            toast.success(next === "NORMAL" ? "Prioridade removida." : `Marcado como ${priorityLabel(next).toLowerCase()}.`, { id: toastId });
            router.refresh();
        } catch (error) {
            setValue(previous);
            toastError(describeFailure("Erro ao salvar a prioridade", error), { id: toastId, retry: () => void choose(next) });
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
                disabled={isBusy}
                aria-label={`Prioridade do assunto: ${priorityLabel(value)}. Alterar`}
                title={`Prioridade: ${priorityLabel(value).toLowerCase()}`}
                className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none",
                    compact ? "size-8 shrink-0 justify-center rounded-lg" : "h-8 rounded-full px-3 text-sm font-medium",
                    value === "NORMAL" ? "bg-foreground/6 text-muted-foreground hover:bg-foreground/10 hover:text-foreground" : cn("bg-foreground/8", MARK_COLOR[value])
                )}
            >
                <Flag aria-hidden className={cn("size-3.5", value !== "NORMAL" && "fill-current")} />
                {!compact && priorityLabel(value)}
                {!compact && <ChevronDown aria-hidden className="size-3.5 opacity-60" />}
            </PopoverTrigger>
            <PopoverContent align={compact ? "start" : "end"} className="w-64 gap-0.5 p-1.5">
                {PRIORITIES.map((item) => {
                    const active = value === item.value;
                    return (
                        <button
                            key={item.value}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            onClick={() => void choose(item.value)}
                            className="flex cursor-pointer items-start gap-2.5 rounded-xl px-2.5 py-2 text-left outline-none transition-colors hover:bg-foreground/6 focus-visible:ring-3 focus-visible:ring-ring/40"
                        >
                            <Flag aria-hidden className={cn("mt-0.5 size-4 shrink-0", item.value === "NORMAL" ? "text-muted-foreground" : cn("fill-current", MARK_COLOR[item.value]))} />
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-medium">{item.label}</span>
                                <span className="block text-xs text-muted-foreground">{item.description}</span>
                            </span>
                            {active && <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />}
                        </button>
                    );
                })}
            </PopoverContent>
        </Popover>
    );
}
