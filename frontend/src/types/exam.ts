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
