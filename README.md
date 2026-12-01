# 📚 OrganizaEstudos

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react" alt="React 19" />
  <img src="https://img.shields.io/badge/Node.js-20-339933?style=for-the-badge&logo=nodedotjs" alt="Node.js 20" />
  <img src="https://img.shields.io/badge/MongoDB-Atlas-47A248?style=for-the-badge&logo=mongodb" alt="MongoDB" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Tailwind-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel" />
  <img src="https://img.shields.io/badge/express.js-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express.js" />
</p>

Plataforma para organizar estudos de concursos e provas com foco em rotina, revisão espaçada e acompanhamento de desempenho. Um frontend em Next.js conversa com uma API REST em Express e MongoDB, e tudo é organizado por **perfil de estudo** (um por concurso/prova).

## Funcionalidades

### Organização do conteúdo
- **Perfis de estudo**: cada perfil (ex.: um concurso) tem suas próprias matérias, revisões, notas, cronograma, ciclo, desempenho e redações. Inclui data da prova, limite diário de revisões e critérios de correção personalizados.
- **Matérias e assuntos**: árvore de assuntos com pastas, reordenação por arrastar e soltar, status, cor, matéria ativa/inativa e estatísticas por matéria.
- **Quadro (Kanban)**: visão dos assuntos por etapa de estudo.
- **Anotações**: editor de texto rico, tags, links entre notas, anexos (Cloudinary) e exportação.

### Estudo e revisão
- **Revisões**: agenda de revisões por data, com gráfico dos próximos 14 dias (passe o mouse nas barras para ver as revisões do dia), avaliação de dificuldade e limite diário para não acumular.
- **Flashcards**: baralhos com repetição espaçada (SRS), importação e exportação.
- **Cronograma**: planejamento semanal e **ciclo de estudos** com sessões (iniciar, concluir, pular, cancelar) e histórico de voltas.
- **Registro de questões** por assunto, com acertos e erros.

### Redação
Página dedicada a provas com redação dissertativo-argumentativa, com abas:
- **Redações**: registro das redações com tema, data, nota por critério e observações.
- **Evolução**: gráfico da nota ao longo do tempo, por critério.
- **Erros**: análise dos critérios com mais perda de pontos.
- **Repertório**: banco pessoal de citações, dados, leis e fatos (busca, filtros, favoritos, copiar, editar e excluir com desfazer).
- **Esqueleto**: cadastro dos seus modelos de redação, com partes ordenáveis e orientação de cada uma (modelos prontos de 3 e 4 parágrafos, favoritar, duplicar, copiar e excluir com desfazer).

### Desempenho e visão geral
- **Dashboard** com progresso geral, status das matérias e foco nas tarefas do dia.
- **Desempenho** com gráficos por matéria e **evolução por assunto**.
- **Busca global** (`Ctrl + K`) em matérias, assuntos e notas.
- **Exportação e importação** dos dados.

### Conta e experiência
- Cadastro, login e logout com JWT em cookie `httpOnly`; edição de perfil e troca de senha.
- **Painel de administração** (somente administradores) para ver e gerenciar contas.
- Tema claro/escuro, layout responsivo e **atalhos de teclado**.

### Atalhos de teclado

| Atalho | Ação |
| --- | --- |
| `Ctrl + K` | Buscar |
| `N` | Novo assunto (matéria aberta) ou nova matéria (lista) |
| `?` | Mostrar a lista de atalhos |
| `G` depois `D` / `M` / `Q` / `R` / `C` / `N` / `P` / `E` / `F` | Ir para Dashboard / Matérias / Quadro / Revisões / Cronograma / Anotações / Desempenho / Redação / Flashcards |
| `1` a `4` | Avaliar a dificuldade de uma revisão (muito difícil a fácil) |

## Stack

**Frontend**: Next.js 16 (App Router, Server Actions), React 19, TypeScript, Tailwind CSS 4, shadcn/ui + Base UI, Lucide, Tiptap, dnd-kit, date-fns, Zod, react-hot-toast, next-themes.

**Backend**: Node.js, Express 5, MongoDB + Mongoose, JWT, bcryptjs, Multer + Cloudinary, Nodemailer, cookie-parser, CORS.

## Estrutura do projeto

```text
organizaestudos-next/
├── backend/
│   ├── api/                 # Entrada para a Vercel
│   ├── controllers/         # Regras de negócio
│   ├── db/                  # Conexão com o MongoDB
│   ├── mailtrap/            # Envio de e-mails (Nodemailer)
│   ├── middleware/          # verifyToken e attachProfile (perfil ativo)
│   ├── models/              # Schemas do Mongoose
│   ├── routes/              # Rotas da API
│   ├── utils/               # SRS, datas, Cloudinary, limites de revisão...
│   └── index.js             # Servidor Express
├── frontend/
│   └── src/
│       ├── actions/         # Server Actions (chamam a API)
│       ├── app/
│       │   ├── (public)/    # login e signup
│       │   └── (private)/   # dashboard, materias, kanban, revisoes, cronograma,
│       │                    # notas, flashcards, desempenho, redacao, perfil, admin
│       ├── components/      # Componentes compartilhados (+ ui/)
│       ├── hooks/           # Hooks reutilizáveis
│       ├── lib/             # Utilitários e regras do front
│       ├── services/        # Serviços de comunicação com a API
│       ├── types/           # Tipagens TypeScript
│       └── proxy.ts         # Proteção de rotas por cookie
└── README.md
```

## API

Todas as rotas ficam sob `/api` e exigem autenticação, exceto `signup` e `login`. As marcadas com **perfil** usam o perfil de estudo ativo.

| Prefixo | Recurso | Escopo |
| --- | --- | --- |
| `/auth` | cadastro, login, logout, checagem de sessão | público/usuário |
| `/users` | conta, senha, tempo de estudo, rotas de admin | usuário |
| `/profiles` | perfis de estudo | usuário |
| `/subjects`, `/topics` | matérias e assuntos | perfil |
| `/timelines` | cronograma | perfil |
| `/notes` | anotações e anexos | perfil |
| `/cycle` | ciclo de estudos e sessões | perfil |
| `/questions` | registro de questões | perfil |
| `/flashcards` | baralhos e cartões | perfil |
| `/essays` | redações | perfil |
| `/repertoires` | banco de repertório | usuário |
| `/essay-skeletons` | esqueletos de redação | usuário |
| `/search` | busca global | perfil |
| `/data` | exportar e importar dados | perfil |

## Requisitos

- Node.js 20+
- npm
- MongoDB Atlas ou outra instância MongoDB acessível
- Conta no Cloudinary (anexos das anotações)

## Configuração local

### 1. Clonar

```bash
git clone https://github.com/ItaloKaua288/organizaestudos-next.git
cd organizaestudos-next
```

### 2. Backend

```bash
cd backend
npm install
```

Crie `backend/.env`:

```env
MONGO_URL=mongodb+srv://<usuario>:<senha>@<cluster>.mongodb.net/<database>
JWT_SECRET=sua_chave_secreta
PORT=5000
CLIENT_URL=http://localhost:3000

CLOUDINARY_CLOUD_NAME=seu_cloud_name
CLOUDINARY_API_KEY=sua_api_key
CLOUDINARY_API_SECRET=sua_api_secret

# Envio de e-mails (Nodemailer)
NODEMAILER_EMAIL=seu_email
NODEMAILER_NAME=OrganizaEstudos
NODEMAILER_PASSWORD=sua_senha_de_app
```

```bash
npm run dev
```

A API sobe em `http://localhost:5000`.

### 3. Frontend

```bash
cd ../frontend
npm install
```

Crie `frontend/.env.local`:

```env
API_BASE_URL=http://localhost:5000/api
```

```bash
npm run dev
```

O app abre em `http://localhost:3000`. Crie uma conta em `/signup` para começar.

### Administrador

O painel `/admin` aparece apenas para contas com `isAdmin: true`. Esse campo é definido diretamente no banco (coleção `users`).

## Scripts

| Pasta | Comando | O que faz |
| --- | --- | --- |
| `backend` | `npm run dev` | Servidor com recarga automática |
| `backend` | `npm start` | Servidor em produção |
| `frontend` | `npm run dev` | Servidor de desenvolvimento |
| `frontend` | `npm run build` | Build de produção |
| `frontend` | `npm run start` | Serve o build |
| `frontend` | `npm run lint` | ESLint |

## Como funciona

1. O usuário cria a conta e faz login; a API gera um JWT salvo em cookie `httpOnly`.
2. O `proxy.ts` do Next.js redireciona quem não tem sessão para `/login`.
3. Páginas são renderizadas no servidor e buscam dados por Server Actions, que enviam o token à API.
4. O middleware `attachProfile` identifica o perfil de estudo ativo; os dados de estudo são filtrados por ele, enquanto repertório e esqueletos de redação pertencem à conta.
5. Revisões usam repetição espaçada; arquivos das anotações são enviados ao Cloudinary.

## Deploy

Frontend e backend são implantados na Vercel. O backend usa `backend/vercel.json`, que redireciona `/api/*` para `backend/api/index.js`. Em produção, defina as mesmas variáveis de ambiente (com `CLIENT_URL` apontando para o domínio do frontend e `API_BASE_URL` para o da API). O backend também roda em qualquer ambiente Node.js, e o frontend em qualquer provedor com suporte a Next.js.

## Licença

MIT.

## Observações

- Nunca commite arquivos `.env` com credenciais reais.
- Em desenvolvimento, o frontend depende do backend ativo em `http://localhost:5000`.
