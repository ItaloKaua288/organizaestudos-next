"use client";

import { getDifficultyAction } from "@/actions/difficulty.actions";
import { updateTopicPriorityAction } from "@/actions/topics.actions";
import { Button } from "@/components/ui/button";
import { priorityLabel, priorityRank } from "@/lib/topic-priority";
import { describeFailure, toastError } from "@/lib/toast-feedback";
import type { DifficultyItem } from "@/types/difficulty";
import type { TopicPriority } from "@/types/topic";
import { Flag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";

const SUGGESTED: Record<DifficultyItem["level"], TopicPriority> = { ATENCAO: "IMPORTANTE", DIFICIL: "CRITICO" };

const storageKey = (topicId: string) => `difficulty-hint-dismissed:${topicId}`;
// Se os motivos mudarem (ex.: mais uma revisão difícil), a sugestão pode voltar.
const signature = (item: DifficultyItem) => `${item.level}|${item.reasons.join("|")}`;

const readDismissed = (topicId: string) => {
    try {
        return localStorage.getItem(storageKey(topicId));
    } catch {
        return null;
    }
};

type Props = {
    topicId: string;
    priority: TopicPriority;
    /** Chamado depois que o estudante aceita a sugestão e a prioridade é salva. */
    onApplied: (priority: TopicPriority) => void;
    /** Muda quando algo que altera a dificuldade acontece (ex.: questões registradas). */
    version?: number;
};

/** Sugestão discreta no painel do assunto: "Esse assunto parece difícil. Marcar como importante?". */
export function DifficultyHint({ topicId, priority, onApplied, version = 0 }: Props) {
    const router = useRouter();
    const [item, setItem] = useState<DifficultyItem | null>(null);
    const [dismissed, setDismissed] = useState(false);
    const [isBusy, setIsBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        void getDifficultyAction(topicId).then((result) => {
            if (cancelled) return;
            const found = result.status === "ok" ? (result.topics[0] ?? null) : null;
            setItem(found);
            setDismissed(found ? readDismissed(topicId) === signature(found) : false);
        });
        return () => {
            cancelled = true;
        };
    }, [topicId, version]);

    if (!item || dismissed) return null;
    const suggested = SUGGESTED[item.level];
    if (priorityRank(priority) >= priorityRank(suggested)) return null;

    const dismiss = () => {
        try {
            localStorage.setItem(storageKey(topicId), signature(item));
        } catch {
            // Sem armazenamento: a sugestão só some até fechar o painel.
        }
        setDismissed(true);
    };

    const apply = async () => {
        if (isBusy) return;
        setIsBusy(true);
        const toastId = "difficulty-hint";
        try {
            const result = await updateTopicPriorityAction(topicId, suggested);
            if (!result.success) {
                toastError(describeFailure("Não foi possível salvar a prioridade", result.message), { id: toastId });
                return;
            }
            toast.success(`Marcado como ${priorityLabel(suggested).toLowerCase()}.`, { id: toastId });
            onApplied(suggested);
            router.refresh();
        } catch (error) {
            toastError(describeFailure("Erro ao salvar a prioridade", error), { id: toastId, retry: () => void apply() });
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <aside aria-label="Sugestão de prioridade" className="rounded-2xl border border-amber-500/30 bg-amber-500/8 p-3.5">
            <p className="flex items-center gap-2 text-sm font-medium">
                <Flag aria-hidden className="size-4 shrink-0 text-amber-500" />
                {item.level === "DIFICIL" ? "Este assunto parece difícil para você" : "Vale prestar atenção neste assunto"}
            </p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                {item.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => void apply()} disabled={isBusy}>
                    Marcar como {priorityLabel(suggested).toLowerCase()}
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={dismiss} disabled={isBusy}>
                    Agora não
                </Button>
            </div>
        </aside>
    );
}
