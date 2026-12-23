"use client";

import {
    createWrongQuestionAction,
    deleteWrongQuestionAction,
    getAllWrongQuestionsAction,
    reviewWrongQuestionAction,
    updateWrongQuestionAction,
} from "@/actions/wrongQuestions.actions";
import type { QuestionGroup } from "@/components/question-log-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { WrongQuestionDialog } from "@/components/wrong-question-dialog";
import { WrongPracticeDialog, type PracticeEntry } from "@/components/wrong-practice";
import { invalidateCounts, WrongQuestionItem } from "@/components/wrong-questions";
import { describeFailure, toastError, toastUndo } from "@/lib/toast-feedback";
import { cn } from "@/lib/utils";
import { WRONG_REASONS, type WrongQuestion, type WrongQuestionInput, type WrongReason } from "@/types/wrongQuestion";
import { NotebookPen, Play, Plus, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";

type Status = "pendentes" | "resolvidas" | "todas";
type LoadState = { phase: "loading" } | { phase: "error" } | { phase: "ready"; items: WrongQuestion[] };

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const selectClass =
    "h-9 rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40";

const navClass = (active: boolean) =>
    cn(
        "flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none",
        active ? "bg-primary/15 font-medium text-primary" : "text-muted-foreground hover:bg-foreground/6 hover:text-foreground"
    );

/** Todas as questões erradas, de todas as matérias: filtre, refaça, edite e exclua. */
export function WrongQuestionsBoard({ groups, initialTopicId }: { groups: QuestionGroup[]; initialTopicId?: string }) {
    const [state, setState] = useState<LoadState>({ phase: "loading" });
    const [status, setStatus] = useState<Status>(initialTopicId ? "todas" : "pendentes");
    // Onde estou olhando: tudo (""), uma matéria ("s:id") ou um assunto ("t:id").
    const [scope, setScope] = useState(initialTopicId ? `t:${initialTopicId}` : "");
    const [reason, setReason] = useState<WrongReason>("");
    const [queue, setQueue] = useState<PracticeEntry[] | null>(null);
    const [query, setQuery] = useState("");
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editing, setEditing] = useState<WrongQuestion | null>(null);
    const [newTopicId, setNewTopicId] = useState("");
    const [isBusy, setIsBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        void getAllWrongQuestionsAction().then((result) => {
            if (!cancelled) setState(result.success ? { phase: "ready", items: result.questions } : { phase: "error" });
        });
        return () => {
            cancelled = true;
        };
    }, []);

    // Assunto -> matéria (só aparecem questões de matérias ativas).
    const topicInfo = useMemo(() => {
        const map = new Map<string, { title: string; group: QuestionGroup }>();
        for (const group of groups) for (const topic of group.topics) map.set(topic.id, { title: topic.title, group });
        return map;
    }, [groups]);

    const items = useMemo(() => (state.phase === "ready" ? state.items.filter((item) => topicInfo.has(item.topicId)) : []), [state, topicInfo]);
    const pendingCount = items.filter((item) => !item.resolved).length;
    const resolvedCount = items.length - pendingCount;

    const inStatus = (item: WrongQuestion) => status === "todas" || item.resolved === (status === "resolvidas");

    // Busca e motivo valem para a lista e para o que será refeito.
    const q = normalize(query.trim());
    const matching = items.filter((item) => {
        if (reason && item.reason !== reason) return false;
        if (!q) return true;
        return [item.statement, item.answer, item.source, topicInfo.get(item.topicId)!.title].some((text) => normalize(text).includes(q));
    });

    const inScope = (item: WrongQuestion) =>
        !scope || (scope.startsWith("t:") ? item.topicId === scope.slice(2) : topicInfo.get(item.topicId)!.group.id === scope.slice(2));

    const scoped = matching.filter(inScope);
    const visible = scoped.filter(inStatus);

    // Matérias e assuntos que têm questões, com a contagem conforme a situação escolhida.
    const tree = groups.flatMap((group) => {
        const topics = group.topics.flatMap((topic) => {
            const own = matching.filter((item) => item.topicId === topic.id);
            return own.length > 0 || scope === `t:${topic.id}` ? [{ id: topic.id, title: topic.title, count: own.filter(inStatus).length }] : [];
        });
        return topics.length > 0 ? [{ group, topics, count: topics.reduce((sum, topic) => sum + topic.count, 0) }] : [];
    });

    // A lista agrupada por assunto, na ordem das matérias; pendentes primeiro.
    const sections = tree.flatMap(({ group, topics }) =>
        topics.flatMap((topic) => {
            const own = visible.filter((item) => item.topicId === topic.id);
            return own.length > 0 ? [{ group, topic, items: [...own].sort((a, b) => Number(a.resolved) - Number(b.resolved)) }] : [];
        })
    );

    const usedReasons = WRONG_REASONS.filter((entry) => items.some((item) => item.reason === entry.value));
    const topReason = usedReasons
        .map((entry) => ({ ...entry, count: items.filter((item) => !item.resolved && item.reason === entry.value).length }))
        .sort((a, b) => b.count - a.count)[0];

    // Refaz primeiro as que nunca foram revistas, depois as revistas há mais tempo.
    const startPractice = (list: WrongQuestion[]) =>
        setQueue(
            list
                .filter((item) => !item.resolved)
                .sort((a, b) => (a.lastReviewedAt ?? "").localeCompare(b.lastReviewedAt ?? ""))
                .map((item) => {
                    const info = topicInfo.get(item.topicId)!;
                    return { item, context: `${info.group.title} · ${info.title}` };
                })
        );

    const toPractice = scoped.filter((item) => !item.resolved).length;

    const setItems = (update: (current: WrongQuestion[]) => WrongQuestion[]) =>
        setState((current) => (current.phase === "ready" ? { phase: "ready", items: update(current.items) } : current));

    const run = async <T extends { success: boolean; message: string }>(action: () => Promise<T>, failure: string): Promise<T | null> => {
        if (isBusy) return null;
        setIsBusy(true);
        try {
            const result = await action();
            if (!result.success) {
                toastError(describeFailure(failure, result.message));
                return null;
            }
            return result;
        } catch (error) {
            toastError(describeFailure(failure, error));
            return null;
        } finally {
            setIsBusy(false);
        }
    };

    const save = async (input: WrongQuestionInput) => {
        const topicId = editing ? editing.topicId : newTopicId;
        if (!topicId) return;

        const result = editing
            ? await run(() => updateWrongQuestionAction(editing.id, { ...input, resolved: editing.resolved }), "Não foi possível salvar a questão")
            : await run(() => createWrongQuestionAction(topicId, input), "Não foi possível salvar a questão");
        if (!result || !result.success || !("question" in result)) return;

        toast.success(result.message);
        setDialogOpen(false);
        const saved = result.question;
        setItems((current) => (editing ? current.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...current]));
    };

    const review = async (item: WrongQuestion, correct: boolean) => {
        const result = await run(() => reviewWrongQuestionAction(item.id, correct), "Não foi possível registrar a revisão");
        if (!result || !result.success || !("question" in result)) return;

        toast.success(result.message);
        const updated = result.question;
        invalidateCounts();
        setItems((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
    };

    const practiceReview = async (item: WrongQuestion, correct: boolean) => {
        try {
            const result = await reviewWrongQuestionAction(item.id, correct);
            if (!result.success) {
                toastError(describeFailure("Não foi possível registrar a revisão", result.message));
                return false;
            }
            invalidateCounts();
            setItems((current) => current.map((entry) => (entry.id === item.id ? result.question : entry)));
            return true;
        } catch (error) {
            toastError(describeFailure("Erro ao registrar a revisão", error));
            return false;
        }
    };

    const reopen = async (item: WrongQuestion) => {
        const result = await run(() => updateWrongQuestionAction(item.id, { statement: item.statement, answer: item.answer, source: item.source, reason: item.reason, resolved: false }), "Não foi possível reabrir a questão");
        if (!result || !result.success || !("question" in result)) return;

        const updated = result.question;
        setItems((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
    };

    const remove = async (item: WrongQuestion) => {
        const result = await run(() => deleteWrongQuestionAction(item.id), "Não foi possível excluir a questão");
        if (!result) return;

        setItems((current) => current.filter((entry) => entry.id !== item.id));
        toastUndo("Questão excluída.", async () => {
            const restored = await createWrongQuestionAction(item.topicId, { statement: item.statement, answer: item.answer, source: item.source, reason: item.reason });
            if (restored.success) setItems((current) => [restored.question, ...current]);
            else toastError(describeFailure("Não foi possível desfazer", restored.message));
        });
    };

    const openNew = () => {
        setEditing(null);
        setNewTopicId(scope.startsWith("t:") ? scope.slice(2) : "");
        setDialogOpen(true);
    };

    return (
        <div className="flex flex-col gap-4 lg:col-span-3">
            {state.phase === "loading" && <div className="h-24 animate-pulse rounded-2xl bg-foreground/10" aria-label="Carregando questões erradas" />}
            {state.phase === "error" && <p className="text-sm text-muted-foreground">Não foi possível carregar as questões erradas.</p>}

            {state.phase === "ready" && items.length === 0 && (
                <Card>
                    <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"><NotebookPen className="size-6" aria-hidden /></span>
                        <div>
                            <p className="font-medium">Nenhuma questão errada cadastrada</p>
                            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                                Anote aqui as questões que você errou e ligue cada uma a um assunto. Depois, refaça sem olhar a resposta e marque se acertou.
                            </p>
                        </div>
                        <Button onClick={openNew} disabled={groups.length === 0}><Plus className="size-4" /> Adicionar a primeira</Button>
                    </CardContent>
                </Card>
            )}

            {state.phase === "ready" && items.length > 0 && (
                <>
                    <Card>
                        <CardContent className="flex flex-wrap items-center justify-between gap-4">
                            <div>
                                <p className="font-heading text-lg font-semibold">
                                    {pendingCount === 0 ? "Nenhuma questão pendente" : `${pendingCount} ${pendingCount === 1 ? "questão para refazer" : "questões para refazer"}`}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                    {resolvedCount} de {items.length} já {resolvedCount === 1 ? "resolvida" : "resolvidas"}
                                    {topReason && topReason.count > 0 && ` · motivo mais comum: ${topReason.label.toLowerCase()} (${topReason.count})`}
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <Button variant="outline" onClick={openNew} disabled={isBusy || groups.length === 0}>
                                    <Plus className="size-4" /> Adicionar
                                </Button>
                                <Button onClick={() => startPractice(scoped)} disabled={isBusy || toPractice === 0}>
                                    <Play className="size-4" /> Refazer {scope || reason || q ? `estas (${toPractice})` : "todas"}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>

                    <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start">
                        <nav aria-label="Matérias e assuntos" className="hidden lg:block">
                            <Card>
                                <CardContent className="flex flex-col gap-3 px-3">
                                    <button type="button" aria-pressed={!scope} onClick={() => setScope("")} className={navClass(!scope)}>
                                        <span className="flex-1">Todas as matérias</span>
                                        <span className="text-xs tabular-nums">{matching.filter(inStatus).length}</span>
                                    </button>
                                    {tree.map(({ group, topics, count }) => (
                                        <div key={group.id} className="flex flex-col gap-0.5">
                                            <button type="button" aria-pressed={scope === `s:${group.id}`} onClick={() => setScope(`s:${group.id}`)} className={cn(navClass(scope === `s:${group.id}`), "font-semibold", scope !== `s:${group.id}` && "text-foreground")}>
                                                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: group.color }} aria-hidden />
                                                <span className="min-w-0 flex-1 truncate">{group.title}</span>
                                                <span className="text-xs tabular-nums">{count}</span>
                                            </button>
                                            {topics.map((topic) => (
                                                <button key={topic.id} type="button" title={topic.title} aria-pressed={scope === `t:${topic.id}`} onClick={() => setScope(`t:${topic.id}`)} className={cn(navClass(scope === `t:${topic.id}`), "pl-7")}>
                                                    <span className="line-clamp-2 min-w-0 flex-1">{topic.title}</span>
                                                    <span className="text-xs tabular-nums">{topic.count}</span>
                                                </button>
                                            ))}
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>
                        </nav>

                        <div className="flex min-w-0 flex-col gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <div role="group" aria-label="Situação" className="flex rounded-lg border p-0.5">
                                    {([["pendentes", "Pendentes"], ["resolvidas", "Resolvidas"], ["todas", "Todas"]] as const).map(([key, label]) => (
                                        <button key={key} type="button" aria-pressed={status === key} onClick={() => setStatus(key)} className={cn(navClass(status === key), "w-auto py-1")}>
                                            {label}
                                        </button>
                                    ))}
                                </div>
                                <div className="relative min-w-48 flex-1">
                                    <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                                    <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar" aria-label="Buscar questões erradas" className="pl-9" />
                                </div>
                                {usedReasons.length > 0 && (
                                    <select value={reason} onChange={(event) => setReason(event.target.value as WrongReason)} aria-label="Filtrar por motivo" className={selectClass}>
                                        <option value="">Todos os motivos</option>
                                        {usedReasons.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
                                    </select>
                                )}
                                <select value={scope} onChange={(event) => setScope(event.target.value)} aria-label="Matéria ou assunto" className={cn(selectClass, "w-full lg:hidden")}>
                                    <option value="">Todas as matérias</option>
                                    {tree.map(({ group, topics }) => (
                                        <optgroup key={group.id} label={group.title}>
                                            <option value={`s:${group.id}`}>{group.title} (tudo)</option>
                                            {topics.map((topic) => <option key={topic.id} value={`t:${topic.id}`}>{topic.title}</option>)}
                                        </optgroup>
                                    ))}
                                </select>
                            </div>

                            {sections.length === 0 ? (
                                <p className="py-10 text-center text-sm text-muted-foreground">
                                    {status === "pendentes" && !q && !reason ? "Nenhuma questão pendente aqui. Tudo em dia!" : "Nenhuma questão com esses filtros."}
                                </p>
                            ) : (
                                sections.map(({ group, topic, items: sectionItems }) => (
                                    <Card key={topic.id} className="gap-0 py-0">
                                        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
                                            <div className="min-w-0">
                                                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                                    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: group.color }} aria-hidden />
                                                    <span className="truncate">{group.title}</span>
                                                </p>
                                                <h3 className="truncate text-sm font-semibold">{topic.title}</h3>
                                            </div>
                                            {sectionItems.some((item) => !item.resolved) && (
                                                <Button variant="ghost" size="sm" disabled={isBusy} onClick={() => startPractice(sectionItems)}>
                                                    <Play className="size-4" /> Refazer
                                                </Button>
                                            )}
                                        </div>
                                        <ul className="divide-y px-1">
                                            {sectionItems.map((item) => (
                                                <WrongQuestionItem
                                                    key={item.id}
                                                    item={item}
                                                    disabled={isBusy}
                                                    onReview={(correct) => void review(item, correct)}
                                                    onReopen={() => void reopen(item)}
                                                    onEdit={() => {
                                                        setEditing(item);
                                                        setDialogOpen(true);
                                                    }}
                                                    onDelete={() => void remove(item)}
                                                />
                                            ))}
                                        </ul>
                                    </Card>
                                ))
                            )}
                        </div>
                    </div>
                </>
            )}

            <WrongPracticeDialog queue={queue} onClose={() => setQueue(null)} onReview={practiceReview} />

            <WrongQuestionDialog
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                question={editing}
                topicTitle={editing ? topicInfo.get(editing.topicId)?.title : undefined}
                topicPicker={editing ? undefined : { groups, value: newTopicId, onChange: setNewTopicId }}
                isBusy={isBusy}
                onSubmit={(input) => void save(input)}
            />
        </div>
    );
}
