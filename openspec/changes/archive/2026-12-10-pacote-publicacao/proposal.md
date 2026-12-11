# Proposal: pacote-publicacao

## Why
Hoje o episódio só tem o título provisório do plano e o roteiro é escrito sem saber qual é a promessa do vídeo; capa, descrição e tags não existem no app. No YouTube, título, capa e promessa decidem o clique e os primeiros segundos, e por isso vêm antes do roteiro: o gancho do formato precisa cumprir o que o título e a capa prometem. É o item 7 de `openspec/roteiro.md`, depois de formatos (o formato já guarda o gancho e o tempo da promessa) e antes de referencias-visuais.

## What Changes
- **Pacote do episódio**, definido depois do plano aprovado e antes das cenas: 5 variações de título para escolher (ou escrever o seu), a promessa do vídeo em uma frase e a capa (conceito, texto curto e prompt da imagem). O job `gerar_pacote` usa o modelo de IA do sistema, o resumo e os momentos do episódio, o formato da série, o canal (idioma, público) e, como exemplos de estilo, os títulos e ganchos das referências estudadas ligadas ao canal ou ao formato de origem.
- **Aprovação do pacote:** o usuário escolhe o título, ajusta a promessa e a capa e aprova. O título aprovado passa a ser o título do episódio. **BREAKING:** escrever as cenas de um episódio exige pacote aprovado; aprovar o plano enfileira o pacote do episódio 1 (não mais as cenas), e aprovar o pacote enfileira o bloco 1 do episódio quando ele pode ser gerado.
- **O roteiro recebe o pacote:** todo bloco do episódio recebe o título e a promessa aprovados; o primeiro apresenta a promessa dentro do tempo do formato, os do meio não se desviam dela e o último a entrega. Se o título ou a promessa mudar depois de as cenas escritas, a tela avisa que o roteiro está desatualizado.
- **Capa gerada localmente:** imagem de fundo no ComfyUI (Z-Image Turbo, 1280×720, sem texto) e o texto curto composto por cima com a marca do canal (cores, fonte dos títulos e logo), num arquivo `capa.jpg`. Trocar só o texto ou a marca recompõe sem gerar a imagem de novo; "Outra versão" muda a semente.
- **Descrição e tags**, depois das cenas escritas: o job `gerar_descricao` escreve a descrição e as tags a partir do título, da promessa e das falas; o usuário edita e copia (a publicação pelo app vem na esteira-e-publicacao).
- **Seção Pacote na tela do episódio**, acima das cenas, com os títulos, a promessa, a capa, os títulos das referências para inspiração e, com cenas, a descrição e as tags.

Fora do escopo: publicar no YouTube, agendar e enviar a capa pela API (esteira-e-publicacao); teste A/B de título ou capa; capítulos com tempo na descrição; shorts e capa vertical; personagem ou cenário de referência na imagem da capa (referencias-visuais); checagem automática de que o roteiro cumpre a promessa (checagens-e-revisao); pacote no kanban e na listagem de episódios; pacote da série (playlist).

## Capabilities

### New Capabilities
- `pacote-episodio`: pacote do episódio (títulos, promessa, capa, descrição e tags), geração pela IA local, aprovação, capa composta com a marca do canal e a relação com o título do episódio.

### Modified Capabilities
- `episodios`: aprovar o plano enfileira o pacote do episódio 1; gerar as cenas de um episódio exige pacote aprovado.
- `enredo-cenas`: os prompts dos blocos recebem o título e a promessa aprovados.
- `tela-episodio`: seção Pacote; "Gerar este episódio" só com pacote aprovado.
- `esquema-banco`: tabela `pacotes` (22 tabelas), pela migração `004_pacotes.sql`.
- `ferramentas-ollama`: `gerar_pacote` e `gerar_descricao` entram na lista de jobs que usam o modelo de IA do sistema.
- `estrutura-codigo`: pasta `backend/pacote/`.

## Impact
- Banco: migração nova `banco/migrations/004_pacotes.sql` (só cria a tabela `pacotes`; nenhuma tabela existente muda e os dados em uso ficam como estão).
- Backend: `backend/pacote/` (novo: repositório, rotas, jobs `gerar_pacote`, `gerar_descricao`, `render_capa` e `compor_capa`), `backend/roteiro/enredo.ts` (`montar_prompt_bloco`, `gerar_cenas_bloco`), `backend/roteiro/rotas_episodios.ts`, `backend/montagem/` (render de imagem parada no Remotion), `backend/fila/manipuladores_jobs.ts`, `backend/nucleo/` (caminho da capa e registro das rotas).
- Contratos e composição: `compartilhado/contratos/pacote.ts` (novo) e `compartilhado/video/capa.tsx` (novo, composição da capa).
- Frontend: `frontend/src/api_pacote.ts` (novo), `frontend/src/componentes/episodio/pacote/` (novo) e a tela do episódio.
- Testes: `testes/backend/pacote/` (novo) e o ajuste de `testes/estrutura/estrutura_codigo.test.ts`.
- A change `tipos-de-cena` (planejada) não é tocada: os requisitos alterados aqui não são os mesmos dos deltas dela.

## Perguntas em aberto
1. O plano da série continua vindo antes do pacote (o pacote nasce do resumo e dos momentos do episódio, e só os blocos de cenas recebem o título e a promessa). Se o desejado for o pacote mudar também os momentos do episódio, entra um passo "ajustar os momentos ao pacote" (design D1).
2. A imagem da capa não é exigida para aprovar o pacote (só o conceito e o texto), para o roteiro não esperar a troca do Ollama pelo ComfyUI na GPU. Deve ser obrigatória? (design D4)
3. Pacotes dos episódios seguintes são gerados um a um, pela tela do episódio. Gerar o de todos os episódios de uma vez fica para a esteira-e-publicacao? (design D3)
