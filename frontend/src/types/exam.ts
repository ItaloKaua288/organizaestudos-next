/** Prova salva do Marcador, como aparece na lista. */
export interface SavedExam {
    id: string;
    topicId: string;
    topicTitle: string;
    subjectTitle: string;
    preview: string;
    total: number;
    lastCorrect: number | null;
    lastAnswered: number | null;
    lastAt: string | null;
}

/** Resposta marcada na última correção da prova. */
export interface SavedExamAnswer {
    n: number;
    marcada: string;
}

/** Prova salva aberta para visualização (texto completo e último resultado). */
export interface ExamDetail {
    id: string;
    topicId: string;
    text: string;
    lastCorrect: number | null;
    lastAnswered: number | null;
    lastAt: string | null;
    lastAnswers: SavedExamAnswer[] | null;
}
