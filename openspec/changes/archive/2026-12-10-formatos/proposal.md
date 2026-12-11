# Proposal: formatos

## Why
Hoje a série nasce só de título, ideia e visual: o roteiro sai sempre no mesmo molde, com ritmo fixo, sempre em português, e os canais estudados na Biblioteca (Descobrir → Biblioteca), à mão ou pelo Radar, não influenciam nada. O app idealizado produz séries com um formato definido (como abre, ritmo, estrutura, estilo de cena e clima da música), aprendido de canais de referência ou escolhido entre modelos prontos. As próximas changes (referencias-visuais e tipos-de-cena) dependem desse formato. É o item 6 de `openspec/roteiro.md`, depois de descobrir-canais e modelo-padrao.

## What Changes
- **Biblioteca global de formatos** (tela Formatos no menu lateral), com três origens: **modelo pronto** (Ficção com personagens, Documental narrado, Lista/Top N; só leitura, podem ser duplicados), **a partir de 1 a 3 referências estudadas** (a IA local, com o modelo de IA do sistema, preenche tudo a partir das fichas; as medidas, como palavras por minuto e duração, vêm direto das fichas) ou **do zero**. Cada campo mostra a origem (pronto, medido, IA, você).
- **Conteúdo do formato:** molde do roteiro em duas camadas (*forma*: gancho, tempo da promessa, fechamento, ritmo em palavras por minuto, duração do episódio; *corpo*: livre, lista, cronologia ou mistério), tipo de fala (diálogo com personagens ou só narrador), tom e lições; e o **estilo de cena** (proporção de gráficos e de vídeo IA, gráficos usados, clima da música, frequência de efeitos), guardado já agora e marcado "usado a partir da tipos-de-cena".
- **A série copia o formato** ao ser criada (passo novo "Formato" no assistente) e guarda só a origem como referência; a aba Configurações edita a cópia ou recarrega de um formato da biblioteca. Mudar o formato da biblioteca não altera séries existentes.
- **O roteiro segue o formato:** plano e cenas recebem o molde, o tipo de fala, o tom e o ritmo (palavras por fala calculadas pelo ppm, no lugar dos 15 caracteres/s fixos). Com documento integral ou resumo, vale só a forma; o corpo segue o documento.
- **O roteiro segue o canal:** falas e descrições no idioma do canal; o público e o "feito para crianças" entram nas regras do prompt.
- **BREAKING:** `projetos.max_min_episodio` sai do contrato e do banco; a duração passa a ser `formato.dados.forma.duracao_min` da cópia na série. O banco em uso é preservado: a migração nova `003_formatos.sql` dá a cada série existente a cópia do pronto Ficção com a duração que ela já tinha.

Fora do escopo: uso do estilo de cena na geração (tipos-de-cena), referências visuais de personagem e cenário (referencias-visuais), pacote de publicação, análise de música das referências por áudio (o clima da música é inferido pela IA a partir das fichas), formatos verticais e shorts.

## Capabilities

### New Capabilities
- `formatos-serie`: biblioteca de formatos, modelos prontos, geração a partir de referências, edição com origem por campo e cópia na série.

### Modified Capabilities
- `projetos`: série com cópia do formato e origem; sai `max_min_episodio`.
- `enredo-cenas`: plano e cenas seguem o formato, o ritmo em ppm, o idioma e o público do canal.
- `telas-projeto`: passo "Formato" no assistente de nova série.
- `painel-projeto`: seção Formato na aba Configurações.
- `painel-projeto` e `telas-projeto` continuam sem modelo do Ollama (modelo-padrao).
- `shell-workspace`: item Formatos no menu lateral, depois de Descobrir.
- `esquema-banco`: tabela `formatos` (21 tabelas) e colunas novas em `projetos`, pela migração `003_formatos.sql`.
- `ferramentas-ollama`: a geração de formato entra na lista de jobs que usam o modelo de IA do sistema.
- `episodios`, `documento-historia`, `resumo-fiel-documento`: a duração vem do formato da série.

## Impact
- Banco: migração nova `banco/migrations/003_formatos.sql` (tabela `formatos`, `projetos.formato`, `projetos.formato_origem_id`; sai `max_min_episodio`), preservando os dados; a `001_esquema.sql` e a `002_projetos_sem_modelo.sql` não são editadas.
- Backend: `backend/formatos/` (novo: CRUD, prontos, job `gerar_formato` com `modelo_do_sistema` de `backend/ollama/modelo_sistema.ts`), `backend/projetos`, `backend/roteiro/enredo.ts`, `backend/roteiro/replanejar_plano.ts`, `backend/documento/fatos_documento.ts`, `backend/fila/manipuladores_jobs.ts`.
- Contratos: `compartilhado/contratos/formato.ts` (novo), `projeto.ts`.
- Frontend: tela Formatos, rail (`barra_lateral.tsx`, `router.tsx`), assistente de nova série, aba Configurações, `corpo_projeto.ts`, `layout_projeto.tsx`.
- A change `tipos-de-cena` (planejada) será ajustada depois para ler o estilo de cena do formato.
