"use client";

import { AddFlashcardDialog } from "@/components/add-flashcard-dialog";
import { CreateNoteDialog } from "@/components/Create-note-dialog";
import type { QuestionGroup } from "@/components/question-log-dialog";
import { Button } from "@/components/ui/button";
import { Layers, NotebookPen } from "lucide-react";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";

type Selected = { text: string; question: string; top: number; bottom: number; center: number };

type Draft = { kind: "card" | "note"; text: string; question: string };

const DEFAULT_COLOR = "#2f7df6";
/** Metade da largura do menu, para ele não sair da tela. */
const HALF_WIDTH = 112;

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** O trecho vira uma citação, com um parágrafo vazio depois para o comentário do estudante. */
const toNoteContent = (text: string) =>
    `<blockquote>${text.split("\n").filter((line) => line.trim()).map((line) => `<p>${escapeHtml(line)}</p>`).join("")}</blockquote><p></p>`;

/** Lê a seleção atual, só quando ela começa e termina dentro das questões. */
function readSelection(list: HTMLElement | null): Selected | null {
    const selection = window.getSelection();
    if (!list || !selection || selection.isCollapsed || selection.rangeCount === 0) return null;

    const text = selection.toString().trim();
    const range = selection.getRangeAt(0);
    if (!text || !list.contains(range.startContainer) || !list.contains(range.endContainer)) return null;

    const start = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
    const question = start?.closest<HTMLElement>("[data-question]")?.dataset.question ?? "";
    const box = range.getBoundingClientRect();

    return { text, question, top: box.top, bottom: box.bottom, center: box.left + box.width / 2 };
}

type Props = {
    listRef: React.RefObject<HTMLDivElement | null>;
    groups: QuestionGroup[];
    /** Assunto da prova aberta ("" quando não há). */
    topicId: string;
};

/** Menu que aparece ao selecionar um trecho das questões: criar flashcard ou nota com ele. */
export function SelectionActions({ listRef, groups, topicId }: Props) {
    const [selected, setSelected] = useState<Selected | null>(null);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [noteSubjectId, setNoteSubjectId] = useState("");

    const subject = groups.find((group) => group.topics.some((topic) => topic.id === topicId));
    const topic = subject?.topics.find((item) => item.id === topicId);

    useEffect(() => {
        let dragging = false;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const refresh = () => setSelected(readSelection(listRef.current));
        // Espera a seleção parar de mudar (teclado e alças do celular).
        const schedule = () => {
            clearTimeout(timer);
            if (!dragging) timer = setTimeout(refresh, 200);
        };
        const down = (event: PointerEvent) => {
            if (event.target instanceof Element && event.target.closest("[data-selection-menu]")) return;
            dragging = true;
            setSelected(null);
        };
        const up = () => {
            dragging = false;
            schedule();
        };
        const onScroll = () => setSelected((current) => (current ? readSelection(listRef.current) : null));

        document.addEventListener("selectionchange", schedule);
        window.addEventListener("pointerdown", down, true);
        window.addEventListener("pointerup", up, true);
        window.addEventListener("pointercancel", up, true);
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onScroll);
        return () => {
            clearTimeout(timer);
            document.removeEventListener("selectionchange", schedule);
            window.removeEventListener("pointerdown", down, true);
            window.removeEventListener("pointerup", up, true);
            window.removeEventListener("pointercancel", up, true);
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("resize", onScroll);
        };
    }, [listRef]);

    const choose = (kind: Draft["kind"]) => {
        if (!selected) return;
        if (kind === "note") {
            const subjectId = subject?.id ?? groups[0]?.id;
            if (!subjectId) return void toast.error("Cadastre uma matéria para criar notas.");
            setNoteSubjectId(subjectId);
        }
        setDraft({ kind, text: selected.text, question: selected.question });
        setSelected(null);
        window.getSelection()?.removeAllRanges();
    };

    // No toque, o menu do próprio celular fica acima do texto; o nosso vai para baixo.
    const below = selected !== null && (selected.top < 130 || window.matchMedia("(pointer: coarse)").matches);
    const questionLabel = draft?.question ? `Questão ${draft.question}` : "Questão";

    return (
        <>
            {selected && !draft && selected.bottom > 0 && selected.top < window.innerHeight && (
                <div
                    data-selection-menu
                    role="toolbar"
                    aria-label="Ações para o texto selecionado"
                    // Impede que o clique no menu desfaça a seleção.
                    onMouseDown={(event) => event.preventDefault()}
                    className="glass-popover fixed z-50 flex -translate-x-1/2 gap-1 rounded-full p-1 whitespace-nowrap select-none"
                    style={{
                        left: Math.min(Math.max(selected.center, HALF_WIDTH), window.innerWidth - HALF_WIDTH),
                        top: below ? Math.min(selected.bottom + 10, window.innerHeight - 52) : selected.top - 50,
                    }}
                >
                    <Button variant="ghost" size="sm" className="rounded-full" onClick={() => choose("card")}>
                        <Layers aria-hidden /> Flashcard
                    </Button>
                    <Button variant="ghost" size="sm" className="rounded-full" onClick={() => choose("note")}>
                        <NotebookPen aria-hidden /> Nota
                    </Button>
                </div>
            )}

            {draft?.kind === "card" && (
                <AddFlashcardDialog
                    open
                    onOpenChange={(next) => { if (!next) setDraft(null); }}
                    subjectTitle={subject?.title ?? "Marcador de questões"}
                    subjectColor={subject?.color ?? DEFAULT_COLOR}
                    topicTitle={topic?.title ?? questionLabel}
                    initialBack={draft.text.slice(0, 5000)}
                />
            )}

            {draft?.kind === "note" && (
                <CreateNoteDialog
                    hideTrigger
                    open
                    onOpenChange={(next) => { if (!next) setDraft(null); }}
                    subjectId={noteSubjectId}
                    subjectOptions={groups}
                    onSubjectChange={setNoteSubjectId}
                    initialTitle={`${questionLabel}${topic ? ` – ${topic.title}` : ""}`}
                    initialContent={toNoteContent(draft.text)}
                />
            )}
        </>
    );
}
