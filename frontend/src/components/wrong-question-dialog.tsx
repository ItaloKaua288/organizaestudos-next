"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TopicPicker, type QuestionGroup } from "@/components/question-log-dialog";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { WRONG_REASONS, type WrongQuestion, type WrongQuestionInput, type WrongReason } from "@/types/wrongQuestion";
import { useState } from "react";
import toast from "react-hot-toast";

type WrongQuestionDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Questão em edição (null = nova). */
    question: WrongQuestion | null;
    topicTitle?: string;
    /** Quando informado, mostra o campo "Assunto" (para adicionar fora da página do assunto). */
    topicPicker?: { groups: QuestionGroup[]; value: string; onChange: (topicId: string) => void };
    isBusy: boolean;
    onSubmit: (input: WrongQuestionInput) => void;
};

export function WrongQuestionDialog(props: WrongQuestionDialogProps) {
    // O formulário reinicia a cada abertura (o conteúdo é remontado).
    return (
        <Dialog open={props.open} onOpenChange={props.onOpenChange}>
            {props.open && <WrongQuestionForm {...props} />}
        </Dialog>
    );
}

function WrongQuestionForm({ onOpenChange, question, topicTitle, topicPicker, isBusy, onSubmit }: WrongQuestionDialogProps) {
    const [statement, setStatement] = useState(question?.statement ?? "");
    const [answer, setAnswer] = useState(question?.answer ?? "");
    const [source, setSource] = useState(question?.source ?? "");
    const [reason, setReason] = useState<WrongReason>(question?.reason ?? "");

    const submit = () => {
        if (topicPicker && !topicPicker.value) return toast.error("Escolha o assunto.");
        if (!statement.trim()) return toast.error("Escreva a questão.");
        onSubmit({ statement: statement.trim(), answer: answer.trim(), source: source.trim(), reason });
    };

    return (
        <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
                <DialogTitle>{question ? "Editar questão errada" : "Adicionar questão errada"}</DialogTitle>
                <DialogDescription>
                    {topicTitle ? `Ela volta para você rever na próxima revisão de “${topicTitle}”.` : "Ela volta para você rever na próxima revisão do assunto escolhido."}
                </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-4">
                {topicPicker && (
                    <div className="flex flex-col gap-1.5">
                        <Label>Assunto</Label>
                        <TopicPicker value={topicPicker.value} onChange={topicPicker.onChange} groups={topicPicker.groups} disabled={isBusy} />
                    </div>
                )}

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="wrong-statement">Questão</Label>
                    <Textarea
                        id="wrong-statement"
                        value={statement}
                        maxLength={3000}
                        rows={6}
                        autoFocus
                        placeholder="Cole o enunciado e as alternativas, ou resuma a questão"
                        onChange={(event) => setStatement(event.target.value)}
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="wrong-answer">Resposta certa e explicação (opcional)</Label>
                    <Textarea
                        id="wrong-answer"
                        value={answer}
                        maxLength={2000}
                        rows={3}
                        placeholder="Ex.: Gabarito C. Confundi o prazo com o da lei anterior."
                        onChange={(event) => setAnswer(event.target.value)}
                    />
                </div>

                <fieldset className="flex flex-col gap-1.5">
                    <legend className="mb-1.5 text-sm font-medium">Por que errei (opcional)</legend>
                    <div className="flex flex-wrap gap-1.5">
                        {WRONG_REASONS.map((entry) => (
                            <button
                                key={entry.value}
                                type="button"
                                aria-pressed={reason === entry.value}
                                disabled={isBusy}
                                onClick={() => setReason(reason === entry.value ? "" : entry.value)}
                                className={cn(
                                    "cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none",
                                    reason === entry.value ? "border-primary/40 bg-primary/15 font-medium text-primary" : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                {entry.label}
                            </button>
                        ))}
                    </div>
                </fieldset>

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="wrong-source">Origem (opcional)</Label>
                    <Input id="wrong-source" value={source} maxLength={150} placeholder="Ex.: CEBRASPE 2023, Q123" onChange={(event) => setSource(event.target.value)} />
                </div>
            </div>

            <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>Cancelar</Button>
                <Button type="button" onClick={submit} disabled={isBusy}>{question ? "Salvar alterações" : "Salvar questão"}</Button>
            </DialogFooter>
        </DialogContent>
    );
}
