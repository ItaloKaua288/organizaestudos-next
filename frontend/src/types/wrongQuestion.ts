export const WRONG_REASONS = [
    { value: "conteudo", label: "Não sabia o conteúdo" },
    { value: "esquecimento", label: "Esqueci" },
    { value: "interpretacao", label: "Interpretei mal" },
    { value: "atencao", label: "Falta de atenção" },
    { value: "chute", label: "Chutei" },
] as const;

export type WrongReason = (typeof WRONG_REASONS)[number]["value"] | "";

export const wrongReasonLabel = (reason: WrongReason | undefined) => WRONG_REASONS.find((entry) => entry.value === reason)?.label ?? "";

export interface WrongQuestion {
    id: string;
    topicId: string;
    statement: string;
    answer: string;
    source: string;
    reason?: WrongReason;
    resolved: boolean;
    reviewCount: number;
    lastReviewedAt: string | null;
    createdAt: string;
}

export interface WrongQuestionInput {
    statement: string;
    answer: string;
    source: string;
    reason?: WrongReason;
    resolved?: boolean;
}
