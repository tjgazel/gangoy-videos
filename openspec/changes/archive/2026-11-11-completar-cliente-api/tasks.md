# Tasks

Todas as tarefas rodam o teste `npx vitest run testes/cliente_api.test.ts` (ambiente node, `fetch` mockado) antes de marcar como concluída. A implementação vive em `frontend/src/api.ts` (único arquivo), o teste em `testes/cliente_api.test.ts` (2 arquivos por tarefa, dentro do limite de 5).

## 1. Base do cliente (D3 · erro vira ErroApi)

- [x] 1.1 Teste: com `fetch` mockado respondendo 400/404/422 com `{ erro, sugestao, faltantes }`, o `request<T>` lança `ErroApi` preservando `message`, `sugestao` e `faltantes`; responde 200 devolve o JSON. Cobre "Cena interrompida propaga ErroApi" e "Ação instalar em ferramenta desconhecida". Rode o teste (falha) e depois ajuste `request<T>` para mapear 4xx para `ErroApi`; confira o teste passando. (concluído: request<T> em frontend/src/api.ts:66-82 sempre lança ErroApi; testes/cliente_api.test.ts com 4 casos, suíte passa)

## 2. Tema (obter_tema / definir_tema)

- [x] 2.1 Teste: `obter_tema` chama `GET /api/tema` e devolve `{ tema }`; `definir_tema("escuro")` chama `PUT /api/tema` com `{ tema: "escuro" }` e devolve `{ tema }`. Rode (falha), adicione as duas funções ao `api.ts`, confira passando. Cobre "Ler e gravar o tema". (concluído: obter_tema/definir_tema em frontend/src/api.ts:92-103 com interface Tema; 6/6 testes passam)

## 3. Projetos (listar / criar / atualizar)

- [x] 3.1 Teste: `listar_projetos` → `GET /api/projetos` devolve `Projeto[]`; `criar_projeto(corpo)` → `POST /api/projetos` devolve o `Projeto` (com `id`); `atualizar_projeto(id, corpo)` → `PUT /api/projetos/:id` devolve o `Projeto`. Rode (falha), adicione as funções (desenvelopando `{ projeto }`), confira passando. Cobre "Criar projeto devolve o id" e "Atualizar o modo de voz". (concluído: funções em frontend/src/api.ts:106-126 com desenvelopamento de { projeto }; 9/9 testes passam)

## 4. Personagens (criar / atualizar voz) + tipo

- [x] 4.1 Teste: `criar_personagem(id, { nome, descricao_visual, voz? })` → `POST /api/projetos/:id/personagens` devolve `Personagem`; `atualizar_voz_personagem(pid, cid, voz)` → `PUT /api/projetos/:id/personagens/:cid` com `{ voz }` devolve `Personagem`. Adicione `voz?: string` ao tipo `Personagem`. Rode (falha), implemente, confira passando. Cobre "Criar personagem após o projeto" e "Trocar a voz de um personagem". (concluído: funções em frontend/src/api.ts:129-149 com desenvelopamento de { personagem }; Personagem ganhou voz?: string em api.ts:13; 11/11 testes passam)

## 5. Ferramentas (obter / ação) + StatusFerramenta

- [x] 5.1 Teste: `obter_ferramentas` → `GET /api/ferramentas` devolve `StatusFerramenta[]`; `acao_ferramenta(nome, acao)` → `POST /api/ferramentas/:nome/:acao` devolve `StatusFerramenta`; 404 desconhecido vira `ErroApi`. Adicione as funções e o tipo `StatusFerramenta`. Rode (falha), implemente, confira passando. Cobre "Painel carrega os status" e "Ação instalar em ferramenta desconhecida". (concluído: StatusFerramenta em api.ts:69-75; obter_ferramentas/acao_ferramenta em api.ts:160-173 com desenvelopamento; 14/14 testes passam)

## 6. LoRAs (listar_loras)

- [x] 6.1 Teste: `listar_loras` → `GET /api/loras` devolve `string[]` (lista vazia quando ComfyUI ausente). Rode (falha), adicione a função, confira passando. Cobre "Tela de render carrega os estilos". (concluído: listar_loras em api.ts:176-179 com desenvelopamento de { loras }; 16/16 testes passam)

## 7. Render (renderizar_tudo)

- [x] 7.1 Teste: `renderizar_tudo(id, { estilo, duracao_s })` → `POST /api/render/:id` devolve `{ ok, cenas }`; 422 com `interrompida_na_cena` vira `ErroApi`. Rode (falha), adicione a função, confira passando. Cobre "Renderizar todas as cenas" e "Cena interrompida propaga ErroApi". (concluído: renderizar_tudo em api.ts:182-194 com/sem opcoes; 19/19 testes passam)

## 8. Voz (listar / sintetizar tudo / cena) + Voz e EstadoVoz (D5)

- [x] 8.1 Teste: `listar_vozes` → `GET /api/vozes` devolve `Voz[]`; `sintetizar_vozes(id)` → `POST /api/voz/:id` devolve `{ ok, cenas }`; `sintetizar_voz_cena(id, ordem)` → `POST /api/voz/:id/cena/:ordem` devolve `{ ok, cena }`, 400/422 viram `ErroApi`. Adicione `Voz` e `EstadoVoz`, e ajuste a anotação de retorno de `obter_estado_voz` para `EstadoVoz` (sem runtime). Rode (falha), implemente, confira passando. Cobre "Tela de voz carrega as vozes" e "Sintetizar uma cena". (concluído: Voz em api.ts:90-93, EstadoVoz em :95-98; listar_vozes em :225-228, sintetizar_vozes em :230-232, sintetizar_voz_cena em :234-236; 23/23 testes passam)

## 9. Verificação final (boot + suíte + type-check)

- [x] 9.1 Rode `npm test` (suíte completa) e `npm run typecheck`; confira ambos passando sem erro de export ausente. Depois, com o servidor no ar, abra a tela inicial e as telas Render/Voz/Ferramentas e confirme que o console não mostra `does not provide an export named` e que cada tela carrega. Cobre "Boot sem export ausente", "Painel carrega os status", "Tela de render carrega os estilos" e "Tela de voz carrega as vozes". (concluído: npm test 216/216 em 35 arquivos; typecheck exit 0; boot verificado no navegador embutido — os 17 exports resolvem, sem `does not provide an export named`; Dashboard, Projetos, Pipeline e Ferramentas montam e o menu navega sem congelar. Corrigido bug da 3.1: listar_projetos/obter_projeto/listar_personagens/listar_cenas agora desenvelopam { projetos }/{ projeto }/{ personagens }/{ cenas } — o envelope cru quebrava projetos.vue:43 (charAt de undefined) e corrompia o router-view. Teste 3.1 atualizado para mockar o envelope.)

## Workflow follow-up

- Arquivar a change (`archive`) depois de revisado; o `cliente-api` vira spec principal.
- ~~Follow-up dos 8 exports pré-existentes com caminho errado~~ — **concluído**: dos 8 citados, 3 (`obter_projeto`, `listar_personagens`, `listar_cenas`) tinham caminho certo e só o envelope errado (corrigido na 3.1/9.1); os 5 com mismatch real de caminho foram corrigidos com teste: `obter_status` (`/api/status`→`/status`, Dashboard agora mostra "API conectada"), `gerar_enredo` (`/enredo`→`/gerar-enredo`), `obter_estado_render` (`/render`→`/estado-render`), `obter_estado_voz` (`/api/projetos/:id/voz/estado`→`/api/voz/:id/estado`), `exportar_mp4` (`/api/projetos/:id/exportar`→`/api/exportar/:id`). Confirmado contra o backend real via curl; suíte 220/220, typecheck exit 0.
