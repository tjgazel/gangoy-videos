# Tasks

> Uma tarefa por vez, teste primeiro. Testes com banco temporário e Ollama fake; nunca o workspace real. "Modelo" é o subagente sugerido. Antes de editar, confira o final de linha (`python -c "d=open(f,'rb').read();print(d.count(b'\r\n'),d.count(b'\n'))"`) e mantenha; nunca use `sed -i`. `backend/servidor.ts`, `backend/modulos/enredo.ts`, `backend/modulos/job_enredo.ts`, `backend/modulos/manipuladores_jobs.ts`, `backend/modulos/montagem.ts` e `frontend/src/api.ts` usam CRLF.

## 1. Backend

- [x] 1.1 Migration 025
  - Modelo: haiku
  - Cobre: design D1
  - Arquivos: `banco/migrations/025_episodio_conclusao.sql` (novo), `testes/migration_025.test.ts` (novo)
  - Teste primeiro: as duas colunas nulas num episódio existente.
  - Feito quando: o teste verde

- [x] 1.2 Listagem com conclusão, memória e vídeo final
  - Modelo: sonnet
  - Cobre: episodios, Listagem de episódios ("Conclusão e vídeo final na listagem"); design D8
  - Ler antes: `listar_episodios` em `backend/rotas/episodios.ts`, `estado_final` e `arquivo_final` em `backend/modulos/montagem.ts`
  - Arquivos: `backend/rotas/episodios.ts`, `testes/rotas_episodios.test.ts`
  - Teste primeiro: o cenário novo e os `toEqual` atuais com `concluido`, `memoria` e `final`.
  - Feito quando: o teste verde

- [x] 1.3 Concluir e reabrir
  - Modelo: sonnet
  - Cobre: episodios, Conclusão do episódio (os três cenários); design D2
  - Arquivos: `backend/rotas/episodios.ts`, `testes/rotas_episodio_concluir.test.ts` (novo)
  - Teste primeiro: os cenários, o 409 com o anterior não concluído e o 404. O job de memória pode ser só enfileirado aqui (nome `memoria_episodio`), com o manipulador na 1.5.
  - Feito quando: o teste verde

- [x] 1.4 Ordem pela conclusão
  - Modelo: sonnet
  - Cobre: episodios, Gerar de novo a partir de um episódio (os três cenários automatizados); design D3
  - Arquivos: `backend/rotas/episodios.ts`, `testes/rotas_episodios.test.ts`, `testes/rotas_plano_aprovar.test.ts`
  - Teste primeiro: os cenários; ajuste os testes que geravam o episódio 2 só com cenas no 1 (marque o 1 como concluído).
  - Feito quando: os testes e a suíte de enredo verdes

- [x] 1.5 Job de memória e edição da memória
  - Modelo: sonnet
  - Cobre: episodios, Memória do episódio (os dois cenários); design D4
  - Ler antes: `backend/modulos/reescrever_cena.ts` (padrão de job Ollama com `chamar_ollama_json`), `backend/modulos/manipuladores_jobs.ts`
  - Arquivos: `backend/modulos/memoria_episodio.ts` (novo), `backend/modulos/manipuladores_jobs.ts`, `backend/rotas/episodios.ts`, `frontend/src/rotulos.ts`, `testes/memoria_episodio.test.ts` (novo)
  - Teste primeiro: os cenários, o corte das cenas em 12.000 caracteres e o rótulo do job.
  - Feito quando: o teste verde

- [x] 1.6 Memória no prompt do bloco
  - Modelo: sonnet
  - Cobre: episodios, Prompt do bloco (os dois cenários novos); design D5
  - Ler antes: `montar_prompt_bloco` e `gerar_cenas_bloco` em `backend/modulos/enredo.ts`
  - Arquivos: `backend/modulos/memoria_episodio.ts`, `backend/modulos/enredo.ts`, `testes/enredo_memoria.test.ts` (novo)
  - Teste primeiro: os dois cenários e o prompt igual ao de hoje sem nenhum episódio concluído.
  - Feito quando: o teste e os testes de enredo verdes

- [x] 1.7 Edição do plano depois da aprovação
  - Modelo: sonnet
  - Cobre: episodios, Edição do plano (os cinco cenários); design D7
  - Arquivos: `backend/rotas/episodios.ts`, `testes/rotas_plano_editar.test.ts`
  - Teste primeiro: os dois cenários novos; ajuste o teste "lista mudada depois da aprovação → 409" à regra nova.
  - Feito quando: o teste verde

- [x] 1.8 Replanejar os próximos
  - Modelo: sonnet
  - Cobre: episodios, Replanejar os próximos episódios (os três cenários); design D6
  - Ler antes: `montar_prompt_plano` e o esquema do plano em `backend/modulos/enredo.ts`, `backend/modulos/job_enredo.ts`
  - Arquivos: `backend/modulos/replanejar_plano.ts` (novo), `backend/modulos/manipuladores_jobs.ts`, `backend/rotas/episodios.ts`, `frontend/src/rotulos.ts`, `testes/replanejar_plano.test.ts` (novo)
  - Teste primeiro: os cenários, o limite de 20 episódios e a aprovação mantida.
  - Feito quando: o teste e a suíte de enredo verdes

## 2. Frontend

- [x] 2.1 API do cliente
  - Modelo: haiku
  - Arquivos: `frontend/src/api.ts`, `testes/ui/api_conclusao.test.ts` (novo)
  - Teste primeiro: `concluir_episodio`, `reabrir_episodio`, `salvar_memoria`, `replanejar_plano` e os campos novos de `EpisodioApi`.
  - Feito quando: o teste verde e o typecheck limpo

- [x] 2.2 Concluir, reabrir e ordem no Roteiro
  - Modelo: sonnet
  - Cobre: telas-projeto, Concluir o episódio no Roteiro (os dois cenários) e Aprovar e pedir ajuste no Roteiro ("Botões por episódio")
  - Arquivos: `frontend/src/telas/projeto/etapa_roteiro.vue`, `testes/ui/etapa_roteiro_episodios.test.ts`
  - Teste primeiro: os cenários, o texto do que falta com o vídeo ausente e desatualizado, e "Reabrir".
  - Feito quando: os testes de UI verdes

- [x] 2.3 Memória no card
  - Modelo: sonnet
  - Cobre: telas-projeto, Memória no card do episódio
  - Arquivos: `frontend/src/componentes/projeto/memoria_episodio.vue` (novo), `frontend/src/telas/projeto/etapa_roteiro.vue`, `testes/ui/memoria_episodio.test.ts` (novo)
  - Teste primeiro: o cenário e o "Escrevendo a memória…" com o job ativo.
  - Feito quando: o teste verde

- [x] 2.4 Replanejar e lista editável depois da aprovação
  - Modelo: sonnet
  - Cobre: telas-projeto, Replanejar no Roteiro ("Replanejar com instrução") e Revisão do plano no Roteiro ("Acrescentar depois da aprovação")
  - Arquivos: `frontend/src/telas/projeto/etapa_roteiro.vue`, `frontend/src/componentes/projeto/plano_roteiro.vue`, `testes/ui/etapa_roteiro.test.ts`, `testes/ui/plano_roteiro.test.ts`
  - Teste primeiro: os dois cenários e o diálogo só sem documento.
  - Feito quando: os testes de UI verdes

## 3. Verificação

- [x] 3.1 Suíte completa e conferência na tela
  - Modelo: sonnet
  - Cobre: os cenários de verificação na tela ("Botão no roteiro", "Novela que cresce")
  - Passos: `npx vitest run` e `npm run typecheck`; `graphify update .`; reiniciar o `npm run dev`; no Chrome, no projeto de teste com o episódio 1 exportado: concluir o episódio 1, ver a memória escrita, replanejar pedindo mais episódios, gerar o episódio 2 e conferir no prompt (log do job ou banco) que a memória entrou.
  - Feito quando: suíte e typecheck verdes e os cenários conferidos

### Ajuste da verificação na tela (3.1)

- O modelo ignorava a quantidade de episódios pedida no replanejamento (pediu 4, vieram 7): a instrução do usuário passou para o fim do prompt, com prioridade explícita sobre a faixa genérica (`backend/modulos/replanejar_plano.ts`). Conferido de novo: vieram os 4 pedidos.

## Workflow follow-up

- Arquivar a change com `/opsx:archive` depois da confirmação do usuário.
