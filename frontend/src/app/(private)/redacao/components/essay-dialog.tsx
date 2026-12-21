"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Essay, EssayCriterionDefinition, EssayInput } from "@/types/essay";
import { useState } from "react";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";
import { Plus } from "lucide-react";
import { ERROR_PRESETS, MAX_ERRORS_PER_ESSAY, formatScore, parseScore, todayBR } from "./essay-utils";

type EssayDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Redação em edição (null = nova). */
    essay: Essay | null;
    /** Critérios do perfil, usados em uma redação nova. */
    criteria: EssayCriterionDefinition[];
    isBusy: boolean;
    onSubmit: (input: EssayInput) => void;
};

export function EssayDialog(props: EssayDialogProps) {
    // O formulário reinicia a cada abertura (o conteúdo é remontado).
    return (
        <Dialog open={props.open} onOpenChange={props.onOpenChange}>
            {props.open && <EssayForm {...props} />}
        </Dialog>
    );
}

function EssayForm({ onOpenChange, essay, criteria, isBusy, onSubmit }: EssayDialogProps) {
    const definition = essay ? essay.criteria : criteria;

    const [theme, setTheme] = useState(essay?.theme ?? "");
    const [writtenAt, setWrittenAt] = useState(essay?.writtenAt ?? todayBR());
    const [duration, setDuration] = useState(essay?.durationMinutes != null ? String(essay.durationMinutes) : "");
    const [lines, setLines] = useState(essay?.lines != null ? String(essay.lines) : "");
    const [scores, setScores] = useState<string[]>(() => definition.map((_, i) => (essay ? formatScore(essay.criteria[i].score) : "")));
    const [text, setText] = useState(essay?.text ?? "");
    const [notes, setNotes] = useState(essay?.notes ?? "");
    const [errors, setErrors] = useState<string[]>(essay?.errors ?? []);
    const [customError, setCustomError] = useState("");

    const parsedScores = scores.map(parseScore);
    const maxTotal = definition.reduce((sum, c) => sum + c.max, 0);
    const total = parsedScores.reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0);
    const filled = parsedScores.every((value) => Number.isFinite(value));
    const wordCount = text.trim() === "" ? 0 : text.trim().split(/\s+/).length;

    const hasError = (name: string) => errors.some((item) => item.toLowerCase() === name.toLowerCase());
    const toggleError = (name: string) => {
        if (hasError(name)) return setErrors((prev) => prev.filter((item) => item.toLowerCase() !== name.toLowerCase()));
        if (errors.length >= MAX_ERRORS_PER_ESSAY) return toast.error(`Marque no máximo ${MAX_ERRORS_PER_ESSAY} erros.`);
        setErrors((prev) => [...prev, name]);
    };
    const addCustomError = () => {
        const name = customError.trim().replace(/\s+/g, " ");
        if (!name) return;
        if (!hasError(name)) toggleError(name);
        setCustomError("");
    };
    // Presets primeiro; erros próprios (criados antes) aparecem depois.
    const errorOptions = [...ERROR_PRESETS, ...errors.filter((item) => !ERROR_PRESETS.some((preset) => preset.toLowerCase() === item.toLowerCase()))];

    const submit = () => {
        if (!theme.trim()) return toast.error("Informe o tema da redação.");
        if (!writtenAt) return toast.error("Informe a data.");

        for (let i = 0; i < definition.length; i++) {
            const value = parsedScores[i];
            if (!Number.isFinite(value) || value < 0 || value > definition[i].max) {
                return toast.error(`A nota de "${definition[i].name}" deve ser de 0 a ${formatScore(definition[i].max)}.`);
            }
        }

        const toInt = (raw: string, label: string, max: number) => {
            if (raw.trim() === "") return null;
            const value = Number(raw);
            if (!Number.isInteger(value) || value < 0 || value > max) {
                toast.error(`${label} deve ser um número inteiro de 0 a ${max}.`);
                return undefined;
            }
            return value;
        };
        const durationMinutes = toInt(duration, "O tempo gasto", 600);
        if (durationMinutes === undefined) return;
        const lineCount = toInt(lines, "O número de linhas", 500);
        if (lineCount === undefined) return;

        onSubmit({
            theme: theme.trim(),
            writtenAt,
            durationMinutes,
            lines: lineCount,
            criteria: definition.map((c, i) => ({ name: c.name, max: c.max, score: parsedScores[i] })),
            errors,
            text,
            notes: notes.trim(),
        });
    };

    return (
        <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
                <DialogTitle>{essay ? "Editar redação" : "Nova redação"}</DialogTitle>
                <DialogDescription>Informe o tema e a nota que você tirou em cada critério.</DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="essay-theme">Tema</Label>
                    <Input id="essay-theme" value={theme} maxLength={200} placeholder="Ex.: Desafios da segurança pública no Brasil" onChange={(event) => setTheme(event.target.value)} autoFocus />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="essay-date">Data</Label>
                        <Input id="essay-date" type="date" value={writtenAt} max={todayBR()} onChange={(event) => setWrittenAt(event.target.value)} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="essay-duration">Tempo gasto (min)</Label>
                        <Input id="essay-duration" inputMode="numeric" value={duration} placeholder="Opcional" onChange={(event) => setDuration(event.target.value)} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="essay-lines">Linhas escritas</Label>
                        <Input id="essay-lines" inputMode="numeric" value={lines} placeholder="Opcional" onChange={(event) => setLines(event.target.value)} />
                    </div>
                </div>

                <fieldset className="flex min-w-0 flex-col gap-2 rounded-xl border p-3">
                    <legend className="px-1 text-sm font-medium">Nota por critério</legend>
                    {definition.map((criterion, index) => (
                        <div key={criterion.name} className="flex items-center justify-between gap-3">
                            <Label htmlFor={`essay-score-${index}`} className="min-w-0 flex-1 font-normal leading-snug">{criterion.name}</Label>
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                <Input
                                    id={`essay-score-${index}`}
                                    inputMode="decimal"
                                    value={scores[index]}
                                    className="h-8 w-20 text-right tabular-nums"
                                    onChange={(event) => setScores((prev) => prev.map((value, i) => (i === index ? event.target.value : value)))}
                                />
                                <span className="w-14 tabular-nums">/ {formatScore(criterion.max)}</span>
                            </div>
                        </div>
                    ))}
                    <p className="mt-1 flex items-center justify-between border-t pt-2 text-sm">
                        <span className="text-muted-foreground">Total</span>
                        <span className="font-semibold tabular-nums">
                            {formatScore(Math.round(total * 100) / 100)} <span className="font-normal text-muted-foreground">/ {formatScore(maxTotal)}</span>
                            {filled && maxTotal > 0 && <span className="ml-2 text-xs font-normal text-muted-foreground">{Math.round((total / maxTotal) * 1000) / 10}%</span>}
                        </span>
                    </p>
                </fieldset>

                <fieldset className="flex min-w-0 flex-col gap-2">
                    <legend className="mb-1 text-sm font-medium">
                        Erros observados <span className="font-normal text-muted-foreground">(opcional · {errors.length}/{MAX_ERRORS_PER_ESSAY})</span>
                    </legend>
                    <div className="flex flex-wrap gap-1.5">
                        {errorOptions.map((name) => (
                            <button
                                key={name}
                                type="button"
                                aria-pressed={hasError(name)}
                                onClick={() => toggleError(name)}
                                className={cn(
                                    "rounded-full px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                                    hasError(name) ? "bg-red-500/20 text-red-700 dark:text-red-300" : "bg-foreground/6 text-muted-foreground hover:bg-foreground/12 hover:text-foreground"
                                )}
                            >
                                {name}
                            </button>
                        ))}
                    </div>
                    <div className="flex gap-2">
                        <Input
                            value={customError}
                            maxLength={40}
                            placeholder="Outro erro…"
                            aria-label="Adicionar outro erro"
                            onChange={(event) => setCustomError(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                    event.preventDefault();
                                    addCustomError();
                                }
                            }}
                        />
                        <Button type="button" variant="outline" onClick={addCustomError} disabled={customError.trim() === ""}>
                            <Plus className="size-4" /> Adicionar
                        </Button>
                    </div>
                </fieldset>

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="essay-notes">Observações do corretor (opcional)</Label>
                    <Textarea id="essay-notes" value={notes} maxLength={10000} rows={6} placeholder="Feedback, pontos a melhorar, erros marcados…" onChange={(event) => setNotes(event.target.value)} />
                </div>

                <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="essay-text">Texto da redação (opcional)</Label>
                        <span className="text-xs tabular-nums text-muted-foreground">{wordCount} {wordCount === 1 ? "palavra" : "palavras"}</span>
                    </div>
                    <Textarea id="essay-text" value={text} maxLength={20000} rows={8} placeholder="Cole aqui o texto para consultar depois." onChange={(event) => setText(event.target.value)} />
                </div>
            </div>

            <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>Cancelar</Button>
                <Button type="button" onClick={submit} disabled={isBusy}>{essay ? "Salvar alterações" : "Registrar redação"}</Button>
            </DialogFooter>
        </DialogContent>
    );
}
