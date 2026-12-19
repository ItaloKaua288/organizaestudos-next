import { Attachment } from "./apiResponse";
import type { CustomIntervals, ReviewSpacing } from "./profile";
import { Subject } from "./subject";


/** PENDENTE = a estudar · ESTUDANDO = em andamento · CONCLUIDO = estudado (entra no ciclo de revisões). */
export type TopicStatus = 'PENDENTE' | 'ESTUDANDO' | 'CONCLUIDO';

/** Ênfase do assunto: NORMAL (padrão), IMPORTANTE ou CRITICO. */
export type TopicPriority = 'NORMAL' | 'IMPORTANTE' | 'CRITICO';

export interface Topic {
    id: string;
    title: string;
    status: TopicStatus;
    subject: Subject;
    order: number;
    /** Id do assunto pai quando este item é um subassunto (apenas 1 nível). null = assunto principal. */
    parentId?: string | null;
    /** Título do assunto pai (só para exibição). */
    parentTitle?: string | null;
    /**
     * true quando o assunto tem subassuntos: ele vira apenas um organizador (sem status, revisões,
     * anexos, link ou questões próprias) e o progresso vem dos subassuntos.
     */
    isContainer?: boolean;
    /** Quantidade de subassuntos (só quando isContainer). */
    subtopicsTotal?: number;
    /** Quantidade de subassuntos concluídos (só quando isContainer). */
    subtopicsDone?: number;
    reviews: {
        first: { date: string; concluded: boolean };
        second: { date: string; concluded: boolean };
        third: { date: string; concluded: boolean };
    };
    /** Intervalo atual (em dias) da revisão recorrente de 30 dias; padrão 30. */
    reviewInterval?: number;
    /** Modo de espaçamento da 3ª revisão do perfil do assunto (usado para mostrar as próximas datas). */
    reviewSpacing?: ReviewSpacing;
    /** Dias de cada avaliação quando o modo é personalizado. */
    reviewCustom?: CustomIntervals | null;
    /** Data da última revisão concluída (ISO); null se nunca revisou. */
    lastReviewedAt?: string | null;
    /** Ênfase do assunto; ausente = NORMAL. */
    priority?: TopicPriority;
    /** false quando o perfil desligou o encurtamento das revisões de assuntos prioritários. */
    reviewBoost?: boolean;
    link: string | null;
    attachments: Attachment[];
}

