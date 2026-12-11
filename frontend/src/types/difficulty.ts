import type { TopicPriority } from "./topic";

/** ATENCAO = vale prestar atenção; DIFICIL = vários sinais de dificuldade. */
export type DifficultyLevel = "ATENCAO" | "DIFICIL";

export interface DifficultyItem {
    topicId: string;
    title: string;
    subjectId: string;
    subjectTitle: string;
    subjectColor: string;
    priority: TopicPriority;
    level: DifficultyLevel;
    score: number;
    /** Motivos escritos para o estudante (ex.: "48% de acerto em 25 questões"). */
    reasons: string[];
    accuracy: number | null;
    answered: number;
    wrongPending: number;
}

export interface DifficultyState {
    status: "ok" | "error";
    /** % de acerto abaixo do qual o assunto conta como difícil (do perfil). */
    threshold: number;
    minQuestions: number;
    topics: DifficultyItem[];
}
