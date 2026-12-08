# Design

## Context

Pressupõe as changes 1 a 3 aplicadas (`docs/003-reanalise/roadmap.md`):
- contratos em `compartilhado/contratos/`;
- `ErroOperacional` e `tratar_erro`;
- o shell com `telas/projeto/etapa_*.vue` e `stores/projeto_atual.ts`;
- os componentes base `cabecalho_pagina`, `estado_tela`, `chip_status` e `progresso_job`;
- o executor de jobs com `referencia` e `projeto_id` (migration `009`).

A change 4 (`previa_midia`) não é dependência.

Pontos do código atual que mudam:
- o prompt pede "exatamente N cenas" (`enredo.ts:24-51`);
- o `falante` é validado contra um cast fechado (`enredo.ts:169-181`);
- o DELETE+INSERT das cenas roda sem transação (`enredo.ts:184-208`);
- `num_cenas` controla os laços de render, voz e export (`servidor.ts`, `job_exportar.ts`);
- `obter_config` está em `banco.ts:46`;
- `listar_modelos` devolve `[]` tanto com o Ollama desligado quanto sem modelos
  (`servico_ollama.ts:46`).

Esta change absorve C1 a C5 de `modelo-decide-estrutura`. Os números de migration de lá
(`008`–`011`) foram descartados em favor de `012`–`013`.

## Goals / Non-Goals

**Goals:** a estrutura (cenas, duração e cast) é decidida pelo modelo, sem quebrar as
etapas de voz, render e export, que continuam iterando por `num_cenas`.

**Non-Goals:**
- episódios (`cenas.episodio`) e o documento de história (change 10);
- streaming de tokens do Ollama;
- avatar com imagem.

## Decisions

### D-1: `num_cenas` continua como coluna, agora derivada
Ao gravar o enredo, `num_cenas` recebe o total de cenas gravadas. Assim, voz, render,
export e `estado-render` não mudam. `num_cenas` e `duracao_cena_s` continuam no contrato
do projeto, com os padrões atuais, mas saem do wizard.

| Alternativa | Descartada porque |
|---|---|
| Remover `num_cenas` e contar `cenas` em toda rota | Mexe em umas 8 rotas e no export, fora do escopo |

### D-2: Teto de segurança na tabela `config` (decisão local)
O teto vem de `obter_config(banco, 'enredo_max_cenas')`, com padrão 30, limitado a 1–120,
e entra no prompt. Uma resposta acima do teto é **rejeitada** com `ErroEnredo` citando o
teto, e as cenas antigas ficam intactas. A ordem gravada é a posição no array (1..N); o
`ordem` que o modelo devolve é ignorado na gravação.

| Alternativa | Descartada porque |
|---|---|
| Truncar no teto | Cortaria o fim da história sem avisar |
| Variável de ambiente | O app já guarda preferências em `config`; a change 8 centraliza depois |

### D-3: Enredo transacional
A gravação das cenas, do `enredo`, de `num_cenas` e do sync do cast roda dentro de
`BEGIN`/`COMMIT`, com `ROLLBACK` em erro. Toda validação (zod e teto) acontece antes do
`BEGIN`.

### D-4: Contrato do enredo
- Cada cena ganha `duracao_s` (inteiro de 3 a 6, obrigatório na resposta).
- A raiz ganha `personagens` (array opcional, padrão `[]`) de
  `{ nome, descricao_visual, genero: 'feminino' | 'masculino' | null }`, com `.strict()`.
- `ordem` continua aceito, para não rejeitar modelos que o mandam.

### D-5: Regras do cast (decisão local para "semente")
- Os nomes são comparados com `trim` e sem diferenciar maiúsculas.
- Semente é o personagem com `descricao_visual` vazia. O modelo preenche o visual e o
  gênero (se for nulo) uma única vez; daí em diante, nunca sobrescreve.
- Um `falante` que não está nem no cast nem em `personagens[]` vira personagem com
  `origem: 'modelo'`, visual vazio e gênero nulo. Isso substitui o erro "falante
  inexistente".
- `origem` é gravada na criação e nunca muda (`usuario` pela API, `modelo` pelo enredo).
- **Renomear** preserva o seed e atualiza `cenas.falante` do nome antigo para o novo, na
  mesma transação, para a resolução de voz continuar funcionando.

### D-6: Voz por gênero (`voz.ts`, função pura)
- `genero_da_voz(id)`: 2º caractere `f` → `feminino`, `m` → `masculino`, senão `null`.
- `escolher_voz(vozes, genero, vozes_em_uso)`:
  - os candidatos são as vozes do mesmo gênero; sem gênero ou sem nenhum candidato, o
    banco inteiro;
  - o índice é `k mod n`, onde `k` é quantas vozes em uso estão entre os candidatos;
  - banco vazio → `null`.
- A função não guarda estado: o rodízio sai dos personagens do projeto, então é
  determinístico e testável.
- `gerar_enredo` recebe `listar_vozes` injetável (padrão `vozes_reais`). A lista é lida
  antes do `BEGIN`.

### D-7: Enredo pelo executor (decisão local, estende §4 e §6 do roadmap)
- `POST /api/projetos/:id/gerar-enredo` → `202 { jobs: [{ id, referencia }] }`, com
  `referencia = 'enredo:<projeto_id>:final'` e `projeto_id` gravado no job. Esse é o mesmo
  formato das rotas da change 3. O tipo `enredo` entra na lista de §6.
- O executor roda `gerar_enredo` com a prioridade `interativo` existente.
- `servico_estado_projeto` marca `roteiro` como:
  - `andamento` enquanto existir job `enredo:<id>:final` pendente ou executando;
  - `erro`, com `motivo = mensagem`, quando o último desses jobs falhou e não há enredo.
- Registro da implementação (3.5a–3.5c):
  - **GPU:** o job `gerar_enredo` fica com `gpu = null` (fila compartilhada, regra D-7 de
    executor-jobs em `escolher_gpu`), prioridade `interativo`. Não entra na fila da GPU "0" do
    ComfyUI; o Ollama administra a própria VRAM. Na fila compartilhada, passa à frente dos
    `batch` (exportar, vídeo Ken Burns), mas um enredo longo os atrasa.
  - **Cancelamento:** o `signal` do job chega a `chat_ollama` (somado ao timeout de 120 s); job
    cancelado não grava nada.
  - **Pipeline:** vale o job mais recente `enredo:<id>:final`. Pendente/executando → `andamento`;
    `erro` → `erro` com `motivo = mensagem` mesmo havendo cenas antigas (a spec manda; o "e não há
    enredo" acima foi descartado). Concluído, `interrompido` (cancelado ou reinício do servidor,
    que o executor marca no boot) ou sem job → regra antiga pelas cenas. As etapas seguintes
    continuam dependendo das cenas gravadas, não do job.
  - A etapa Roteiro do frontend ainda espera o 200 antigo; a 3.7 passa a acompanhar o job.

| Alternativa | Descartada porque |
|---|---|
| Wizard chama a rota síncrona sem `await` | Mantém request longo (diagnóstico §4.2); sem estado na pipeline |

### D-8: `GET /api/ollama/modelos`
- A rota fica num módulo próprio, `backend/rotas/ollama.ts`, com a URL do Ollama
  injetada.
- Primeiro chama `obter_versao`. Se vier `null`, lança `ErroOperacional` 503 com
  "O Ollama não está respondendo." e a sugestão "Ligue o Ollama em Sistema → Ferramentas
  e tente de novo.".
- Depois chama `listar_modelos` e ordena por nome.
- A rota antiga `/api/modelos` fica como está.

### D-9: Frontend
- **Grade:** `componentes/projeto/card_projeto.vue` e `componentes/base/barra_etapas.vue`
  (6 pontos, com cor e ícone de `chip_status` e `aria-label` "Roteiro: pronta").
  `projetos.vue` carrega `/pipeline` de cada projeto com `Promise.allSettled`; uma falha
  deixa a barra neutra. A busca normaliza com
  `normalize('NFD').replace(/\p{Diacritic}/gu, '')`.
- **Wizard:** `telas/novo_projeto.vue` com `v-stepper` e os passos
  `componentes/projeto/passo_ideia.vue` e `passo_tecnica.vue`:
  - as sementes ficam num `v-combobox` `multiple chips`, sem nomes repetidos;
  - o estilo é um `v-select` de LoRAs com "Sem estilo" (`null`);
  - se as sementes ou o enfileiramento falharem depois que o projeto foi criado, o app
    navega mesmo assim para o roteiro, onde há "Gerar".
- **Cast:** `componentes/projeto/card_personagem.vue` envia só os campos alterados.
  `etapa_personagens.vue` lista os cards e tem um diálogo "Adicionar".
- **Roteiro:** `projeto_atual` ganha o getter `job_enredo`, que procura na store `fila`
  pela `referencia`. Quando esse job conclui, a store recarrega o projeto.

**D-extra (2026-11-20). Personagens em roteiro narrado.** Se o projeto não tem personagens e nenhuma
cena tem falante além do narrador, a etapa `personagens` fica `pronta` com `feitas = total = 0` e
`motivo` "Roteiro narrado, sem personagens.", para não virar destino do redirect do layout. Com algum
falante sem personagem, continua `pendente`. Teste em `testes/servico_estado_projeto.test.ts`.

## Risks / Trade-offs

- [Modelos locais pequenos ignoram `duracao_s` ou o teto] → o zod rejeita com `sugestao`
  e o usuário regera. O prompt traz um exemplo com `duracao_s` e o teto explícito.
- [Renomear para um nome que o modelo usa depois cria um duplicado lógico] → a comparação
  sem diferenciar maiúsculas reduz o risco; casos raros ficam para edição manual.
- [Change 2 também altera o requisito "Tela de lista e criação de projetos"] → arquivar a
  change 2 antes desta. O bloco MODIFIED daqui é o texto final.
- [A rota `gerar-enredo` muda para 202] → a `etapa_roteiro` da change 2 é ajustada na
  tarefa 3.7, e `api.gerar_enredo` muda de tipo junto.

## Migration Plan

As migrations `012` e `013` só adicionam colunas com `DEFAULT`:
- linhas antigas de `cenas` ficam com `duracao_s = 5`;
- linhas antigas de `personagens` ficam com `origem = 'usuario'` e `genero = NULL`.

Não há rollback de dados. Para reverter o código, basta ignorar as colunas.
