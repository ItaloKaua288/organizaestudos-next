export interface SkeletonSection {
    title: string;
    content: string;
}

export interface EssaySkeleton {
    id: string;
    name: string;
    description: string;
    sections: SkeletonSection[];
    favorite: boolean;
    createdAt: string;
}

export interface EssaySkeletonInput {
    name: string;
    description: string;
    sections: SkeletonSection[];
    favorite: boolean;
}
