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
import { WrongQuestionItem } from "@/components/wrong-questions";
import { describeFailure, toastError, toastUndo } from "@/lib/toast-feedback";
import { cn } from "@/lib/utils";
import type { WrongQuestion, WrongQuestionInput } from "@/types/wrongQuestion";
import { NotebookPen, Plus, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";

type Status = "pendentes" | "resolvidas" | "todas";
type LoadState = { phase: "loading" } | { phase: "error" } | { phase: "ready"; items: WrongQuestion[] };

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const chipClass = (active: boolean) =>
    cn(
        "cursor-pointer rounded-full px-3 py-1 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
        active ? "bg-primary/15 font-medium text-primary" : "bg-foreground/6 text-muted-foreground hover:text-foreground"
    );

/** Todas as questões erradas, de todas as matérias: filtre, refaça, edite e exclua. */
export function WrongQuestionsBoard({ groups, initialTopicId }: { groups: QuestionGroup[]; initialTopicId?: string }) {
    const [state, setState] = useState<LoadState>({ phase: "loading" });
    const [status, setStatus] = useState<Status>(initialTopicId ? "todas" : "pendentes");
    const [topicFilter, setTopicFilter] = useState(initialTopicId ?? "");
    const [subjectId, setSubjectId] = useState("");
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

    const visible = useMemo(() => {
        const q = normalize(query.trim());
        return items.filter((item) => {
            const info = topicInfo.get(item.topicId)!;
            if (status === "pendentes" && item.resolved) return false;
            if (status === "resolvidas" && !item.resolved) return false;
            if (topicFilter && item.topicId !== topicFilter) return false;
            if (subjectId && info.group.id !== subjectId) return false;
            if (!q) return true;
            return [item.statement, item.answer, item.source, info.title].some((text) => normalize(text).includes(q));
        });
    }, [items, topicInfo, status, subjectId, topicFilter, query]);

    const grouped = useMemo(() => {
        const map = new Map<string, { group: QuestionGroup; items: WrongQuestion[] }>();
        for (const item of visible) {
            const group = topicInfo.get(item.topicId)!.group;
            if (!map.has(group.id)) map.set(group.id, { group, items: [] });
            map.get(group.id)!.items.push(item);
        }
        // Na ordem das matérias; dentro de cada uma, as pendentes primeiro.
        return groups.flatMap((group) => {
            const entry = map.get(group.id);
            return entry ? [{ ...entry, items: [...entry.items].sort((a, b) => Number(a.resolved) - Number(b.resolved)) }] : [];
        });
    }, [visible, topicInfo, groups]);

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
        setItems((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
    };

    const reopen = async (item: WrongQuestion) => {
        const result = await run(() => updateWrongQuestionAction(item.id, { statement: item.statement, answer: item.answer, source: item.source, resolved: false }), "Não foi possível reabrir a questão");
        if (!result || !result.success || !("question" in result)) return;

        const updated = result.question;
        setItems((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
    };

    const remove = async (item: WrongQuestion) => {
        const result = await run(() => deleteWrongQuestionAction(item.id), "Não foi possível excluir a questão");
        if (!result) return;

        setItems((current) => current.filter((entry) => entry.id !== item.id));
        toastUndo("Questão excluída.", async () => {
            const restored = await createWrongQuestionAction(item.topicId, { statement: item.statement, answer: item.answer, source: item.source });
            if (restored.success) setItems((current) => [restored.question, ...current]);
            else toastError(describeFailure("Não foi possível desfazer", restored.message));
        });
    };

    const openNew = () => {
        setEditing(null);
        setNewTopicId("");
        setDialogOpen(true);
    };

    const subjectsWithItems = groups.filter((group) => items.some((item) => topicInfo.get(item.topicId)?.group.id === group.id));

    return (
        <div className="flex flex-col gap-4 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                    As questões que você errou, de todas as matérias. Cada uma volta na próxima revisão do assunto.
                </p>
                <Button size="sm" onClick={openNew} disabled={isBusy || groups.length === 0}>
                    <Plus className="h-4 w-4" /> Adicionar
                </Button>
            </div>

            {state.phase === "loading" && <div className="h-24 animate-pulse rounded-2xl bg-foreground/10" aria-label="Carregando questões erradas" />}
            {state.phase === "error" && <p className="text-sm text-muted-foreground">Não foi possível carregar as questões erradas.</p>}

            {state.phase === "ready" && items.length === 0 && (
                <Card>
                    <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"><NotebookPen className="size-6" aria-hidden /></span>
                        <div>
                            <p className="font-medium">Nenhuma questão errada cadastrada</p>
                            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                                Anote aqui as questões que você errou e ligue cada uma a um assunto. Na próxima revisão dele, você refaz e marca se acertou.
                            </p>
                        </div>
                        <Button onClick={openNew} disabled={groups.length === 0}><Plus className="size-4" /> Adicionar a primeira</Button>
                    </CardContent>
                </Card>
            )}

            {state.phase === "ready" && items.length > 0 && (
                <>
                    <div className="flex flex-col gap-3">
                        <div className="relative">
                            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por questão, resposta, origem ou assunto" aria-label="Buscar questões erradas" className="pl-9" />
                        </div>
                        {topicFilter && topicInfo.has(topicFilter) && (
                            <div className="flex items-center gap-2 text-sm">
                                <span className="text-muted-foreground">Assunto:</span>
                                <button type="button" onClick={() => setTopicFilter("")} aria-label="Remover filtro de assunto" className={cn(chipClass(true), "flex max-w-full items-center gap-1.5")}>
                                    <span className="truncate">{topicInfo.get(topicFilter)!.title}</span>
                                    <X className="size-3.5 shrink-0" aria-hidden />
                                </button>
                            </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5">
                            {([["pendentes", `Pendentes ${pendingCount}`], ["resolvidas", `Resolvidas ${resolvedCount}`], ["todas", `Todas ${items.length}`]] as const).map(([key, label]) => (
                                <button key={key} type="button" aria-pressed={status === key} onClick={() => setStatus(key)} className={chipClass(status === key)}>
                                    {label}
                                </button>
                            ))}
                            {subjectsWithItems.length > 1 && <span className="mx-1 h-4 w-px bg-border" aria-hidden />}
                            {subjectsWithItems.length > 1 &&
                                subjectsWithItems.map((group) => (
                                    <button key={group.id} type="button" aria-pressed={subjectId === group.id} onClick={() => setSubjectId(subjectId === group.id ? "" : group.id)} className={cn(chipClass(subjectId === group.id), "flex items-center gap-1.5")}>
                                        <span className="size-2 rounded-full" style={{ backgroundColor: group.color }} aria-hidden />
                                        {group.title}
                                    </button>
                                ))}
                        </div>
                    </div>

                    {visible.length === 0 ? (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                            {status === "pendentes" && !query && !subjectId && !topicFilter ? "Nenhuma questão pendente. Tudo em dia!" : "Nenhuma questão com esses filtros."}
                        </p>
                    ) : (
                        <div className="flex flex-col gap-5">
                            {grouped.map(({ group, items: groupItems }) => (
                                <section key={group.id} aria-label={group.title} className="flex flex-col gap-2">
                                    <h3 className="flex items-center gap-2 px-1 text-sm font-semibold">
                                        <span className="size-2.5 rounded-full" style={{ backgroundColor: group.color }} aria-hidden />
                                        {group.title}
                                        <span className="text-xs font-normal text-muted-foreground">{groupItems.length}</span>
                                    </h3>
                                    <ul className="flex flex-col gap-2">
                                        {groupItems.map((item) => (
                                            <WrongQuestionItem
                                                key={item.id}
                                                item={item}
                                                caption={topicInfo.get(item.topicId)?.title}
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
                                </section>
                            ))}
                        </div>
                    )}
                </>
            )}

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
