"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { parseQuestions, type ParsedQuestion } from "@/lib/question-parser";
import { cn } from "@/lib/utils";
import { Check, Copy, Pencil, RotateCcw, Scissors, Timer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DrawingLayer, type Stroke } from "./drawing-layer";

const STORAGE_KEY = "oe:marcador";

const EXAMPLE = `Questão 01
Os códigos de viaturas têm 3 algarismos seguidos de 2 letras. Os algarismos vêm de {0,1,2,3,4,5,6}, com repetição, formando um múltiplo de 5 que não começa com 0. As letras, distintas, vêm de {A,B,C,D,E}, não podendo ser A na primeira e E na segunda. O total de códigos é:
A) 1.596
B) 1.680
C) 1.482
D) 1.344
E) 1.710

Questão 02
Seis policiais (2 Sargentos, 2 Cabos e 2 Soldados) formam uma fila. Os Sargentos ficam sempre juntos e os Soldados nunca ficam juntos. De quantas maneiras a fila pode ser formada?
A) 144
B) 192
C) 240
D) 96
E) 120

Gabarito: 1-A, 2-A`;

const AI_PROMPT = `Entregue as questões em texto simples, sem formatação, exatamente nesta estrutura:

Questão 01
Enunciado da questão.
A) primeira alternativa
B) segunda alternativa
C) terceira alternativa
D) quarta alternativa
E) quinta alternativa

Questão 02
Afirmação a ser julgada (somente para Certo/Errado).
( ) Certo ( ) Errado

Gabarito: 1-A, 2-Errado`;

type Session = {
    text: string;
    questions: ParsedQuestion[];
    strokes: Stroke[];
    seconds: number;
    corrected: boolean;
    /** A prova está aberta (false = editando o texto). */
    open: boolean;
};

const EMPTY: Session = { text: "", questions: [], strokes: [], seconds: 0, corrected: false, open: false };

function loadSession(): Session {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
        return saved ? { ...EMPTY, ...saved } : EMPTY;
    } catch {
        return EMPTY;
    }
}

const formatTime = (total: number) => {
    const hours = Math.floor(total / 3600);
    const rest = [Math.floor(total / 60) % 60, total % 60].map((value) => String(value).padStart(2, "0")).join(":");
    return hours ? `${hours}:${rest}` : rest;
};

export function MarcadorClient() {
    const [session, setSession] = useState(loadSession);
    const [error, setError] = useState("");
    const [copied, setCopied] = useState<"" | "ok" | "error">("");
    // Muda a cada prova nova ou refeita, para os rabiscos recomeçarem do zero.
    const [round, setRound] = useState(0);
    const listRef = useRef<HTMLDivElement>(null);

    const { text, questions, strokes, seconds, corrected, open } = session;
    const update = (changes: Partial<Session>) => setSession((current) => ({ ...current, ...changes }));

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        } catch {
            // Sem espaço ou bloqueado: a prova continua funcionando, só não fica salva.
        }
    }, [session]);

    // O cronômetro para depois de corrigir e quando a aba não está visível.
    useEffect(() => {
        if (!open || corrected) return;
        const timer = setInterval(() => {
            if (!document.hidden) setSession((current) => ({ ...current, seconds: current.seconds + 1 }));
        }, 1000);
        return () => clearInterval(timer);
    }, [open, corrected]);

    const generate = () => {
        const parsed = parseQuestions(text);
        if (parsed.length === 0) return setError("Nenhuma questão encontrada. Confira se cada alternativa está em uma linha, começando com A), B)…");
        setError("");
        setRound((value) => value + 1);
        update({ questions: parsed, strokes: [], seconds: 0, corrected: false, open: true });
        window.scrollTo(0, 0);
    };

    // Ctrl+Enter: gera as questões (na tela do texto) ou corrige a prova.
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.repeat) return;
            if (document.querySelector('[role="dialog"]')) return;
            event.preventDefault();
            if (!open) generate();
            else if (!corrected) {
                update({ corrected: true });
                window.scrollTo(0, 0);
            }
        };

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    });

    const redo = () => {
        setRound((value) => value + 1);
        update({ questions: questions.map((q) => ({ ...q, marcada: "", cortadas: [] })), strokes: [], seconds: 0, corrected: false });
        window.scrollTo(0, 0);
    };

    const copyPrompt = async () => {
        try {
            await navigator.clipboard.writeText(AI_PROMPT);
            setCopied("ok");
        } catch {
            setCopied("error");
        }
        setTimeout(() => setCopied(""), 2500);
    };

    const changeQuestion = (index: number, changes: Partial<ParsedQuestion>) =>
        update({ questions: questions.map((q, i) => (i === index ? { ...q, ...changes } : q)) });

    if (!open) {
        return (
            <Card>
                <CardContent className="flex flex-col gap-3">
                    <p className="text-sm text-muted-foreground">
                        Cada questão começa com “Questão 01” e as alternativas com “A)”, “B)”… Para correção automática, termine com uma linha como “Gabarito: 1-A, 2-C”. Itens de Certo/Errado também funcionam.
                    </p>
                    <Textarea
                        value={text}
                        onChange={(event) => update({ text: event.target.value })}
                        aria-label="Texto das questões"
                        placeholder={"Questão 01\nEnunciado da questão…\n\nA) primeira alternativa\nB) segunda alternativa\n\nGabarito: 1-B"}
                        className="min-h-80"
                    />
                    <p role="alert" className="text-sm text-destructive empty:hidden">{error}</p>
                    <div className="flex flex-wrap gap-2">
                        <Button onClick={generate} title="Ctrl+Enter">Gerar questões</Button>
                        <Button variant="outline" onClick={() => update({ text: EXAMPLE })}>Usar exemplo</Button>
                        <Button variant="outline" onClick={() => void copyPrompt()}>
                            <Copy aria-hidden />
                            {copied === "ok" ? "Prompt copiado" : copied === "error" ? "Não foi possível copiar" : "Copiar prompt para IA"}
                        </Button>
                        <Button variant="ghost" onClick={() => { update({ text: "" }); setError(""); }} disabled={!text}>Limpar</Button>
                        {questions.length > 0 && (
                            <Button variant="ghost" className="sm:ml-auto" onClick={() => update({ open: true })}>Voltar para a prova</Button>
                        )}
                    </div>
                </CardContent>
            </Card>
        );
    }

    const marked = questions.filter((q) => q.marcada).length;
    const withKey = questions.filter((q) => q.gab);
    const right = withKey.filter((q) => q.marcada === q.gab).length;

    return (
        <div className="flex flex-col gap-4">
            <div ref={listRef} className="mx-auto flex w-full max-w-3xl flex-col gap-4">
                {questions.map((q, index) => (
                    <Card key={`${index}-${q.n}`}>
                        <CardContent>
                            <h2 className="font-heading text-base font-semibold">Questão {q.n}</h2>
                            <p className="mt-2 wrap-anywhere whitespace-pre-wrap">{q.enun}</p>
                            <ul className="mt-3 flex flex-col gap-2">
                                {q.alts.map((alternative, i) => {
                                    const letter = (q.ce ? "CE" : "ABCDE")[i];
                                    const struck = q.cortadas.includes(letter);
                                    const chosen = q.marcada === letter;
                                    const isRight = corrected && q.gab === letter;
                                    const isWrong = corrected && Boolean(q.gab) && chosen && q.gab !== letter;

                                    return (
                                        <li key={letter} className="flex items-center gap-1">
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                disabled={corrected}
                                                aria-label={`Riscar alternativa ${letter}`}
                                                aria-pressed={struck}
                                                className="text-muted-foreground"
                                                onClick={() =>
                                                    changeQuestion(index, {
                                                        cortadas: struck ? q.cortadas.filter((value) => value !== letter) : [...q.cortadas, letter],
                                                        marcada: chosen ? "" : q.marcada,
                                                    })
                                                }
                                            >
                                                <Scissors aria-hidden />
                                            </Button>
                                            <button
                                                type="button"
                                                disabled={corrected}
                                                aria-pressed={chosen}
                                                onClick={() => changeQuestion(index, { marcada: chosen ? "" : letter, cortadas: q.cortadas.filter((value) => value !== letter) })}
                                                className={cn(
                                                    "flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl border border-transparent px-2 py-1.5 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 enabled:hover:bg-foreground/5 disabled:cursor-default",
                                                    chosen && "border-primary bg-primary/10",
                                                    isRight && "border-emerald-500 bg-emerald-500/15",
                                                    isWrong && "border-red-500 bg-red-500/15"
                                                )}
                                            >
                                                <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold", chosen ? "border-primary bg-primary text-primary-foreground" : "text-primary")}>
                                                    {letter}
                                                </span>
                                                <span className={cn("min-w-0 wrap-anywhere", struck && "line-through opacity-45")}>{alternative}</span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                            {corrected && (
                                <p className="mt-3 text-sm font-semibold">
                                    {!q.gab ? "Sem gabarito para esta questão." : !q.marcada ? `Em branco. Resposta: ${q.gab}` : q.marcada === q.gab ? "Você acertou." : `Você errou. Resposta: ${q.gab}`}
                                </p>
                            )}
                        </CardContent>
                    </Card>
                ))}
            </div>

            <div className="glass-popover sticky bottom-24 z-40 mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 xl:bottom-4">
                <p className="flex items-center gap-3 text-sm">
                    <span className="flex items-center gap-1.5 tabular-nums" title="Tempo de prova">
                        <Timer className="size-4" aria-hidden />
                        {formatTime(seconds)}
                    </span>
                    <span aria-live="polite">
                        {corrected ? (withKey.length ? `Acertos: ${right} de ${withKey.length}` : "Adicione o gabarito ao texto para corrigir") : `Marcadas: ${marked} de ${questions.length}`}
                    </span>
                </p>
                <div className="flex flex-wrap gap-2">
                    <Button variant="ghost" size="sm" onClick={() => update({ open: false })}>
                        <Pencil aria-hidden /> Editar texto
                    </Button>
                    <Button variant="outline" size="sm" onClick={redo}>
                        <RotateCcw aria-hidden /> Refazer
                    </Button>
                    <Button size="sm" title="Ctrl+Enter" disabled={corrected} onClick={() => { update({ corrected: true }); window.scrollTo(0, 0); }}>
                        <Check aria-hidden /> Corrigir
                    </Button>
                </div>
            </div>

            <DrawingLayer key={round} listRef={listRef} initial={strokes} onChange={(next) => update({ strokes: next })} />
        </div>
    );
}
