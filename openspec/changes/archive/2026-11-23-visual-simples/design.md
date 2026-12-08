# Design

## Context

- **Aparência e movimento:** dependem de quatro campos do projeto (`checkpoint`, `estilo`, `modo_video`, `modelo_movimento`), editados um a um na aba Configurações.
- **Card de cena:** tem `midia_cena.vue` (vídeo, áudio e selos separados), os campos e cinco botões. O vídeo e o áudio tocam em players separados, e a legenda não aparece.
- **Duração presa em 3 a 6 s em vários pontos:**
  - zod em `esquema_enredo.ts` e `esquema_cena_edicao.ts`;
  - o prompt do bloco;
  - `encaixar_duracoes`/`duracao_para_fala` em `enredo.ts` (`Math.min(6, …)`);
  - `duracao_clipe.ts`, que limita o clipe;
  - as opções do card (`[3, 4, 5, 6]`).
- **Legendas:** `legenda.ts` monta as legendas da exportação (`montar_legendas`) a partir das cenas, das falas e da duração do áudio.
- **Mídia por episódio:** existe a rota com `tipos`; não há uma rota que gere uma cena só, na ordem certa.

## Decisions

**D1 · Visuais como constantes no backend.** `backend/modulos/visuais.ts` define os quatro visuais com `id`, `nome`, `descricao`, `checkpoint` (id do catálogo), `lora` (id do catálogo ou nulo), `modo_video` e `modelo_movimento`:

| id | checkpoint | LoRA | movimento |
|---|---|---|---|
| `desenho_2d` | `sdxl_base_1_0` | `lora_cute_cartoon` | `ken_burns` |
| `animacao_3d` | `sdxl_base_1_0` | `lora_render_3d` | `movimento` / `ltx` |
| `realista` | `realvisxl_v5` | — | `movimento` / `ltx` |
| `livro_ilustrado` | `sdxl_base_1_0` | `lora_aquarela` | `ken_burns` |

- `GET /api/visuais` cruza esses dados com o estado do catálogo e dos pacotes de movimento (o LTX entra como pacote).
- **Descartado:** guardar os visuais no banco, porque o usuário não cria visuais novos.

**D2 · Campo `visual` no projeto.**
- A migration 027 cria `projetos.visual TEXT`, nulo. Nulo é tratado como `personalizado`, e os projetos atuais ficam assim, sem mudar o que geram.
- No POST e no PUT, um `visual` diferente de `personalizado` sobrescreve os quatro campos técnicos. Se o PUT vier com campos técnicos diferentes do visual gravado, o `visual` vira `personalizado`.
- **Descartado:** perguntar o visual dos projetos antigos na hora da migração.

**D3 · Cute Cartoon no catálogo.**

| arquivo | repositório | bytes | sha256 | licença | gatilho |
|---|---|---|---|---|---|
| `CuteCartoonRedmond-CuteCartoon-CuteCartoonAF.safetensors` | `artificialguybr/CuteCartoonRedmond-V2` | 170540036 | `a0d1360609bfc7bdb19e1180fd36f762d9e8765bf7accabff36f627c5414d7b9` | creativeml-openrail-m | `CuteCartoonAF, Cute Cartoon` |

**D4 · Faixa de duração pelo modo de vídeo.**
- Uma função `faixa_duracao(modo_video)` devolve `{ min, max, pedir_min }`: `ken_burns` → `{3, 12, 4}`; `movimento` → `{3, 6, 3}`.
- O zod do enredo passa a aceitar de 3 a 12. A validação do bloco recusa fora da faixa do projeto, com a nova tentativa que já existe.
- O prompt do bloco usa a faixa. `encaixar_duracoes`, `duracao_para_fala` e `duracao_clipe` recebem o máximo.
- O PATCH da cena valida pela faixa, e o card oferece as opções da faixa.
- O teto de cenas por bloco já acompanha a duração (`teto_do_bloco`); com cenas maiores, o modelo pede menos cenas.

**D5 · Gerar a cena.**
- `POST /cenas/:ordem/midia` reaproveita o plano por cena da rota do episódio (voz, imagem e vídeo, com o mesmo encadeamento e as mesmas recusas). `refazer: true` liga os três.
- **Descartado:** chamar a rota do episódio filtrada por cena, porque a assinatura da rota e o teste ficariam confusos.

**D6 · Prévia com a mesma regra da exportação.**
- `GET /episodios/:n/previa` usa `montar_legendas` por cena (tempos relativos ao início da cena), mais as URLs de `url_midia` e a duração do clipe.
- O player do card e o do episódio usam o `timeupdate` do áudio (ou do vídeo, sem áudio) para trocar a legenda.
- O vídeo e o áudio tocam juntos: o play do card dá play nos dois e sincroniza o `currentTime` no início.
- **Descartado:** gerar um MP4 de prévia por cena, porque é lento e ocupa disco.

**D7 · Card e cabeçalho.**
- `card_cena_edicao.vue` reorganiza o que já tem: o "Avançado" é um `v-expansion-panel` recolhido.
- O selo único vem de `estado_da_cena`, com a prioridade erro > gerando > desatualizada > falta > pronta.
- `midia_cena.vue` vira o player combinado.
- `cabecalho_episodio.vue` ganha "Assistir episódio" e "Gerar episódio inteiro", e os botões por tipo vão para um "Avançado".
- O player do episódio é um componente novo, `player_episodio.vue`, num diálogo em tela cheia.

**D8 · Cards de visual.** O componente `cards_visual.vue` é usado no wizard (passo Técnica) e na aba Configurações. "Baixar agora" chama a instalação do catálogo (`instalar_modelo`) e, para o LTX, a do pacote, com o progresso que já existe.

## Risks / Trade-offs

- **Cenas de 12 s com Ken Burns:** com zoom máximo de 15%, o movimento fica lento. É a intenção (menos cortes), mas pode parecer parado; a verificação na tela confere.
- **Projetos antigos:** ficam como `personalizado`, e o usuário precisa escolher um visual para ter a experiência nova.
- **Legenda da prévia:** depende da duração do áudio; sem áudio, mostra a fala inteira.
- **LTX em Animação 3D e Realista:** o movimento por IA pode deformar o traço; o fallback para Ken Burns sem VRAM continua.
