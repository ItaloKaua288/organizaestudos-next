"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { wrongReasonLabel, type WrongQuestion } from "@/types/wrongQuestion";
import { Check, Eye, RotateCcw, X } from "lucide-react";
import { useState } from "react";

export type PracticeEntry = {
    item: WrongQuestion;
    /** Matéria e assunto da questão. */
    context: string;
};

type Props = {
    /** Questões a refazer (null = fechado). */
    queue: PracticeEntry[] | null;
    onClose: () => void;
    /** Salva o resultado. false = falhou, e a questão continua na tela. */
    onReview: (item: WrongQuestion, correct: boolean) => Promise<boolean>;
};

/** Refazer as questões erradas uma a uma, com a resposta escondida até a pessoa pedir. */
export function WrongPracticeDialog({ queue, onClose, onReview }: Props) {
    return (
        <Dialog open={queue !== null} onOpenChange={(open) => !open && onClose()}>
            {queue && <Practice initial={queue} onClose={onClose} onReview={onReview} />}
        </Dialog>
    );
}

function Practice({ initial, onClose, onReview }: { initial: PracticeEntry[]; onClose: () => void; onReview: Props["onReview"] }) {
    // A fila é fixada na abertura: salvar um resultado não muda a ordem no meio do treino.
    const [queue, setQueue] = useState(initial);
    const [index, setIndex] = useState(0);
    const [revealed, setRevealed] = useState(false);
    const [missed, setMissed] = useState<PracticeEntry[]>([]);
    const [right, setRight] = useState(0);
    const [isSaving, setIsSaving] = useState(false);

    const entry = queue[index];

    const next = () => {
        setRevealed(false);
        setIndex((current) => current + 1);
    };

    const answer = async (correct: boolean) => {
        if (isSaving) return;
        setIsSaving(true);
        const saved = await onReview(entry.item, correct);
        setIsSaving(false);
        if (!saved) return;

        if (correct) setRight((current) => current + 1);
        else setMissed((current) => [...current, entry]);
        next();
    };

    const retryMissed = () => {
        setQueue(missed);
        setMissed([]);
        setRight(0);
        setIndex(0);
    };

    return (
        <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
                <DialogTitle>{entry ? `Questão ${index + 1} de ${queue.length}` : "Treino concluído"}</DialogTitle>
                <DialogDescription>{entry ? entry.context : "Os resultados já foram salvos."}</DialogDescription>
            </DialogHeader>

            <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10" aria-hidden>
                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${(index / queue.length) * 100}%` }} />
            </div>

            {entry ? (
                <>
                    <p className="text-base leading-relaxed wrap-anywhere whitespace-pre-wrap">{entry.item.statement}</p>
                    {entry.item.source && <p className="text-xs text-muted-foreground">{entry.item.source}</p>}

                    {revealed ? (
                        <div className="rounded-xl border bg-foreground/5 px-4 py-3">
                            <p className="text-xs font-medium text-muted-foreground">Resposta</p>
                            <p className="mt-1 text-sm wrap-anywhere whitespace-pre-wrap">{entry.item.answer || "Você não anotou a resposta desta questão."}</p>
                            {entry.item.reason && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Motivo anotado: {wrongReasonLabel(entry.item.reason).toLowerCase()}</p>}
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground">Responda antes de ver a resposta.</p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <Button type="button" variant="ghost" onClick={next} disabled={isSaving}>Pular</Button>
                        {revealed ? (
                            <div className="flex flex-wrap gap-2">
                                <Button type="button" variant="outline" onClick={() => void answer(false)} disabled={isSaving}>
                                    <X aria-hidden /> Errei
                                </Button>
                                <Button type="button" onClick={() => void answer(true)} disabled={isSaving}>
                                    <Check aria-hidden /> Acertei
                                </Button>
                            </div>
                        ) : (
                            <Button type="button" onClick={() => setRevealed(true)}>
                                <Eye aria-hidden /> Ver resposta
                            </Button>
                        )}
                    </div>
                </>
            ) : (
                <>
                    <p className="py-4 text-center text-base">
                        Você acertou <strong>{right}</strong> e errou <strong>{missed.length}</strong>
                        {queue.length - right - missed.length > 0 && <> (puladas: {queue.length - right - missed.length})</>}.
                    </p>
                    <div className="flex flex-wrap justify-end gap-2">
                        {missed.length > 0 && (
                            <Button type="button" variant="outline" onClick={retryMissed}>
                                <RotateCcw aria-hidden /> Refazer as que errei
                            </Button>
                        )}
                        <Button type="button" onClick={onClose}>Fechar</Button>
                    </div>
                </>
            )}
        </DialogContent>
    );
}
