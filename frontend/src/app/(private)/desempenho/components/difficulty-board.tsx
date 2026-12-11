"use client";

import { updateProfileDifficultyThresholdAction } from "@/actions/profiles.actions";
import { PriorityPicker } from "@/components/topic-priority";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { describeFailure, toastError } from "@/lib/toast-feedback";
import { cn } from "@/lib/utils";
import type { DifficultyItem, DifficultyState } from "@/types/difficulty";
import { ArrowRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";

const LEVEL: Record<DifficultyItem["level"], { label: string; className: string }> = {
    DIFICIL: { label: "Difícil", className: "bg-red-500/15 text-red-600 dark:text-red-400" },
    ATENCAO: { label: "Atenção", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
};

type Props = {
    difficulty: DifficultyState;
    /** Perfil ativo: o limite de acerto é guardado nele. Sem perfil, o campo fica só para leitura. */
    profileId: string | null;
};

/** Assuntos que o histórico indica serem difíceis, com o limite de acerto ajustável. */
export function DifficultyBoard({ difficulty, profileId }: Props) {
    const router = useRouter();
    const [draft, setDraft] = useState(String(difficulty.threshold));
    const [isBusy, setIsBusy] = useState(false);

    const value = Number(draft);
    const valid = draft.trim() !== "" && Number.isInteger(value) && value >= 30 && value <= 90;
    const changed = valid && value !== difficulty.threshold;

    const save = async () => {
        if (!profileId || !changed || isBusy) return;
        setIsBusy(true);
        const toastId = "difficulty-threshold";
        toast.loading("Salvando limite...", { id: toastId });
        try {
            const result = await updateProfileDifficultyThresholdAction(profileId, value);
            if (!result.success) {
                toastError(describeFailure("Não foi possível salvar o limite", result.message), { id: toastId });
                return;
            }
            toast.success(result.message, { id: toastId });
            router.refresh();
        } catch (error) {
            toastError(describeFailure("Erro ao salvar o limite", error), { id: toastId, retry: () => void save() });
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <div className="col-span-full flex flex-col gap-4">
            <div className="glass flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
                <div className="min-w-0">
                    <h2 className="font-medium">Assuntos com mais dificuldade</h2>
                    <p className="text-sm text-muted-foreground">
                        Sugeridos pelo seu histórico: acerto abaixo do limite, revisões avaliadas como difíceis e questões erradas pendentes. Nada muda sozinho: você decide a prioridade.
                    </p>
                </div>

                <form
                    className="flex shrink-0 flex-col gap-1.5"
                    onSubmit={(event) => {
                        event.preventDefault();
                        void save();
                    }}
                >
                    <label htmlFor="difficulty-threshold" className="text-xs text-muted-foreground">
                        Limite de acerto (30 a 90)
                    </label>
                    <div className="flex items-center gap-2">
                        <div className="relative">
                            <Input
                                id="difficulty-threshold"
                                type="number"
                                inputMode="numeric"
                                min={30}
                                max={90}
                                step={1}
                                value={draft}
                                onChange={(event) => setDraft(event.target.value)}
                                disabled={!profileId || isBusy}
                                aria-invalid={draft !== "" && !valid}
                                className="w-24 pr-7 tabular-nums"
                            />
                            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
                                %
                            </span>
                        </div>
                        <Button type="submit" size="sm" disabled={!changed || isBusy}>
                            Salvar
                        </Button>
                    </div>
                    <p className={cn("text-xs", draft !== "" && !valid ? "text-destructive" : "text-muted-foreground")}>
                        {draft !== "" && !valid ? "Use um número inteiro de 30 a 90." : `Vale com ${difficulty.minQuestions} questões ou mais no assunto.`}
                    </p>
                </form>
            </div>

            {difficulty.status === "error" ? (
                <p className="px-1 text-sm text-muted-foreground">Não foi possível carregar os assuntos. Tente recarregar a página.</p>
            ) : difficulty.topics.length === 0 ? (
                <div className="glass flex items-center gap-3 rounded-2xl p-5 text-sm text-muted-foreground">
                    <CircleCheck aria-hidden className="size-5 shrink-0 text-emerald-500" />
                    <p>
                        Nenhum assunto com sinais de dificuldade agora. Conforme você registrar questões e avaliar revisões, os que mais travam aparecem aqui.
                    </p>
                </div>
            ) : (
                <ul className="flex flex-col gap-2">
                    {difficulty.topics.map((item) => {
                        const level = LEVEL[item.level];
                        return (
                            <li key={item.topicId} className="glass flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-start sm:justify-between">
                                <div className="min-w-0 space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.subjectColor }} />
                                        <h3 className="min-w-0 font-medium wrap-anywhere">{item.title}</h3>
                                        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", level.className)}>{level.label}</span>
                                    </div>
                                    <p className="text-xs text-muted-foreground">{item.subjectTitle}</p>
                                    <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
                                        {item.reasons.map((reason) => (
                                            <li key={reason}>{reason}</li>
                                        ))}
                                    </ul>
                                </div>

                                <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                                    <PriorityPicker topicId={item.topicId} priority={item.priority} />
                                    {item.wrongPending > 0 && (
                                        <Link
                                            href={`/desempenho?tab=erradas&topic=${item.topicId}`}
                                            className="inline-flex items-center gap-1 rounded-md text-sm font-medium text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                                        >
                                            Ver questões erradas <ArrowRight aria-hidden className="size-3.5" />
                                        </Link>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
