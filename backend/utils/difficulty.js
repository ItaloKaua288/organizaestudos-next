/*
 * DIFICULDADE DO ASSUNTO
 * Mede o quanto um assunto está difícil para o estudante a partir de três sinais que o site já registra:
 *  - as últimas avaliações nas revisões (Muito difícil / Difícil);
 *  - o % de acerto nas questões (só vale com um mínimo de questões);
 *  - as questões erradas que ainda estão pendentes.
 * O limite de acerto é do perfil (Profile.difficultyThreshold). O sistema só sugere; nada muda sozinho.
 */
export const DEFAULT_DIFFICULTY_THRESHOLD = 60;
export const MIN_DIFFICULTY_THRESHOLD = 30;
export const MAX_DIFFICULTY_THRESHOLD = 90;
export const DIFFICULTY_MIN_QUESTIONS = 10;

const RATING_WINDOW = 3;
const WRONG_PENDING_FROM = 3;

/** Número inteiro de 30 a 90 ou null quando for inválido. */
export const parseDifficultyThreshold = (value) =>
    Number.isInteger(value) && value >= MIN_DIFFICULTY_THRESHOLD && value <= MAX_DIFFICULTY_THRESHOLD ? value : null;

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * @param ratings  avaliações das revisões, da mais antiga para a mais nova (ERROU | DIFICIL | BOM | FACIL)
 * @param answered questões respondidas no assunto
 * @param correct  questões acertadas
 * @param wrongPending questões erradas ainda pendentes
 * @param threshold % de acerto abaixo do qual o assunto conta como difícil
 * @returns { level: "ATENCAO" | "DIFICIL" | null, score, reasons, accuracy }
 */
export const assessDifficulty = ({ ratings = [], answered = 0, correct = 0, wrongPending = 0, threshold = DEFAULT_DIFFICULTY_THRESHOLD }) => {
    const reasons = [];
    let score = 0;

    const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : null;
    if (accuracy !== null && answered >= DIFFICULTY_MIN_QUESTIONS && accuracy < threshold) {
        // De 1 ponto (logo abaixo do limite) a 3 pontos (0% de acerto).
        score += 1 + ((threshold - accuracy) / threshold) * 2;
        reasons.push(`${accuracy}% de acerto em ${plural(answered, "questão", "questões")} (limite de ${threshold}%)`);
    }

    const recent = ratings.filter(Boolean).slice(-RATING_WINDOW);
    const hard = recent.filter((rating) => rating === "ERROU" || rating === "DIFICIL").length;
    const lastWasWorst = recent[recent.length - 1] === "ERROU";
    if (hard >= 2 || (hard >= 1 && lastWasWorst)) {
        score += hard + (lastWasWorst ? 1 : 0);
        reasons.push(`Avaliado como difícil ou muito difícil em ${hard} das últimas ${plural(recent.length, "revisão", "revisões")}`);
    }

    if (wrongPending >= WRONG_PENDING_FROM) {
        score += 1 + Math.min(2, (wrongPending - WRONG_PENDING_FROM) * 0.5);
        reasons.push(`${plural(wrongPending, "questão errada pendente", "questões erradas pendentes")}`);
    }

    const level = score >= 2.5 ? "DIFICIL" : score >= 1 ? "ATENCAO" : null;
    return { level, score: Math.round(score * 100) / 100, reasons, accuracy };
};
