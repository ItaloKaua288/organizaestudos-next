import {
    CalendarClock,
    Captions,
    ChartColumn,
    CircleUser,
    Kanban,
    Layers,
    LayoutDashboard,
    NotepadText,
    PenLine,
    RotateCw,
    type LucideIcon, ListChecks } from "lucide-react";

export type GuideStep = { title: string; text: string; href?: string; linkLabel?: string };

/** Passo a passo para quem acabou de chegar. */
export const START_STEPS: GuideStep[] = [
    {
        title: "Crie o seu perfil de estudo",
        text: "Um perfil é um concurso ou prova. Cada perfil tem as próprias matérias, revisões, notas e desempenho, então nada se mistura. Crie e troque de perfil pelo seletor no menu (ou na barra lateral). A data da prova você informa no Dashboard.",
        href: "/",
        linkLabel: "Abrir o Dashboard",
    },
    {
        title: "Cadastre as matérias",
        text: "Crie uma matéria para cada disciplina do edital. Dê uma cor para reconhecê-la de longe nas outras telas.",
        href: "/materias",
        linkLabel: "Ir para Matérias",
    },
    {
        title: "Adicione os assuntos",
        text: "Dentro de cada matéria, cadastre os assuntos do edital. Dá para criar subassuntos (o assunto vira uma pasta), arrastar para reordenar, guardar um link e anexar arquivos. Com a matéria aberta, a tecla N cria um assunto novo.",
    },
    {
        title: "Estude e marque como concluído",
        text: "Quando terminar um assunto, mude o status para Concluído. Na hora, o site agenda as 3 revisões dele sozinho: você não precisa anotar datas.",
    },
    {
        title: "Revise no dia certo",
        text: "Abra Revisões ou olhe o Dashboard: lá aparece o que vence hoje. Ao marcar Feito, você diz como foi (muito difícil a fácil) e a próxima data se ajusta.",
        href: "/revisoes",
        linkLabel: "Ir para Revisões",
    },
    {
        title: "Registre questões e acompanhe",
        text: "Depois de resolver questões, registre quantas fez e quantas acertou em cada assunto. O Desempenho mostra seus pontos fracos e a evolução.",
        href: "/desempenho",
        linkLabel: "Ver o Desempenho",
    },
];

export type GuidePage = {
    href: string;
    label: string;
    icon: LucideIcon;
    summary: string;
    howTo: string[];
};

/** O que cada página faz e como usar. */
export const PAGES: GuidePage[] = [
    {
        href: "/",
        label: "Dashboard",
        icon: LayoutDashboard,
        summary: "Seu ponto de partida: o que estudar e revisar hoje.",
        howTo: [
            "Veja o progresso geral e o status de cada matéria.",
            "“Estudar hoje” vem do seu cronograma e “Revisar hoje” traz as revisões que vencem.",
            "É aqui que você informa a data da prova do perfil ativo.",
        ],
    },
    {
        href: "/materias",
        label: "Matérias",
        icon: Captions,
        summary: "Suas disciplinas e os assuntos de cada uma.",
        howTo: [
            "Crie matérias e, dentro delas, os assuntos do edital.",
            "Clique no título de um assunto para abrir os detalhes: revisões, material, questões e anotações.",
            "Mude o status do assunto (Pendente, Estudando, Concluído) para controlar o progresso.",
            "Desative uma matéria para escondê-la das revisões, do cronograma e do Dashboard sem apagar nada.",
            "Use Exportar / Importar para levar seus dados ou fazer uma cópia de segurança.",
        ],
    },
    {
        href: "/kanban",
        label: "Quadro",
        icon: Kanban,
        summary: "Os assuntos em colunas, por etapa de estudo.",
        howTo: [
            "Arraste um card entre as colunas para mudar o status do assunto.",
            "Clique no card para abrir os detalhes.",
            "No celular, use as setas do card para mover.",
        ],
    },
    {
        href: "/revisoes",
        label: "Revisões",
        icon: RotateCw,
        summary: "Tudo que precisa ser revisado, separado em 1ª, 2ª e 3ª revisão.",
        howTo: [
            "Veja as atrasadas, as de hoje e as próximas. Os filtros ajudam a focar.",
            "Clique em Feito, escolha como foi e a próxima data é calculada. As teclas 1 a 4 também avaliam.",
            "O botão Limite diário evita acumular muitas revisões no mesmo dia.",
            "O botão Espaçamento muda o quanto a 3ª revisão cresce: muito curto, curto, padrão, longo ou personalizado.",
        ],
    },
    {
        href: "/cronograma",
        label: "Cronograma",
        icon: CalendarClock,
        summary: "Seu planejamento da semana e o ciclo de estudos.",
        howTo: [
            "Monte a semana definindo horários de cada matéria.",
            "No ciclo, cada sessão pode ser iniciada, concluída, pulada ou cancelada, e o histórico guarda as voltas.",
            "Alterne a visualização para o formato que preferir.",
        ],
    },
    {
        href: "/notas",
        label: "Notas",
        icon: NotepadText,
        summary: "Anotações organizadas por matéria.",
        howTo: [
            "Escreva com um editor completo: títulos, listas, destaque e mais.",
            "Use tags e fixe as notas importantes.",
            "Ligue uma nota a outra e anexe arquivos.",
        ],
    },
    {
        href: "/flashcards",
        label: "Flashcards",
        icon: Layers,
        summary: "Baralhos para memorizar com repetição espaçada.",
        howTo: [
            "Crie baralhos e cartões (frente e verso), ou importe os seus.",
            "Estude os cartões do dia: você avalia cada um e o site decide quando ele volta.",
            "Dá para exportar os baralhos.",
        ],
    },
    {
        href: "/marcador",
        label: "Marcador de questões",
        icon: ListChecks,
        summary: "Transforme o texto de uma prova em questões para resolver.",
        howTo: [
            "Escolha o assunto, cole a prova com as alternativas em linhas separadas e clique em Gerar questões.",
            "Marque a resposta, risque alternativas com a tesoura e rabisque com o lápis.",
            "Com o gabarito no fim do texto, o botão Corrigir mostra seus acertos.",
            "Depois de corrigir, use Registrar no desempenho para somar o resultado ao assunto.",
            "A prova fica em Provas salvas, para refazer quando quiser.",
        ],
    },
    {
        href: "/desempenho",
        label: "Desempenho",
        icon: ChartColumn,
        summary: "Seus acertos, pontos fracos e o ritmo até a prova.",
        howTo: [
            "Registre questões (feitas e acertadas) por assunto, pelo botão de registrar ou pelo painel do assunto.",
            "Resumo e Matérias e registros mostram gráficos e a evolução de cada assunto.",
            "Prova mostra a projeção até a data da prova.",
            "Questões erradas guarda as que você errou, para refazer na próxima revisão do assunto.",
        ],
    },
    {
        href: "/redacao",
        label: "Redação",
        icon: PenLine,
        summary: "Para quem vai fazer prova com redação.",
        howTo: [
            "Redações: registre o tema, a data e a nota de cada critério.",
            "Evolução e Erros mostram como suas notas mudam e onde você perde mais pontos.",
            "Repertório guarda citações, dados e leis para usar nos textos.",
            "Esqueleto guarda seus modelos de estrutura, com modelos prontos de 3 e 4 parágrafos.",
        ],
    },
    {
        href: "/perfil",
        label: "Meu perfil",
        icon: CircleUser,
        summary: "Sua conta.",
        howTo: ["Mude o nome e a senha.", "Escolha como o menu de navegação aparece.", "Acompanhe o tempo de estudo registrado."],
    },
];

export type GuideFeature = { title: string; text: string };

/** Recursos que ajudam, espalhados pelo site. */
export const FEATURES: GuideFeature[] = [
    {
        title: "Revisões automáticas",
        text: "Ao concluir um assunto, ele ganha a 1ª revisão em 1 dia, a 2ª em 7 e a 3ª em 30. A 3ª se repete: o intervalo cresce quando você vai bem e encolhe quando erra, até no máximo 60 dias.",
    },
    {
        title: "Prioridade do assunto",
        text: "No painel de um assunto, marque como Importante ou Crítico. Esses assuntos voltam em intervalos menores, aparecem primeiro na fila e o Crítico nunca é adiado pelo limite diário. Use o filtro Prioritários para ver só eles.",
    },
    {
        title: "Questões erradas",
        text: "Guarde as questões que você errou e ligue cada uma a um assunto. Na próxima revisão desse assunto, você vê o aviso e refaz as questões, marcando se acertou.",
    },
    {
        title: "Registro de questões",
        text: "Informe quantas questões você fez e quantas acertou em cada assunto. É isso que alimenta os gráficos de Desempenho e mostra o último assunto estudado.",
    },
    {
        title: "Busca global",
        text: "Aperte Ctrl + K em qualquer página para buscar matérias, assuntos e notas.",
    },
    {
        title: "Atalhos de teclado",
        text: "Aperte ? para ver a lista. Os principais: N cria um item novo; G seguido de uma letra vai para uma página (G e depois R abre Revisões); 1 a 4 avalia uma revisão.",
    },
    {
        title: "Perfis de estudo",
        text: "Estude para mais de um concurso sem misturar. Cada perfil tem a sua data de prova, o seu limite diário e o seu modo de espaçamento.",
    },
    {
        title: "Tema e celular",
        text: "O site tem tema claro e escuro e funciona bem no celular, com uma barra de atalhos na parte de baixo.",
    },
];

export type GuideQuestion = { question: string; answer: string };

export const FAQ: GuideQuestion[] = [
    {
        question: "Concluí um assunto e ele não aparece em Revisões.",
        answer: "Recarregue a página. Se o assunto tem subassuntos, ele é só uma pasta: o status e as revisões ficam em cada subassunto.",
    },
    {
        question: "O que significam Muito difícil, Difícil, Bom e Fácil?",
        answer: "É a sua avaliação ao concluir uma revisão. Muito difícil e Difícil trazem a próxima revisão mais cedo; Bom segue o padrão; Fácil espaça mais.",
    },
    {
        question: "Marquei uma revisão como Feito sem querer. E agora?",
        answer: "Abra o assunto (clique no título) e, na lista de revisões, use Desfazer na revisão concluída. A data volta como estava.",
    },
    {
        question: "Posso mudar as datas das revisões?",
        answer: "Pode. No assunto, abra a edição (ícone de lápis ou o menu de três pontos) e altere a data da 1ª, da 2ª e da 3ª revisão.",
    },
    {
        question: "Como estudo para dois concursos ao mesmo tempo?",
        answer: "Crie um perfil para cada um e troque pelo seletor de perfil. Matérias, revisões, notas e desempenho ficam separados.",
    },
    {
        question: "Tem muita revisão acumulada no mesmo dia. Dá para espalhar?",
        answer: "Dá. Em Revisões, use o Limite diário: quando o dia estiver cheio, as novas revisões vão para o próximo dia livre. O botão Organizar na 3ª revisão também redistribui.",
    },
    {
        question: "O que acontece se eu desativar uma matéria?",
        answer: "Ela some das revisões, do cronograma e do Dashboard, mas nada é apagado. Você pode ativar de novo quando quiser.",
    },
    {
        question: "Como faço uma cópia de segurança dos meus dados?",
        answer: "Na página Matérias, use Exportar / Importar. Você baixa suas matérias e assuntos e pode importar depois.",
    },
];
