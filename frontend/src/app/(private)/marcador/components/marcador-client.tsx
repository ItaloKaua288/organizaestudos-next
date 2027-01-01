"use client";

import { getCycleAction } from "@/actions/cycle.actions";
import { deleteExamAction, getExamAction, getExamsAction, saveExamAction, saveExamResultAction } from "@/actions/exams.actions";
import { createQuestionLogsAction, getQuestionStatsAction } from "@/actions/questions.actions";
import { getTopicsAction } from "@/actions/topics.actions";
import { getPendingTopicsBySubject } from "@/app/(private)/cronograma/components/cycle-utils";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { TopicPicker, type QuestionGroup } from "@/components/question-log-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { parseQuestions, type ParsedQuestion } from "@/lib/question-parser";
import { cn } from "@/lib/utils";
import type { SavedExam } from "@/types/exam";
import { BarChart3, Check, Copy, Pencil, RotateCcw, Scissors, Timer } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { DrawingLayer, type Stroke } from "./drawing-layer";
import { SavedExamDialog } from "./saved-exam-dialog";
import { SavedExams } from "./saved-exams";
import { SelectionActions } from "./selection-actions";

const STORAGE_KEY = "oe:marcador";
const ANSWERS_KEY = "oe:marcador:answers";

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
    /** Assunto escolhido na tela do texto. */
    topicId: string;
    /** Assunto e registro no banco da prova aberta. */
    examTopicId: string;
    examId: string;
    /** O resultado desta tentativa já foi para o desempenho. */
    registered: boolean;
};

const EMPTY: Session = { text: "", questions: [], strokes: [], seconds: 0, corrected: false, open: false, topicId: "", examTopicId: "", examId: "", registered: false };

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
    // null = ainda carregando.
    const [groups, setGroups] = useState<QuestionGroup[] | null>(null);
    const [exams, setExams] = useState<SavedExam[]>([]);
    const [busy, setBusy] = useState(false);
    // Questões validadas aguardando o estudante confirmar o assunto escolhido.
    const [pendingGenerate, setPendingGenerate] = useState<{ topicId: string; source: string; parsed: ParsedQuestion[] } | null>(null);
    // Prova salva aberta para visualizar as questões.
    const [viewingExam, setViewingExam] = useState<SavedExam | null>(null);

    const { text, questions, strokes, seconds, corrected, open, topicId, examTopicId, examId, registered } = session;
    const update = (changes: Partial<Session>) => setSession((current) => ({ ...current, ...changes }));

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        } catch {
            // Sem espaço ou bloqueado: a prova continua funcionando, só não fica salva.
        }
    }, [session]);

    const refreshExams = async () => {
        const result = await getExamsAction();
        if (result.success) setExams(result.exams);
    };

    useEffect(() => {
        Promise.all([
            getQuestionStatsAction(),
            // A matéria atual do ciclo define o assunto pré-selecionado; se falhar, o campo fica vazio.
            getCycleAction().catch(() => null),
            getTopicsAction().catch(() => []),
        ])
            .then(([stats, cycle, topics]) => {
                setGroups(stats.subjects);

                const currentSession = cycle?.sessions.find((session) => session.id === cycle.currentSessionId);
                if (!currentSession || currentSession.kind === "REVISAO") return;

                const subjectId = currentSession.subject.id;
                const group = stats.subjects.find((item) => item.id === subjectId);
                if (!group || group.topics.length === 0) return;

                // Mesma regra do ciclo: primeiro assunto pendente da matéria; sem pendente, o primeiro da matéria.
                const pendingTopic = getPendingTopicsBySubject(topics)[subjectId];
                const topic = (pendingTopic && group.topics.find((item) => item.id === pendingTopic.id)) || group.topics[0];
                if (!topic) return;

                // Sempre parte da matéria atual do ciclo ao abrir a página, mesmo que o navegador
                // tenha guardado outro assunto de uma visita anterior.
                setSession((current) => (current.topicId === topic.id ? current : { ...current, topicId: topic.id }));
            })
            .catch(() => {
                setGroups([]);
                toast.error("Não foi possível carregar os assuntos.");
            });
        getExamsAction().then((result) => {
            if (result.success) setExams(result.exams);
        });
    }, []);

    const findTopic = (id: string) => {
        for (const group of groups ?? []) {
            const topic = group.topics.find((t) => t.id === id);
            if (topic) return `${group.title} › ${topic.title}`;
        }
        return "";
    };

    // O cronômetro para depois de corrigir e quando a aba não está visível.
    useEffect(() => {
        if (!open || corrected) return;
        const timer = setInterval(() => {
            if (!document.hidden) setSession((current) => ({ ...current, seconds: current.seconds + 1 }));
        }, 1000);
        return () => clearInterval(timer);
    }, [open, corrected]);

    const save = async (topic: string, source: string, total: number) => {
        const result = await saveExamAction(topic, source, total);
        if (!result.success) {
            toast.error(`A prova não foi salva. ${result.message}`);
            return;
        }
        update({ examId: result.id });
        void refreshExams();
    };

    const start = (source: string, parsed: ParsedQuestion[], topic: string, id: string) => {
        setError("");
        setRound((value) => value + 1);
        update({ text: source, questions: parsed, strokes: [], seconds: 0, corrected: false, open: true, topicId: topic, examTopicId: topic, examId: id, registered: false });
        window.scrollTo(0, 0);
    };

    const generate = () => {
        if (!groups) return setError("Carregando os assuntos… tente de novo em um instante.");
        const topic = findTopic(topicId) ? topicId : "";
        if (!topic && groups.some((group) => group.topics.length > 0)) return setError("Escolha o assunto das questões.");
        const parsed = parseQuestions(text);
        if (parsed.length === 0) return setError("Nenhuma questão encontrada. Confira se cada alternativa está em uma linha, começando com A), B)…");
        if (topic) return setPendingGenerate({ topicId: topic, source: text, parsed });
        start(text, parsed, topic, "");
    };

    const correct = () => {
        update({ corrected: true });
        window.scrollTo(0, 0);
        const keyed = questions.filter((q) => q.gab);
        if (!examId || keyed.length === 0) return;
        const answers = questions.map((q) => ({ n: q.n, marcada: q.marcada }));
        try {
            const stored = JSON.parse(localStorage.getItem(ANSWERS_KEY) ?? "{}") as Record<string, typeof answers>;
            stored[examId] = answers;
            localStorage.setItem(ANSWERS_KEY, JSON.stringify(stored));
        } catch {
            // Sem espaço ou bloqueado: as respostas continuam indo para o banco.
        }
        void saveExamResultAction(examId, keyed.filter((q) => q.marcada === q.gab).length, keyed.length, answers).then((result) => {
            if (result.success) void refreshExams();
        });
    };

    const register = async (total: number, hits: number) => {
        setBusy(true);
        const result = await createQuestionLogsAction([{ topic_id: examTopicId, total, correct: hits }]);
        setBusy(false);
        if (!result.success) return void toast.error(result.message ?? "Não foi possível registrar.");
        update({ registered: true });
        toast.success("Desempenho registrado!");
    };

    const redoSaved = async (exam: SavedExam) => {
        setBusy(true);
        const result = await getExamAction(exam.id);
        setBusy(false);
        if (!result.success) return void toast.error(result.message);
        const parsed = parseQuestions(result.exam.text);
        if (parsed.length === 0) return void toast.error("Não foi possível ler as questões desta prova.");
        start(result.exam.text, parsed, result.exam.topicId, result.exam.id);
    };

    const removeSaved = async (exam: SavedExam) => {
        setBusy(true);
        const result = await deleteExamAction(exam.id);
        setBusy(false);
        if (!result.success) return void toast.error(result.message);
        setExams((current) => current.filter((item) => item.id !== exam.id));
        if (exam.id === examId) update({ examId: "" });
    };

    // Ctrl+Enter: gera as questões (na tela do texto) ou corrige a prova.
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.repeat) return;
            if (document.querySelector('[role="dialog"]')) return;
            event.preventDefault();
            if (!open) generate();
            else if (!corrected) correct();
        };

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    });

    const redo = () => {
        setRound((value) => value + 1);
        update({ questions: questions.map((q) => ({ ...q, marcada: "", cortadas: [] })), strokes: [], seconds: 0, corrected: false, registered: false });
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

    // Prova corrigida ainda aberta no marcador: as respostas ficam na sessão local (e servem de fallback).
    const fallbackAnswers = useMemo(
        () => (viewingExam && viewingExam.id === examId && corrected && questions.length > 0
            ? questions.map((q) => ({ n: q.n, marcada: q.marcada }))
            : null),
        [viewingExam, examId, corrected, questions],
    );

    if (!open) {
        return (
            <div className="flex flex-col gap-4">
                <Card>
                    <CardContent className="flex flex-col gap-3">
                        <div className="flex flex-col gap-1.5 sm:max-w-md">
                            <span className="text-sm font-medium">Assunto das questões</span>
                            <div className="flex">
                                <TopicPicker value={topicId} onChange={(id) => { update({ topicId: id }); setError(""); }} groups={groups ?? []} disabled={!groups} />
                            </div>
                            {groups && !groups.some((group) => group.topics.length > 0) && (
                                <p className="text-xs text-muted-foreground">Sem assuntos cadastrados: a prova não será salva.</p>
                            )}
                        </div>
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
                        <div className="flex flex-wrap gap-2 max-sm:grid max-sm:grid-cols-2 max-sm:[&>button]:h-auto max-sm:[&>button]:min-h-10 max-sm:[&>button]:whitespace-normal">
                            <Button className="max-sm:col-span-2" onClick={generate} title="Ctrl+Enter">Gerar questões</Button>
                            <Button variant="outline" onClick={() => update({ text: EXAMPLE })}>Usar exemplo</Button>
                            <Button variant="outline" onClick={() => void copyPrompt()}>
                                <Copy aria-hidden />
                                {copied === "ok" ? "Prompt copiado" : copied === "error" ? "Não foi possível copiar" : "Copiar prompt para IA"}
                            </Button>
                            <Button variant="ghost" className="max-sm:last:col-span-2" onClick={() => { update({ text: "" }); setError(""); }} disabled={!text}>Limpar</Button>
                            {questions.length > 0 && (
                                <Button variant="ghost" className="sm:ml-auto" onClick={() => update({ open: true })}>Voltar para a prova</Button>
                            )}
                        </div>
                    </CardContent>
                </Card>
                {exams.length > 0 && (
                    <SavedExams
                        exams={exams}
                        busy={busy}
                        onOpen={setViewingExam}
                        onRedo={(exam) => void redoSaved(exam)}
                        onDelete={(exam) => void removeSaved(exam)}
                    />
                )}
                {viewingExam && (
                    <SavedExamDialog
                        key={viewingExam.id}
                        exam={viewingExam}
                        fallbackAnswers={fallbackAnswers}
                        onOpenChange={(next) => { if (!next) setViewingExam(null); }}
                    />
                )}
                <ConfirmDialog
                    open={pendingGenerate !== null}
                    onOpenChange={(next) => { if (!next) setPendingGenerate(null); }}
                    title="Confirmar assunto das questões"
                    description={`Você está gerando questões para “${findTopic(pendingGenerate?.topicId ?? "")}”. É este o assunto desejado?`}
                    confirmLabel="Sim, gerar questões"
                    onConfirm={() => {
                        if (!pendingGenerate) return;
                        const { topicId: topic, source, parsed } = pendingGenerate;
                        setPendingGenerate(null);
                        start(source, parsed, topic, "");
                        void save(topic, source, parsed.length);
                    }}
                />
            </div>
        );
    }

    const marked = questions.filter((q) => q.marcada).length;
    const withKey = questions.filter((q) => q.gab);
    const right = withKey.filter((q) => q.marcada === q.gab).length;

    return (
        <div className="flex flex-col gap-4">
            <div ref={listRef} className="mx-auto flex w-full max-w-3xl flex-col gap-4">
                {findTopic(examTopicId) && <p className="text-sm text-muted-foreground">Assunto: {findTopic(examTopicId)}</p>}
                {questions.map((q, index) => (
                    <Card key={`${index}-${q.n}`} data-question={q.n}>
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
                                            {/* Não é <button>: o navegador não deixa selecionar o texto dentro de um. */}
                                            <div
                                                role="button"
                                                tabIndex={corrected ? -1 : 0}
                                                aria-disabled={corrected}
                                                aria-pressed={chosen}
                                                onClick={() => {
                                                    // Selecionar o texto da alternativa não pode marcá-la.
                                                    if (corrected || window.getSelection()?.toString().trim()) return;
                                                    changeQuestion(index, { marcada: chosen ? "" : letter, cortadas: q.cortadas.filter((value) => value !== letter) });
                                                }}
                                                onKeyDown={(event) => {
                                                    // Ctrl+Enter é o atalho de corrigir.
                                                    if ((event.key !== "Enter" && event.key !== " ") || event.ctrlKey || event.metaKey) return;
                                                    event.preventDefault();
                                                    window.getSelection()?.removeAllRanges();
                                                    event.currentTarget.click();
                                                }}
                                                className={cn(
                                                    "flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl border border-transparent px-2 py-1.5 text-left outline-none transition-colors select-text focus-visible:ring-3 focus-visible:ring-ring/40",
                                                    corrected ? "cursor-default" : "hover:bg-foreground/5",
                                                    chosen && "border-primary bg-primary/10",
                                                    isRight && "border-emerald-500 bg-emerald-500/15",
                                                    isWrong && "border-red-500 bg-red-500/15"
                                                )}
                                            >
                                                <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold", chosen ? "border-primary bg-primary text-primary-foreground" : "text-primary")}>
                                                    {letter}
                                                </span>
                                                <span className={cn("min-w-0 wrap-anywhere", struck && "line-through opacity-45")}>{alternative}</span>
                                            </div>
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
                    {corrected && withKey.length > 0 && findTopic(examTopicId) ? (
                        <Button size="sm" disabled={busy || registered} onClick={() => void register(withKey.length, right)}>
                            {registered ? <Check aria-hidden /> : <BarChart3 aria-hidden />}
                            {registered ? "Registrado" : "Registrar no desempenho"}
                        </Button>
                    ) : (
                        <Button size="sm" title="Ctrl+Enter" disabled={corrected} onClick={correct}>
                            <Check aria-hidden /> Corrigir
                        </Button>
                    )}
                </div>
            </div>

            <SelectionActions
                listRef={listRef}
                groups={groups ?? []}
                topicId={examTopicId}
            />

            <DrawingLayer key={round} listRef={listRef} initial={strokes} onChange={(next) => update({ strokes: next })} />
        </div>
    );
}
