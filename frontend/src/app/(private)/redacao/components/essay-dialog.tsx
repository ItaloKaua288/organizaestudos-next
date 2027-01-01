"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Essay, EssayCriterionDefinition, EssayInput } from "@/types/essay";
import { useEffect, useRef, useState } from "react";
import { EssayEditor, textToHtml } from "./essay-editor";
import { EssaySupportPanel } from "./essay-support-panel";
import { ResizablePanel } from "./resizable-panel";
import { EssaySkeleton } from "@/types/essaySkeleton";
import { Repertoire } from "@/types/repertoire";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";
import { Award, CalendarDays, Check, CircleCheck, Clock, Focus, MessageSquare, NotebookPen, PanelRight, Pause, Plus, Rows3, Save, Timer, Trash2, TriangleAlert, Type, X } from "lucide-react";
import { ERROR_PRESETS, MAX_ERRORS_PER_ESSAY, formatScore, parseScore, todayBR } from "./essay-utils";

export const draftKey = (essay: Essay | null) => `essay-draft:${essay?.id ?? "new"}`;

type EssayDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Redação em edição (null = nova). */
    essay: Essay | null;
    /** Critérios do perfil, usados em uma redação nova. */
    criteria: EssayCriterionDefinition[];
    repertoires: Repertoire[];
    skeletons: EssaySkeleton[];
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

/** Barrinha de preenchimento (decorativa: o número já aparece ao lado). */
function Meter({ value, max, over }: { value: number; max: number; over?: boolean }) {
    const percent = max > 0 && Number.isFinite(value) ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
    return (
        <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-foreground/10">
            <span className={cn("block h-full rounded-full transition-[width]", over ? "bg-red-500" : "bg-primary")} style={{ width: `${percent}%` }} />
        </span>
    );
}

function EssayForm({ onOpenChange, essay, criteria, repertoires, skeletons, isBusy, onSubmit }: EssayDialogProps) {
    const definition = essay ? essay.criteria : criteria;

    const [theme, setTheme] = useState(essay?.theme ?? "");
    const [writtenAt, setWrittenAt] = useState(essay?.writtenAt ?? todayBR());
    const [duration, setDuration] = useState(essay?.durationMinutes != null ? String(essay.durationMinutes) : "");
    const [lines, setLines] = useState(essay?.lines != null ? String(essay.lines) : "");
    const [scores, setScores] = useState<string[]>(() => definition.map((_, i) => (essay && !(essay.draft && essay.criteria[i].score === 0) ? formatScore(essay.criteria[i].score) : "")));
    const [text, setText] = useState(essay?.text ?? "");
    const [textHtml, setTextHtml] = useState(essay?.textHtml || (essay?.text ? textToHtml(essay.text) : ""));
    const [autoLines, setAutoLines] = useState(0);
    // Preferência guardada neste navegador.
    const [limit, setLimit] = useState(() => {
        try { return Number(localStorage.getItem("essay-line-limit")) || 30; } catch { return 30; }
    });
    const changeLimit = (value: number) => {
        setLimit(value);
        try { localStorage.setItem("essay-line-limit", String(value)); } catch {}
    };
    const [running, setRunning] = useState(false);
    const [seconds, setSeconds] = useState(0);
    const [focus, setFocus] = useState(false);
    const [version, setVersion] = useState(0);
    const [scratch, setScratch] = useState(essay?.scratch ?? "");
    const [showScratch, setShowScratch] = useState(!!essay?.scratch);
    const [notes, setNotes] = useState(essay?.notes ?? "");
    const [errors, setErrors] = useState<string[]>(essay?.errors ?? []);
    const [customError, setCustomError] = useState("");

    // Rascunho automático neste navegador; é apagado quando a redação é salva.
    const key = draftKey(essay);
    const [ready, setReady] = useState(false);
    const dirty = useRef(false);
    const fields = { theme, writtenAt, duration, lines, scores, text, textHtml, notes, errors, scratch };
    const snapshot = JSON.stringify(fields);
    const initial = useRef(snapshot);

    /* eslint-disable react-hooks/set-state-in-effect -- lê o localStorage só após montar */
    useEffect(() => {
        try {
            const d = JSON.parse(localStorage.getItem(key) ?? "null") as typeof fields | null;
            if (d) {
                setTheme(d.theme); setWrittenAt(d.writtenAt); setDuration(d.duration); setLines(d.lines);
                if (d.scores.length === definition.length) setScores(d.scores);
                setText(d.text); setTextHtml(d.textHtml); setNotes(d.notes); setErrors(d.errors);
                setScratch(d.scratch ?? essay?.scratch ?? "");
                if (d.scratch) setShowScratch(true);
                setVersion((v) => v + 1);
                dirty.current = true;
                toast.success("Rascunho recuperado.", { id: key });
            }
        } catch {}
        setReady(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!ready || (!dirty.current && snapshot === initial.current)) return;
        dirty.current = true;
        try { localStorage.setItem(key, snapshot); } catch {}
    }, [ready, key, snapshot]);

    /* eslint-enable react-hooks/set-state-in-effect */

    // Cronômetro: soma um minuto ao tempo gasto a cada 60 s ligado.
    useEffect(() => {
        if (!running) return;
        let elapsed = seconds;
        const id = setInterval(() => {
            setSeconds(++elapsed);
            if (elapsed % 60 === 0) setDuration((v) => String((Number(v) || 0) + 1));
        }, 1000);
        return () => clearInterval(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [running]);

    const discard = () => {
        try { localStorage.removeItem(key); } catch {}
        dirty.current = false;
        onOpenChange(false);
    };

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

    const submit = (draft = false) => {
        if (!theme.trim()) return toast.error("Informe o tema da redação.");
        if (!writtenAt) return toast.error("Informe a data.");

        for (let i = 0; !draft && i < definition.length; i++) {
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
        const lineCount = toInt(lines || (autoLines ? String(autoLines) : ""), "O número de linhas", 500);
        if (lineCount === undefined) return;

        onSubmit({
            theme: theme.trim(),
            writtenAt,
            durationMinutes,
            lines: lineCount,
            criteria: definition.map((c, i) => ({ name: c.name, max: c.max, score: parsedScores[i] >= 0 && parsedScores[i] <= c.max ? parsedScores[i] : 0 })),
            draft,
            errors,
            text,
            textHtml,
            scratch,
            notes: notes.trim(),
        });
    };

    return (
        <DialogContent showCloseButton={false} className="top-0 left-0 flex h-dvh max-h-dvh w-full max-w-full translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 sm:max-w-full">
            <DialogHeader className="flex-row flex-wrap items-center gap-2 border-b p-3 max-sm:grid max-sm:grid-cols-3 max-sm:gap-1.5 max-sm:p-2 max-sm:[&>button]:h-auto max-sm:[&>button]:min-h-11 max-sm:[&>button]:flex-col max-sm:[&>button]:gap-0.5 max-sm:[&>button]:px-1 max-sm:[&>button]:py-1 max-sm:[&>button]:text-[0.7rem] max-sm:[&>button]:leading-tight max-sm:[&>button]:whitespace-normal max-sm:[&>button:last-child:nth-child(even)]:col-span-2">
                <DialogTitle className="sr-only">{essay ? "Editar redação" : "Nova redação"}</DialogTitle>
                <DialogDescription className="sr-only">Escreva o texto e informe as notas.</DialogDescription>
                <Input aria-label="Tema" value={theme} maxLength={200} placeholder="Tema da redação" className="min-w-48 flex-1 text-base font-medium max-sm:col-span-3 max-sm:min-w-0" onChange={(event) => setTheme(event.target.value)} autoFocus />
                <Button type="button" variant="outline" onClick={() => setRunning((v) => !v)}>
                    {running ? <Pause className="size-4" aria-hidden /> : <Timer className="size-4" aria-hidden />}
                    {running ? "Pausar" : "Cronometrar"}
                    {seconds > 0 && <span className="tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>}
                </Button>
                <Button type="button" variant="outline" aria-pressed={showScratch} onClick={() => setShowScratch((v) => !v)}><NotebookPen className="size-4" aria-hidden />{showScratch ? "Esconder apoio" : "Apoio à escrita"}</Button>
                <Button type="button" variant="outline" aria-pressed={focus} onClick={() => setFocus((v) => !v)}>{focus ? <PanelRight className="size-4" aria-hidden /> : <Focus className="size-4" aria-hidden />}{focus ? "Mostrar painel" : "Modo foco"}</Button>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}><X className="size-4" aria-hidden />Fechar</Button>
                {(!essay || essay.draft) && <Button type="button" variant="secondary" onClick={() => submit(true)} disabled={isBusy}><Save className="size-4" aria-hidden />Salvar rascunho</Button>}
                <Button type="button" onClick={() => submit()} disabled={isBusy}><Check className="size-4" aria-hidden />{essay && !essay.draft ? "Salvar alterações" : "Registrar redação"}</Button>
            </DialogHeader>

            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
                <main className="h-[80%] shrink-0 overflow-auto bg-foreground/5 p-3 lg:h-auto lg:min-h-0 lg:min-w-0 lg:flex-1 lg:shrink">
                    {/* O contêiner fica dentro da área rolável para não contar a barra de rolagem. */}
                    <div className="@container">
                        {ready && <EssayEditor key={version} title={theme} html={textHtml} onLines={setAutoLines} limit={limit} onLimit={changeLimit} onChange={(html, plain) => { setTextHtml(html); setText(plain); }} />}
                    </div>
                </main>
                <ResizablePanel label="Apoio" open={showScratch} defaultWidth={320} className="order-first lg:order-none">
                    <EssaySupportPanel scratch={scratch} onScratch={setScratch} repertoires={repertoires} skeletons={skeletons} />
                </ResizablePanel>
                <ResizablePanel label="Notas" open={!focus} defaultWidth={384}>
                <aside className="flex flex-col gap-4 p-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="essay-date"><CalendarDays className="size-4 text-primary" aria-hidden />Data</Label>
                        <Input id="essay-date" type="date" value={writtenAt} max={todayBR()} onChange={(event) => setWrittenAt(event.target.value)} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="essay-duration"><Clock className="size-4 text-primary" aria-hidden />Tempo gasto (min)</Label>
                        <Input id="essay-duration" inputMode="numeric" value={duration} placeholder="Opcional" onChange={(event) => setDuration(event.target.value)} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="essay-lines"><Rows3 className="size-4 text-primary" aria-hidden />Linhas escritas</Label>
                        <Input id="essay-lines" inputMode="numeric" value={lines} placeholder={autoLines ? `≈ ${autoLines}` : "Opcional"} onChange={(event) => setLines(event.target.value)} />
                    </div>
                </div>

                <fieldset className="flex min-w-0 flex-col gap-2 rounded-xl border p-3">
                    <legend className="px-1 text-sm font-medium"><Award className="mr-1.5 inline size-4 align-text-bottom text-primary" aria-hidden />Nota por critério</legend>
                    {definition.map((criterion, index) => (
                        <div key={criterion.name} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-3">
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
                        <Meter value={parsedScores[index]} max={criterion.max} />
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
                        <TriangleAlert className="mr-1.5 inline size-4 align-text-bottom text-amber-500" aria-hidden />Erros observados <span className="font-normal text-muted-foreground">(opcional · {errors.length}/{MAX_ERRORS_PER_ESSAY})</span>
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
                                {hasError(name) && <Check className="mr-1 inline size-3 align-[-2px]" aria-hidden />}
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
                    <Label htmlFor="essay-notes"><MessageSquare className="size-4 text-primary" aria-hidden />Observações do corretor (opcional)</Label>
                    <Textarea id="essay-notes" value={notes} maxLength={10000} rows={6} placeholder="Feedback, pontos a melhorar, erros marcados…" onChange={(event) => setNotes(event.target.value)} />
                </div>

                    <Button type="button" variant="ghost" onClick={discard}><Trash2 className="size-4" aria-hidden />Descartar rascunho</Button>
                </aside>
                </ResizablePanel>
            </div>

            <p className="flex flex-wrap justify-between gap-2 border-t px-4 py-2 text-xs tabular-nums text-muted-foreground">
                <span className="flex items-center gap-2">
                    <Type className="size-3.5" aria-hidden />{wordCount} palavras, cerca de {autoLines} de {limit} linhas
                    <span className="w-24"><Meter value={autoLines} max={limit} over={autoLines > limit} /></span>
                </span>
                <span className={cn(text.length > 20000 && "text-red-500")}><CircleCheck className="mr-1.5 inline size-3.5 align-text-bottom" aria-hidden />{text.length > 20000 ? "Texto acima de 20.000 caracteres" : "Rascunho salvo automaticamente neste navegador"}</span>
            </p>
        </DialogContent>
    );
}
