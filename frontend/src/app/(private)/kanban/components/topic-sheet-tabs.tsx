"use client";

import { deleteCardAction, getDeckAction, getDecksAction, getStudyQueueAction, updateCardAction } from "@/actions/flashcards.actions";
import { getNotes } from "@/actions/notes.actions";
import { deleteTopicAction, sendattachmentPDFAction, updateTopicFieldsAction } from "@/actions/topics.actions";
import { StudySession } from "@/app/(private)/flashcards/components/study-session";
import { AddFlashcardDialog } from "@/components/add-flashcard-dialog";
import { CreateNoteDialog } from "@/components/Create-note-dialog";
import { OptionsNoteCard } from "@/components/options-note-card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Deck, Flashcard } from "@/types/flashcard";
import type { Note } from "@/types/note";
import type { Topic } from "@/types/topic";
import DOMPurify from "isomorphic-dompurify";
import { ChevronRight, Link2, Paperclip, Pencil, Pin, Play, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import "@/components/notes.css";

type Result = { success: boolean; message: string };

/** Executa uma ação com aviso de carregando/sucesso/erro. Devolve true se deu certo. */
async function run(action: () => Promise<Result>, loading: string) {
    const id = toast.loading(loading);
    try {
        const result = await action();
        if (result.success) toast.success(result.message, { id });
        else toast.error(result.message, { id });
        return result.success;
    } catch {
        toast.error("Não foi possível concluir. Tente novamente.", { id });
        return false;
    }
}

/** Adiciona PDF e link sem sair do assunto. */
export function MaterialEditor({ topic }: { topic: Topic }) {
    const router = useRouter();
    const input = useRef<HTMLInputElement>(null);
    const [link, setLink] = useState(topic.link ?? "");
    const [busy, setBusy] = useState(false);

    async function upload(file: File) {
        if (file.type !== "application/pdf") return toast.error("O arquivo deve ser um PDF.");
        if (file.size > 5 * 1024 * 1024) return toast.error("O arquivo deve ter no máximo 5 MB.");
        const formData = new FormData();
        formData.append("topicId", topic.id);
        formData.append("file", file);
        setBusy(true);
        if (await run(() => sendattachmentPDFAction(formData), "Enviando anexo...")) router.refresh();
        setBusy(false);
    }

    async function saveLink(event: React.FormEvent) {
        event.preventDefault();
        setBusy(true);
        if (await run(() => updateTopicFieldsAction(topic.id, { link: link.trim() || null }), "Salvando link...")) router.refresh();
        setBusy(false);
    }

    return (
        <section className="flex flex-col gap-3 border-t pt-4">
            <input ref={input} type="file" accept="application/pdf" className="hidden" aria-hidden
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void upload(file);
                    event.target.value = "";
                }} />
            <Button type="button" variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
                <Paperclip className="size-4" aria-hidden /> Anexar PDF (até 5 MB)
            </Button>
            <form onSubmit={saveLink} className="flex gap-2">
                <Input type="url" value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://… link do assunto" aria-label="Link do assunto" />
                <Button type="submit" variant="outline" disabled={busy || link.trim() === (topic.link ?? "")}>
                    <Link2 className="size-4" aria-hidden /> {link.trim() === "" && topic.link ? "Remover" : "Salvar"}
                </Button>
            </form>
        </section>
    );
}

/** Anotações da matéria; as deste assunto aparecem primeiro. */
export function NotesTab({ topic, title }: { topic: Topic; title: string }) {
    const [notes, setNotes] = useState<Note[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [version, setVersion] = useState(0);
    const [creating, setCreating] = useState(false);
    const reload = () => setVersion((value) => value + 1);

    useEffect(() => {
        let cancelled = false;
        getNotes(topic.subject.id)
            .then((list) => { if (!cancelled) { setNotes(list); setFailed(false); } })
            .catch(() => !cancelled && setFailed(true));
        return () => { cancelled = true; };
    }, [topic.subject.id, version]);

    const key = title.trim().toLowerCase();
    const isOfTopic = (note: Note) => note.title.toLowerCase().includes(key) || (note.tags ?? []).some((tag) => tag.toLowerCase() === key);
    const sorted = [...(notes ?? [])].sort((a, b) => Number(isOfTopic(b)) - Number(isOfTopic(a)) || Number(b.is_pined) - Number(a.is_pined));
    const tags = [...new Set((notes ?? []).flatMap((note) => note.tags ?? []))];

    return (
        <div className="flex flex-col gap-3">
            <Button type="button" variant="secondary" onClick={() => setCreating(true)}><Plus className="size-4" aria-hidden /> Nova anotação</Button>

            {failed ? (
                <p className="text-sm text-destructive">Não foi possível carregar as anotações. <button type="button" className="underline" onClick={reload}>Tentar de novo</button></p>
            ) : notes === null ? (
                <p className="text-sm text-muted-foreground">Carregando anotações...</p>
            ) : sorted.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma anotação nesta matéria ainda.</p>
            ) : (
                <ul className="flex flex-col gap-2">
                    {sorted.map((note) => (
                        <li key={note.id} className="rounded-xl bg-foreground/5 p-2">
                            <div className="flex items-start gap-1">
                                <details className="group min-w-0 flex-1">
                                    <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg p-1.5 text-sm font-medium">
                                        <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden />
                                        {note.is_pined && <Pin className="size-3.5 shrink-0 text-primary" aria-label="Fixada" />}
                                        <span className="min-w-0 flex-1 wrap-break-word">{note.title}</span>
                                        {isOfTopic(note) && <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] text-primary">deste assunto</span>}
                                    </summary>
                                    <div className="note-content prose prose-sm dark:prose-invert max-w-none overflow-x-auto px-1.5 pt-2"
                                        dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(note.content) || "<p>Nota sem conteúdo.</p>" }} />
                                </details>
                                <OptionsNoteCard key={note.updated_at ?? version} subjectId={topic.subject.id} note={note} tagSuggestions={tags} onChanged={reload} />
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {creating && (
                <CreateNoteDialog subjectId={topic.subject.id} tagSuggestions={tags} open onOpenChange={setCreating} initialTitle={title} initialTags={[]} hideTrigger onCreated={reload} />
            )}
        </div>
    );
}

type Queue = NonNullable<Awaited<ReturnType<typeof getStudyQueueAction>>>;

/** Estudar, criar, editar e excluir flashcards sem sair do assunto. */
export function FlashcardsTab({ topic, title }: { topic: Topic; title: string }) {
    const [decks, setDecks] = useState<Deck[] | null>(null);
    const [deckId, setDeckId] = useState("");
    const [cards, setCards] = useState<Flashcard[] | null>(null);
    const [version, setVersion] = useState(0);
    const [adding, setAdding] = useState(false);
    const [queue, setQueue] = useState<Queue | null>(null);
    const [editing, setEditing] = useState<Flashcard | null>(null);
    const [busy, setBusy] = useState(false);
    const reload = () => setVersion((value) => value + 1);
    const subjectName = topic.subject.title.trim().toLowerCase();

    useEffect(() => {
        let cancelled = false;
        getDecksAction()
            .then((list) => {
                if (cancelled) return;
                setDecks(list);
                setDeckId((current) => current || (list.find((deck) => deck.name.trim().toLowerCase() === subjectName) ?? list[0])?.id || "");
            })
            .catch(() => !cancelled && setDecks([]));
        return () => { cancelled = true; };
    }, [subjectName, version]);

    useEffect(() => {
        if (!deckId) return;
        let cancelled = false;
        getDeckAction(deckId)
            .then((data) => !cancelled && setCards(data?.cards ?? []))
            .catch(() => !cancelled && setCards([]));
        return () => { cancelled = true; };
    }, [deckId, version]);

    async function study() {
        setBusy(true);
        try {
            const data = await getStudyQueueAction(deckId);
            if (data) setQueue(data);
            else toast.error("Baralho não encontrado.");
        } catch {
            toast.error("Não foi possível abrir o estudo.");
        }
        setBusy(false);
    }

    async function remove(card: Flashcard) {
        if (!window.confirm("Excluir este flashcard?")) return;
        if (await run(() => deleteCardAction(deckId, card.id), "Excluindo cartão...")) reload();
    }

    async function saveEdit(event: React.FormEvent) {
        event.preventDefault();
        if (!editing) return;
        if (!editing.front.trim() || !editing.back.trim()) return toast.error("Preencha a frente e o verso.");
        if (await run(() => updateCardAction(deckId, editing.id, { front: editing.front.trim(), back: editing.back.trim(), tags: editing.tags }), "Salvando cartão...")) {
            setEditing(null);
            reload();
        }
    }

    if (queue) {
        return <StudySession deck={queue.deck} initialCards={queue.cards} tag={queue.tag} learnAheadMinutes={queue.learnAheadMinutes} onExit={() => { setQueue(null); reload(); }} />;
    }

    const deck = decks?.find((item) => item.id === deckId);
    const pending = deck ? deck.counts.new + deck.counts.learning + deck.counts.review : 0;
    // Cartões com o nome do assunto aparecem primeiro.
    const key = title.trim().toLowerCase();
    const matches = (card: Flashcard) => `${card.front} ${card.back} ${(card.tags ?? []).join(" ")}`.toLowerCase().includes(key);
    const sorted = [...(cards ?? [])].sort((a, b) => Number(matches(b)) - Number(matches(a)));

    return (
        <div className="flex flex-col gap-3">
            {decks && decks.length > 0 && (
                <select value={deckId} onChange={(event) => { setDeckId(event.target.value); setCards(null); setEditing(null); }} aria-label="Baralho" className="h-9 rounded-xl border bg-popover px-2 text-sm">
                    {decks.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.counts.total})</option>)}
                </select>
            )}
            <div className="grid grid-cols-2 gap-2">
                <Button type="button" disabled={!deckId || busy || pending === 0} onClick={() => void study()}><Play className="size-4" aria-hidden /> Estudar ({pending})</Button>
                <Button type="button" variant="secondary" onClick={() => setAdding(true)}><Plus className="size-4" aria-hidden /> Novo cartão</Button>
            </div>

            {decks === null || (deckId && cards === null) ? (
                <p className="text-sm text-muted-foreground">Carregando flashcards...</p>
            ) : sorted.length === 0 || !deckId ? (
                <p className="text-sm text-muted-foreground">Nenhum cartão aqui ainda.</p>
            ) : (
                <ul className="flex flex-col gap-2">
                    {sorted.map((card) => (
                        <li key={card.id} className="rounded-xl bg-foreground/5 p-3 text-sm">
                            {editing?.id === card.id ? (
                                <form onSubmit={saveEdit} className="flex flex-col gap-2">
                                    <Textarea aria-label="Frente" maxLength={5000} value={editing.front} onChange={(event) => setEditing({ ...editing, front: event.target.value })} />
                                    <Textarea aria-label="Verso" maxLength={5000} value={editing.back} onChange={(event) => setEditing({ ...editing, back: event.target.value })} />
                                    <div className="flex justify-end gap-2">
                                        <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(null)}>Cancelar</Button>
                                        <Button type="submit" size="sm">Salvar</Button>
                                    </div>
                                </form>
                            ) : (
                                <div className="flex items-start gap-1">
                                    <details className="min-w-0 flex-1">
                                        <summary className="cursor-pointer whitespace-pre-wrap font-medium wrap-break-word">{card.front}</summary>
                                        <p className="mt-2 whitespace-pre-wrap border-t pt-2 text-muted-foreground wrap-break-word">{card.back}</p>
                                    </details>
                                    <Button type="button" variant="ghost" size="icon-sm" aria-label="Editar cartão" title="Editar" onClick={() => setEditing(card)}><Pencil className="size-4" /></Button>
                                    <Button type="button" variant="ghost" size="icon-sm" aria-label="Excluir cartão" title="Excluir" onClick={() => void remove(card)} className="hover:text-destructive"><Trash2 className="size-4" /></Button>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            )}

            {adding && (
                <AddFlashcardDialog open onOpenChange={(open) => { setAdding(open); if (!open) reload(); }} subjectTitle={topic.subject.title} subjectColor={topic.subject.color} topicTitle={title} />
            )}
        </div>
    );
}

/** Renomear e excluir o assunto. */
export function TopicActions({ topic, title, onRenamed, onDeleted }: { topic: Topic; title: string; onRenamed: (title: string) => void; onDeleted: () => void }) {
    const router = useRouter();
    const [mode, setMode] = useState<"rename" | "delete" | null>(null);
    const [name, setName] = useState(title);
    const [busy, setBusy] = useState(false);

    async function rename(event: React.FormEvent) {
        event.preventDefault();
        if (!name.trim()) return toast.error("Informe o nome do assunto.");
        setBusy(true);
        if (await run(() => updateTopicFieldsAction(topic.id, { title: name.trim() }), "Renomeando...")) {
            onRenamed(name.trim());
            setMode(null);
            router.refresh();
        }
        setBusy(false);
    }

    async function remove() {
        const formData = new FormData();
        formData.append("topicId", topic.id);
        formData.append("subject_id", topic.subject.id);
        setBusy(true);
        const ok = await run(() => deleteTopicAction(formData), "Excluindo assunto...");
        setBusy(false);
        if (ok) {
            setMode(null);
            onDeleted();
            router.refresh();
        }
    }

    return (
        <>
            <span className="flex shrink-0">
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Renomear assunto" title="Renomear assunto" onClick={() => { setName(title); setMode("rename"); }}>
                    <Pencil className="size-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Excluir assunto" title="Excluir assunto" className="hover:text-destructive" onClick={() => setMode("delete")}>
                    <Trash2 className="size-4" />
                </Button>
            </span>

            <Dialog open={mode !== null} onOpenChange={(open) => !open && setMode(null)}>
                <DialogContent showCloseButton={false}>
                    <DialogHeader>
                        <DialogTitle>{mode === "delete" ? "Excluir assunto?" : "Renomear assunto"}</DialogTitle>
                        <DialogDescription>
                            {mode === "delete" ? `“${title}” será excluído, com suas revisões e anexos. Não dá para desfazer.` : "Informe o novo nome."}
                        </DialogDescription>
                    </DialogHeader>
                    {mode === "rename" ? (
                        <form onSubmit={rename} className="flex flex-col gap-3">
                            <Input value={name} onChange={(event) => setName(event.target.value)} aria-label="Nome do assunto" autoFocus />
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setMode(null)}>Cancelar</Button>
                                <Button type="submit" disabled={busy}>Salvar</Button>
                            </DialogFooter>
                        </form>
                    ) : (
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setMode(null)}>Cancelar</Button>
                            <Button variant="destructive" disabled={busy} onClick={() => void remove()}>Excluir</Button>
                        </DialogFooter>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
