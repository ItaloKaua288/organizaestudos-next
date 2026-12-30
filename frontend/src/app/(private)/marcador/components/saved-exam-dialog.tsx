"use client";

import { getExamAction } from "@/actions/exams.actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { parseQuestions, type ParsedQuestion } from "@/lib/question-parser";
import { cn } from "@/lib/utils";
import type { ExamDetail, SavedExam, SavedExamAnswer } from "@/types/exam";
import { useEffect, useState } from "react";

const ANSWERS_KEY = "oe:marcador:answers";

/** Respostas guardadas no navegador (fallback para provas corrigidas antes desse dado ir para o banco). */
function readLocalAnswers(examId: string): SavedExamAnswer[] | null {
    try {
        const stored = JSON.parse(localStorage.getItem(ANSWERS_KEY) ?? "{}") as Record<string, SavedExamAnswer[]>;
        const answers = stored?.[examId];
        return Array.isArray(answers) ? answers : null;
    } catch {
        return null;
    }
}

type Props = {
    exam: SavedExam;
    onOpenChange: (open: boolean) => void;
    /** Respostas da sessão atual, quando a prova aberta é a que está no marcador. */
    fallbackAnswers?: SavedExamAnswer[] | null;
};

export function SavedExamDialog({ exam, onOpenChange, fallbackAnswers = null }: Props) {
    const [detail, setDetail] = useState<ExamDetail | null>(null);
    const [questions, setQuestions] = useState<ParsedQuestion[]>([]);
    const [hasSavedAnswers, setHasSavedAnswers] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;

        getExamAction(exam.id)
            .then((result) => {
                if (!active) return;
                if (!result.success) {
                    setError(result.message);
                    return;
                }
                const parsed = parseQuestions(result.exam.text);
                const saved = result.exam.lastAnswers;
                const answerList = saved && saved.length > 0 ? saved : (fallbackAnswers ?? readLocalAnswers(exam.id));
                const answers = new Map((answerList ?? []).map((answer) => [answer.n, answer.marcada]));
                setDetail(result.exam);
                setHasSavedAnswers(Boolean(answerList && answerList.length > 0));
                setQuestions(parsed.map((question) => ({ ...question, marcada: answers.get(question.n) ?? "" })));
            })
            .catch(() => {
                if (active) setError("Não foi possível abrir a prova.");
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [exam, fallbackAnswers]);
    const resultSummary = detail?.lastAt && detail.lastAnswered !== null
        ? `Última tentativa: ${detail.lastCorrect} de ${detail.lastAnswered} acertos em ${new Date(detail.lastAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`
        : "Ainda não corrigida";

    return (
        <Dialog open={exam !== null} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
                <div className="shrink-0 border-b px-6 pt-6 pb-4 pr-12">
                    <DialogHeader>
                        <DialogTitle>Questões da prova</DialogTitle>
                        <DialogDescription>
                            {exam.subjectTitle} › {exam.topicTitle}
                        </DialogDescription>
                    </DialogHeader>
                    {!loading && !error && detail && (
                        <p className="mt-2 text-sm text-muted-foreground">{resultSummary}</p>
                    )}
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                    {loading && <p className="py-8 text-center text-sm text-muted-foreground">Carregando questões…</p>}
                    {error && <p role="alert" className="py-8 text-center text-sm text-destructive">{error}</p>}

                    {!loading && !error && detail && (
                        questions.length === 0 ? (
                            <p className="py-8 text-center text-sm text-muted-foreground">Não foi possível ler as questões desta prova.</p>
                        ) : (
                            <ol className="flex flex-col gap-4">
                                {questions.map((question) => (
                                    <li key={question.n} className="rounded-xl border p-4">
                                        <h3 className="font-heading text-base font-semibold">Questão {question.n}</h3>
                                        <p className="mt-2 wrap-anywhere whitespace-pre-wrap">{question.enun}</p>
                                        <ul className="mt-3 flex flex-col gap-2">
                                            {question.alts.map((alternative, index) => {
                                                const letter = (question.ce ? "CE" : "ABCDE")[index];
                                                const chosen = question.marcada === letter;
                                                const isAnswerKey = Boolean(question.gab) && question.gab === letter;
                                                const chosenWrong = hasSavedAnswers && chosen && Boolean(question.gab) && !isAnswerKey;
                                                const chosenOnly = chosen && !isAnswerKey && !chosenWrong;

                                                return (
                                                    <li
                                                        key={letter}
                                                        className={cn(
                                                            "flex min-w-0 items-start gap-3 rounded-xl border border-transparent px-2 py-1.5",
                                                            chosenOnly && "border-primary bg-primary/10",
                                                            isAnswerKey && "border-emerald-500 bg-emerald-500/15",
                                                            chosenWrong && "border-red-500 bg-red-500/15",
                                                        )}
                                                    >
                                                        <span
                                                            className={cn(
                                                                "flex size-8 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold",
                                                                chosen
                                                                    ? "border-primary bg-primary text-primary-foreground"
                                                                    : isAnswerKey
                                                                        ? "border-emerald-500 bg-emerald-500 text-white"
                                                                        : "text-primary",
                                                            )}
                                                        >
                                                            {letter}
                                                        </span>
                                                        <span className="min-w-0 flex-1 py-1 wrap-anywhere">{alternative}</span>
                                                        <span className="flex shrink-0 flex-wrap justify-end gap-1 py-1">
                                                            {chosen && <Badge variant="secondary">Sua resposta</Badge>}
                                                            {isAnswerKey && !hasSavedAnswers && <Badge variant="outline">Gabarito</Badge>}
                                                        </span>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                        {hasSavedAnswers ? (
                                            <p className="mt-3 text-sm font-semibold">
                                                {!question.gab
                                                    ? "Sem gabarito para esta questão."
                                                    : !question.marcada
                                                        ? `Em branco. Resposta: ${question.gab}`
                                                        : question.marcada === question.gab
                                                            ? "Você acertou."
                                                            : `Você errou. Resposta: ${question.gab}`}
                                            </p>
                                        ) : (
                                            question.gab && <p className="mt-3 text-sm font-semibold">Gabarito: {question.gab}</p>
                                        )}
                                    </li>
                                ))}
                            </ol>
                        )
                    )}
                </div>

                <DialogFooter className="mx-0 mb-0 shrink-0">
                    <DialogClose render={<Button type="button" variant="outline" />}>Fechar</DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
