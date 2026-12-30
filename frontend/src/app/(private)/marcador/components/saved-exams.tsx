"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { SavedExam } from "@/types/exam";
import { RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";

const lastResult = (exam: SavedExam) =>
    exam.lastAt && exam.lastAnswered !== null
        ? `Última: ${exam.lastCorrect} de ${exam.lastAnswered} em ${new Date(exam.lastAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`
        : "Ainda não corrigida";

type Props = {
    exams: SavedExam[];
    busy: boolean;
    onOpen: (exam: SavedExam) => void;
    onRedo: (exam: SavedExam) => void;
    onDelete: (exam: SavedExam) => void;
};

export function SavedExams({ exams, busy, onOpen, onRedo, onDelete }: Props) {
    // Excluir pede um segundo clique.
    const [confirming, setConfirming] = useState("");

    return (
        <Card>
            <CardContent>
                <h2 className="font-heading text-base font-semibold">Provas salvas</h2>
                <ul className="mt-2 flex flex-col divide-y">
                    {exams.map((exam) => (
                        <li key={exam.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                            <button
                                type="button"
                                onClick={() => onOpen(exam)}
                                title="Ver questões da prova"
                                className="min-w-0 flex-1 basis-60 cursor-pointer rounded-lg text-left outline-none transition-colors hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/40"
                            >
                                <span className="block truncate text-sm font-medium">{exam.subjectTitle} › {exam.topicTitle}</span>
                                <span className="block truncate text-sm text-muted-foreground">{exam.preview}</span>
                                <span className="block text-xs text-muted-foreground">
                                    {exam.total} {exam.total === 1 ? "questão" : "questões"} · {lastResult(exam)}
                                </span>
                            </button>
                            <div className="flex gap-1">
                                <Button variant="outline" size="sm" disabled={busy} onClick={() => onRedo(exam)}>
                                    <RotateCcw aria-hidden /> Refazer
                                </Button>
                                <Button
                                    variant={confirming === exam.id ? "destructive" : "ghost"}
                                    size="sm"
                                    disabled={busy}
                                    aria-label={confirming === exam.id ? "Confirmar exclusão" : "Excluir prova"}
                                    onBlur={() => setConfirming("")}
                                    onClick={() => (confirming === exam.id ? onDelete(exam) : setConfirming(exam.id))}
                                >
                                    <Trash2 aria-hidden />
                                    {confirming === exam.id && "Excluir?"}
                                </Button>
                            </div>
                        </li>
                    ))}
                </ul>
            </CardContent>
        </Card>
    );
}
