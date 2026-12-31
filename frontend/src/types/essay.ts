export interface EssayCriterionDefinition {
    name: string;
    max: number;
}

export interface EssayCriterionScore extends EssayCriterionDefinition {
    score: number;
}

export interface Essay {
    id: string;
    theme: string;
    /** Dia em que foi escrita (AAAA-MM-DD). */
    writtenAt: string;
    durationMinutes: number | null;
    lines: number | null;
    criteria: EssayCriterionScore[];
    totalScore: number;
    maxScore: number;
    /** Nota total em % da nota máxima. */
    percent: number;
    /** Erros observados nesta redação. */
    errors: string[];
    text: string;
    /** Texto com formatação (HTML do editor). */
    textHtml: string;
    notes: string;
    /** Rascunho sem nota. */
    draft?: boolean;
    /** Anotações livres; não entram no texto nem no PDF. */
    scratch?: string;
}

export interface EssaysState {
    essays: Essay[];
    /** Critérios atuais do perfil (usados nas próximas redações). */
    criteria: EssayCriterionDefinition[];
    isDefaultCriteria: boolean;
}

export interface EssayInput {
    theme: string;
    writtenAt: string;
    durationMinutes: number | null;
    lines: number | null;
    criteria: EssayCriterionScore[];
    errors: string[];
    text: string;
    /** Texto com formatação (HTML do editor). */
    textHtml: string;
    notes: string;
    /** Rascunho sem nota. */
    draft?: boolean;
    /** Anotações livres; não entram no texto nem no PDF. */
    scratch?: string;
}
