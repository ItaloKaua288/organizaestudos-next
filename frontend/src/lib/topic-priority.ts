import type { TopicPriority } from "@/types/topic";

export const PRIORITIES: { value: TopicPriority; label: string; description: string }[] = [
    { value: "NORMAL", label: "Normal", description: "Sem ênfase." },
    { value: "IMPORTANTE", label: "Importante", description: "Volta em intervalos menores nas revisões." },
    { value: "CRITICO", label: "Crítico", description: "Intervalos ainda menores e nunca é empurrado pelo limite diário." },
];

const RANK: Record<TopicPriority, number> = { NORMAL: 0, IMPORTANTE: 1, CRITICO: 2 };

/** 0 (normal), 1 (importante) ou 2 (crítico): serve para ordenar do mais para o menos prioritário. */
export const priorityRank = (priority: TopicPriority | undefined | null) => RANK[priority ?? "NORMAL"] ?? 0;

export const isPrioritized = (priority: TopicPriority | undefined | null) => priorityRank(priority) > 0;

export const priorityLabel = (priority: TopicPriority | undefined | null) =>
    PRIORITIES.find((item) => item.value === (priority ?? "NORMAL"))?.label ?? "Normal";
