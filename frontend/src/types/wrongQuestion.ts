export interface WrongQuestion {
    id: string;
    topicId: string;
    statement: string;
    answer: string;
    source: string;
    resolved: boolean;
    reviewCount: number;
    lastReviewedAt: string | null;
    createdAt: string;
}

export interface WrongQuestionInput {
    statement: string;
    answer: string;
    source: string;
    resolved?: boolean;
}
