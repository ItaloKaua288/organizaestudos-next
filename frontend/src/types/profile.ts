/** Modo de espaçamento da 3ª revisão: intervalos menores (curto) ou maiores (longo). */
export type ReviewSpacing = "muito_curto" | "curto" | "padrao" | "longo" | "personalizado";

/** Dias até a próxima 3ª revisão para cada avaliação, no modo personalizado. */
export interface CustomIntervals {
    ERROU: number;
    DIFICIL: number;
    BOM: number;
    FACIL: number;
}

export interface Profile {
    id: string;
    name: string;
    /** Quantidade de matérias cadastradas no perfil. */
    subjectsCount: number;
    /** Dia da prova do concurso (AAAA-MM-DD) ou null quando ainda não foi informado. */
    examDate: string | null;
    /** Máximo de revisões em um mesmo dia (ou null = sem limite). */
    reviewDailyLimit: number | null;
    reviewSpacing?: ReviewSpacing;
    /** Dias de cada avaliação no modo personalizado (ou null). */
    reviewCustomIntervals?: CustomIntervals | null;
    /** Assuntos importantes/críticos voltam em intervalos menores (padrão: ligado). */
    reviewPriorityBoost?: boolean;
    /** % de acerto abaixo do qual um assunto é sugerido como difícil (30 a 90, padrão 60). */
    difficultyThreshold?: number;
}

export interface ProfilesState {
    profiles: Profile[];
    activeProfileId: string | null;
}

export interface ProfileActionResult {
    success: boolean;
    message: string;
    profile?: Profile;
}
