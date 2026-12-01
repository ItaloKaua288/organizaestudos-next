export type RepertoireType = "CITACAO" | "FILME" | "LIVRO" | "DADO" | "FATO" | "LEGISLACAO" | "OUTRO";

export interface Repertoire {
    id: string;
    type: RepertoireType;
    title: string;
    /** Autor, obra, ano ou instituição. */
    source: string;
    /** A citação, o resumo ou o dado. */
    content: string;
    /** Em que tipo de argumento funciona. */
    usage: string;
    /** Eixos temáticos (saúde, meio ambiente…). */
    axes: string[];
    favorite: boolean;
    createdAt: string;
}

export interface RepertoireInput {
    type: RepertoireType;
    title: string;
    source: string;
    content: string;
    usage: string;
    axes: string[];
    favorite: boolean;
}
