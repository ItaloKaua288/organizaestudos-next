"use client";

import { createCardsAction, createDeckAction, getDecksAction } from "@/actions/flashcards.actions";
import { TagInput } from "@/components/tag-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldGroup } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Deck } from "@/types/flashcard";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";

const NEW_DECK = "__new__";

/** Cria flashcards sem sair do assunto: escolhe um baralho (ou cria um com o nome da matéria) e salva frente e verso. */
export function AddFlashcardDialog({ open, onOpenChange, subjectTitle, subjectColor, topicTitle, initialBack = "" }: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    subjectTitle: string;
    subjectColor: string;
    topicTitle: string;
    /** Verso já preenchido ao abrir (ex.: trecho selecionado em uma questão). */
    initialBack?: string;
}) {
    const [decks, setDecks] = useState<Deck[] | null>(null);
    const [deckId, setDeckId] = useState(NEW_DECK);
    const [front, setFront] = useState("");
    const [back, setBack] = useState(initialBack);
    const [tags, setTags] = useState<string[]>([]);
    const [saving, setSaving] = useState(false);
    const [added, setAdded] = useState(0);

    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        getDecksAction()
            .then((list) => {
                if (cancelled) return;
                setDecks(list);
                const sameName = list.find((d) => d.name.trim().toLowerCase() === subjectTitle.trim().toLowerCase());
                setDeckId(sameName?.id ?? NEW_DECK);
            })
            .catch(() => !cancelled && setDecks([]));
        return () => {
            cancelled = true;
        };
    }, [open, subjectTitle]);

    async function save(keepOpen: boolean) {
        if (!front.trim() || !back.trim()) {
            toast.error("Preencha a frente e o verso do cartão.");
            return;
        }
        setSaving(true);
        try {
            let target = deckId;
            if (target === NEW_DECK) {
                const created = await createDeckAction({ name: subjectTitle.slice(0, 80), color: subjectColor });
                if (!created.success || !created.deck) {
                    toast.error(created.message);
                    return;
                }
                target = created.deck.id;
                setDeckId(target);
                setDecks((prev) => [...(prev ?? []), created.deck as Deck]);
            }

            const result = await createCardsAction(target, [{ front: front.trim(), back: back.trim(), tags: tags.length ? tags : undefined }]);
            if (!result.success) {
                toast.error(result.message);
                return;
            }
            toast.success("Flashcard adicionado!");
            setFront("");
            setBack("");
            setAdded((n) => n + 1);
            if (!keepOpen) onOpenChange(false);
        } catch {
            toast.error("Não foi possível salvar o flashcard.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[90dvh] w-[95vw] flex-col overflow-hidden p-4 sm:max-w-md sm:p-6">
                <form
                    className="flex min-h-0 flex-1 flex-col"
                    onSubmit={(e) => {
                        e.preventDefault();
                        void save(false);
                    }}
                >
                    <DialogHeader className="shrink-0">
                        <DialogTitle>Adicionar flashcard</DialogTitle>
                        <DialogDescription className="truncate">Sobre: {topicTitle}</DialogDescription>
                    </DialogHeader>

                    <div className="min-h-0 flex-1 overflow-y-auto px-1 py-4">
                        <FieldGroup>
                            <Field>
                                <Label htmlFor="fc-deck">Baralho</Label>
                                <select
                                    id="fc-deck"
                                    value={deckId}
                                    onChange={(e) => setDeckId(e.target.value)}
                                    disabled={decks === null || saving}
                                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
                                >
                                    <option value={NEW_DECK}>Novo baralho: {subjectTitle}</option>
                                    {(decks ?? []).map((d) => (
                                        <option key={d.id} value={d.id}>{d.name}</option>
                                    ))}
                                </select>
                            </Field>
                            <Field>
                                <Label htmlFor="fc-front">Frente</Label>
                                <Textarea id="fc-front" className="min-h-20" maxLength={5000} value={front} onChange={(e) => setFront(e.target.value)} placeholder="Pergunta ou termo" />
                            </Field>
                            <Field>
                                <Label htmlFor="fc-back">Verso</Label>
                                <Textarea id="fc-back" className="min-h-20" maxLength={5000} value={back} onChange={(e) => setBack(e.target.value)} placeholder="Resposta" />
                            </Field>
                            <Field>
                                <Label htmlFor="fc-tags">Tags (opcional)</Label>
                                <TagInput id="fc-tags" value={tags} onChange={setTags} />
                            </Field>
                        </FieldGroup>
                        {added > 0 && <p className="mt-3 text-xs text-muted-foreground">{added} cartão(ões) adicionado(s) nesta sessão.</p>}
                    </div>

                    <DialogFooter className="mt-auto shrink-0 gap-2 pt-2 sm:gap-2">
                        <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
                            {added > 0 ? "Concluir" : "Cancelar"}
                        </Button>
                        <Button type="button" variant="secondary" disabled={saving} onClick={() => void save(true)}>
                            Salvar e adicionar outro
                        </Button>
                        <Button type="submit" disabled={saving}>Salvar</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
