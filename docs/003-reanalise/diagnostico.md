# Diagnóstico geral (2026-11-20)

Reanálise do projeto desde `docs/001-fundacao` e `docs/002-historia` até as 15 changes
arquivadas e as 2 ativas. Feita só com leitura de código, suíte, typecheck e screenshots
do renderer com a API simulada.

## 1. Resumo executivo

O backend cobre quase todo o fluxo da visão original. Fila, SSE, TTS e export têm testes
com fakes, e a suíte passa (305 de 306; o teste que falha é instável). **Mesmo assim, o
produto não entrega um vídeo ponta a ponta na tela**:

- **O render real nunca funcionou.** O workflow de vídeo (`workflow_comfyui.ts:107-141`) é
  um grafo inválido: tem nó inexistente, não tem VAEDecode e usa seed fixo. Os pesos SDXL
  nunca são baixados, e a ficha visual dos personagens não chega ao prompt.
- **Não há caminho na interface para Voz, Render e Export.**
  - Nenhum link leva a `/projetos/:id/voz` ou `/render`.
  - Não existe botão "Exportar", embora `exportar()` exista (`detalhe_projeto.vue:300`).
  - A tela de detalhe trava em "Carregando…" com `TypeError` (`estado_voz.value?.every`,
    `detalhe_projeto.vue:251`).
- **O design é o Vuetify padrão, com erros.**
  - Componentes do Vuetify 2 (`v-simple-table`) e atributos que vazam como texto na tela
    (`render_projeto.vue:83,123,141`).
  - Console de debug sempre visível e barra global `position: fixed` por cima do layout.
  - Nenhuma prévia de mídia: o usuário gera vídeo e não vê nem ouve nada.

## 2. Onde o desenvolvimento se perdeu

1. **F1 a F4 foram "concluídas" com fakes em 4 dias** (03 a 10/11). Tarefas de verificação
   na tela foram marcadas `[x]` sem evidência (F2 5.2, F4 3.1, redesign 3.1 e 3.2), e o
   app nem fazia boot até a change `completar-cliente-api`.
2. **Quando a execução real começou, o foco virou infraestrutura.** Das 10 changes de
   10 e 11/11, 9 tratam de instalar ferramentas, CUDA, `_pth`, porta e progresso de
   download. Nenhuma tocou o que faltava para o usuário ver um vídeo.
3. **O fatiamento foi horizontal.** Cada fase entregou backend com teste de fake e deixou a
   tela como último item, mal verificado. Nenhuma change tinha como critério de aceite
   "o usuário vê o resultado real".

## 3. Cobertura real por etapa

| Etapa | Estado | Evidência |
|---|---|---|
| Projeto (CRUD) | Na tela, com falhas | O modelo Ollama é texto livre e, depois de criar, a tela volta para a lista (`novo_projeto.vue:213`). |
| Personagens | Parcial | Sem edição. O seed nunca chega ao render (`servidor.ts:425-449`). |
| Enredo e cenas | Na tela | O detalhe trava pelo bug de `estado_voz`. |
| Imagem por cena | Só backend; o real não funciona | Checkpoint fixo, sem download de pesos e sem prévia. |
| Vídeo por cena | Stub inválido | O grafo do ComfyUI não executa. O Ken Burns da visão original não existe. |
| Voz | Backend real; tela sem acesso | Nenhum link leva até ela. |
| Montagem e export | Só backend | Não há botão nem player. |
| Pipeline e checklist | Só visual | Não bloqueia etapas. `pipeline.vue` é um placeholder. |
| Ferramentas e GPU | Pronto | `ferramentas.vue`, `perfil_recursos.ts`. |

## 4. Backend: problemas por severidade

1. **[Crítico] A fila não governa a execução.** `agendar` (`agendador_gpu.ts:31`) e
   `prontos_para_agendar` (`fila_jobs.ts:125`) só aparecem nos testes. Os jobs rodam dentro
   do request (`servidor.ts:500, 603`): dois cliques disputam a GPU e o `retomar` gera job
   zumbi. As rotas `jobs/:id/iniciar|concluir` deixam o cliente forjar estado.
2. **[Crítico] Requests HTTP longos.** "Renderizar tudo" segura a conexão por todas as cenas,
   sem cancelamento.
3. **[Alto] Contratos front e back divergentes**, porque os tipos são escritos à mão em
   `api.ts`:
   - `EstadoRender`;
   - `faltantes` vem como `number[]` do backend e é tratado como `string[]`;
   - `interrompida_na_cena` nunca é repassado;
   - `Projeto.alias` está ausente.
4. **[Alto] `servidor.ts` com 845 linhas faz tudo:** composição, cerca de 30 rotas, domínio
   e processo do ComfyUI. Tem 7 parâmetros posicionais, dependências reais fixas
   (`probes_reais()`, causa do teste instável) e o 404 de projeto repetido umas 12 vezes.
5. **[Alto] Segurança local.** O CORS usa `*`, então qualquer site aberto no navegador pode
   instalar ferramentas, apagar projetos ou trocar o workspace.
6. **[Médio-alto] Sem middleware de erro.** Uma exceção vira HTML 500. As classes de erro
   (`ErroRender` ×2, `ErroExport`, `ErroEnredo`) e o ciclo de job estão duplicados em
   5 arquivos.
7. **[Médio] Caminhos espalhados.** `python.exe` aparece em 4 lugares e
   `projetos/<alias>/cena_N` em 6. Portas e URLs estão hardcoded.
8. **[Médio] O Electron não sobe a API.** O app empacotado fica sem backend.
9. **[Médio] Migrations sem transação** e `PRAGMA foreign_keys` desligado, o que deixa o
   cascade inerte.
10. **[Médio] SSE como singleton de módulo.** O domínio importa de `rotas/`, e não há
    heartbeat.

O que preservar:
- injeção por funções e fakes HTTP reais;
- erros com `mensagem` e `sugestao`;
- `validar.ts` com zod `.strict()`;
- migrations versionadas;
- `execFile` sem shell;
- bind em `127.0.0.1`;
- suíte rápida (cerca de 7 s).

## 5. Frontend: problemas

- **Telas monolíticas:** voz tem 479 linhas, render 345, detalhe 335. Os blocos de "voltar",
  "carregando" e "erro" estão copiados entre elas.
- **`API_BASE` repetida** em 4 lugares, com `fetch` cru fora do `api.ts` (inclusive um com
  o typo `127.0.1`).
- **Stores sem uso:** `useProjetosStore` não é usado em lugar nenhum e não existe store de
  projeto atual.
- **Estado por cena errado na Render:** ela conta jobs globais em vez de correlacionar por
  `referencia`, e recarregar a página zera tudo.
- **Polling a cada 5 s em paralelo ao SSE.** Não há porcentagem, etapa nem ETA.
- **Nenhum teste de componente.** Por isso os bugs visíveis passaram sem ser notados.
- **Acessibilidade:** botões só com ícone não têm `aria-label`, o status depende só da cor
  e o cinza tem contraste baixo.

## 6. Processo OpenSpec

- **Specs que se contradizem:**
  - `render-comfyui` diz que o app não instala o ComfyUI, e `ferramentas-ollama` diz que
    instala.
  - `export-video` cita o Python embutido, mas o código usa `execFile` do Node.
- **Specs que o código não cumpre:** `telas-projeto` exige botões Voz e Exportar e
  `pipeline-producao` exige bloqueio por etapa, e nada disso existe.
- **Spec com nome errado:** `ferramentas-ollama` virou o depósito de toda a instalação.
- **Specs fora do padrão:** `dashboard-controle` e `pipeline-producao` não marcam
  "teste ou tela" nos cenários.
- **Changes ativas:**
  - `modelo-decide-estrutura` está grande demais, mistura 4 features e reserva migrations
    `008` a `011`, que colidem com a `008_job_referencia.sql` existente.
  - `migrar-workspace` está correta, mas não tem valor antes de existir um vídeo.

## 7. Regras de processo adotadas a partir daqui

1. **Fatia vertical:** cada change entrega backend e frontend juntos e termina com algo
   visível na tela.
2. **`[x]` exige evidência.** Tarefa com "verificação na tela" só é marcada com print salvo
   em `openspec/changes/<nome>/evidencias/` ou com um passo reproduzível contra as
   ferramentas reais. Fake não prova produto.
3. **Tarefa pequena:** no máximo 5 arquivos, lista explícita de arquivos para ler (cabendo
   em 96k de contexto), teste primeiro e a indicação de modelo sugerido (`haiku`, `sonnet`
   ou `opus`).
4. **Teste de componente no frontend** (Vitest + `@vue/test-utils` + `happy-dom`) para
   toda tela nova ou alterada.
