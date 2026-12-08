# Design

## Context

`frontend/src/api.ts` já tem o helper `request<T>` (fetch para `http://127.0.0.1:8787`, lança `ErroApi` quando há `faltantes`) e 8 funções. As telas, stores e o router importam 17 nomes que não existem. Motivação e escopo: ver proposal.md. O backend já implementa todos os endpoints; aqui só se materializa o cliente.

## Goals / Non-Goals

**Goals:**
- Adicionar as 14 funções e os 3 tipos ao mesmo `api.ts`, reaproveitando `request<T>`.
- Tipar as respostas para casar com o consumo real das telas.

**Non-Goals:**
- Nenhuma rota no `backend/servidor.ts`.
- Não corrigir os 8 exports já existentes (ver Riscos).

## Decisions

**D1 · Um único arquivo (`api.ts`), reutilizando `request<T>`.** Alternativa: módulos novos por domínio — descartada: as telas já importam de `../api`, e criar módulos só aumentaria imports sem ganho.

**D2 · O cliente "desenvelopa" a resposta.** O backend envolve (`{ projeto }`, `{ personagem }`, `{ ferramenta }`), mas as telas consomem o objeto direto (`novo_projeto.vue` usa `projeto.id`). Decisão: as funções retornam o conteúdo já extraído (ex. `criar_projeto` devolve `Projeto`, não `{ projeto }`), alinhado ao consumo.

**D3 · Erros 4xx viram `ErroApi`.** As telas fazem `catch (e) { if (e instanceof ErroApi) ... }` e leem `e.sugestao`/`e.faltantes`. Decisão: o `request<T>` passa a mapear `erro`/`sugestao`/`faltantes` para `ErroApi` nos 400/404/422. Alternativa: telas lerem o fetch cru — descartada (quebra o contrato já usado).

**D4 · Contratos endpoint ↔ função ↔ formato (fonte: `backend/servidor.ts`).**

| Função | Método + caminho | Corpo | Devolve |
|---|---|---|---|
| `obter_tema` | GET `/api/tema` | — | `{ tema }` |
| `definir_tema` | PUT `/api/tema` | `{ tema }` | `{ tema }` |
| `listar_projetos` | GET `/api/projetos` | — | `Projeto[]` |
| `criar_projeto` | POST `/api/projetos` | corpo do projeto | `Projeto` |
| `atualizar_projeto(id, corpo)` | PUT `/api/projetos/:id` | corpo completo | `Projeto` |
| `criar_personagem(id, p)` | POST `/api/projetos/:id/personagens` | `{ nome, descricao_visual, voz? }` | `Personagem` |
| `atualizar_voz_personagem(pid, cid, voz)` | PUT `/api/projetos/:id/personagens/:cid` | `{ voz }` | `Personagem` |
| `obter_ferramentas` | GET `/api/ferramentas` | — | `StatusFerramenta[]` |
| `acao_ferramenta(nome, acao)` | POST `/api/ferramentas/:nome/:acao` | — (`acao`: `verificar`/`instalar`) | `StatusFerramenta` |
| `listar_loras` | GET `/api/loras` | — | `string[]` |
| `renderizar_tudo(id, opcoes?)` | POST `/api/render/:id` | `{ estilo?, duracao_s? }` | `{ ok, cenas }` / `ErroApi` 422 |
| `listar_vozes` | GET `/api/vozes` | — | `Voz[]` |
| `sintetizar_vozes(id)` | POST `/api/voz/:id` | — | `{ ok, cenas }` / `ErroApi` 422 |
| `sintetizar_voz_cena(id, ordem)` | POST `/api/voz/:id/cena/:ordem` | — | `{ ok, cena }` / `ErroApi` 400/422 |

Tipos novos: `StatusFerramenta { nome, rotulo, estado: "ok"|"ausente"|"falha", mensagem, versao: string|null }` (espelha `backend/modulos/ferramentas.ts`); `Voz { id, nome }`; `EstadoVoz { alias, cenas: { ordem, status: string|null, audio: boolean }[] }` (espelha `GET /api/voz/:id/estado`). Extensão mínima em tipo existente: `Personagem` ganha `voz?: string` (o backend cria/retorna `voz` opcional e `voz_projeto.vue` já lê `personagem.voz`).

**D5 · `obter_estado_voz` passa a declarar `EstadoVoz`.** Hoje declara `EstadoCenaVoz[]`, mas seu único consumidor (`voz_projeto.vue`) o atribui a `ref<EstadoVoz|null>` e lê `.cenas`. Decisão: ajustar apenas a anotação de retorno para `EstadoVoz` (sem mudança de runtime), mantendo o cliente consistente e o type-check limpo. É a única alteração em export já existente.

## Risks / Trade-offs

- **Inconsistências pré-existentes nos 8 exports atuais** (`obter_status` usa `/api/status` e o backend tem `/status`; `obter_estado_voz` aponta `/api/projetos/:id/voz/estado` quando o backend tem `/api/voz/:id/estado`; `obter_estado_render` usa `.../render` vs `.../estado-render`; `exportar_mp4` usa `/api/projetos/:id/exportar` vs `/api/exportar/:id`; `gerar_enredo` usa `.../enredo` vs `.../gerar-enredo`). Os nomes existem, então o boot já funciona; os caminhos errados só falham em runtime. → Mitigação: fora de escopo desta change; registrar follow-up.
- **`EstadoVoz` × anotação antiga** — mitigado por D5 (troca de anotação sem runtime).
- **`listar_loras` devolve `string[]`** mas a tela de render lê `item.descricao`; com strings, `.descricao` é `undefined`. → Comportamento de UI pré-existente; o cliente só entrega o array de nomes, conforme o backend.
