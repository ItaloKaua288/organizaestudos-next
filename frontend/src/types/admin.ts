export interface AdminSubject {
    _id: string;
    title: string;
    color: string;
    /** Matéria desativada some de revisões, cronograma e dashboard. */
    active: boolean;
    topicsCount: number;
}

export interface AdminProfile {
    _id: string;
    name: string;
    /** Dia da prova (ISO) ou null quando ainda não informado. */
    examDate: string | null;
}

export interface AdminUser {
    _id: string;
    name: string;
    email: string;
    isAdmin: boolean;
    isVerified: boolean;
    createdAt: string;
    lastLogin: string | null;
    /** Tempo de estudo registrado, em minutos. */
    totalStudyTime: number;
    profilesCount: number;
    profiles: AdminProfile[];
    questionsTotal: number;
    questionsCorrect: number;
    lastQuestionAt: string | null;
    flashcardsCount: number;
    decksCount: number;
    essaysCount: number;
    lastEssayAt: string | null;
    wrongQuestionsTotal: number;
    wrongQuestionsPending: number;
    subjectsCount: number;
    topicsCount: number;
    concludedTopicsCount: number;
    attachmentsCount: number;
    notesCount: number;
    subjects: AdminSubject[];
}

export interface AdminTopic {
    _id: string;
    title: string;
    status: string;
    /** Preenchido nos subassuntos (aponta para o assunto principal). */
    parentId: string | null;
}

export interface AdminProfileDetails extends AdminProfile {
    subjects: (Omit<AdminSubject, "topicsCount"> & { topics: AdminTopic[] })[];
}

export interface AdminUserDetailsState {
    status: "ok" | "error";
    profiles: AdminProfileDetails[];
}

export interface AdminUsersState {
    /** "forbidden": quem acessou não é administrador. */
    status: "ok" | "forbidden" | "error";
    users: AdminUser[];
    currentUserId: string | null;
}

export interface AdminUserInput {
    name: string;
    email: string;
    isAdmin: boolean;
    isVerified: boolean;
}

/** Campos que a API devolve ao editar um usuário (sem os totais de uso). */
export type AdminUserUpdated = Pick<
    AdminUser,
    "_id" | "name" | "email" | "isAdmin" | "isVerified" | "createdAt" | "lastLogin" | "totalStudyTime"
>;

export interface AdminActionResult {
    success: boolean;
    message: string;
    user?: AdminUserUpdated;
}
