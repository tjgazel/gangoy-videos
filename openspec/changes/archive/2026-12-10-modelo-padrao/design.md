# Design: modelo-padrao

## Context

Motivo e escopo: ver `proposal.md`. Estado atual, conferido no código:

- **Por série:** `projetos.modelo` (`banco/migrations/001_esquema.sql:87`), exigido no contrato (`backend/projetos/esquema_projeto.ts:12`, `compartilhado/contratos/projeto.ts:10`) e lido como `projeto.modelo` em `backend/roteiro/enredo.ts` (10 pontos, de 583 a 1749), `memoria_episodio.ts:102`, `reescrever_cena.ts:89,165,175`, `replanejar_plano.ts:121`, `backend/documento/job_extrair_fatos.ts:119,124`, `backend/traducao/traduzir_campo.ts:80` e `traduzir_prompts.ts:45`.
- **Fora de série:** `modelo_texto_padrao` (`backend/referencias/job_estudar_video.ts:56`: config `ollama_modelo_texto`, senão o modelo do projeto mais recente) e `escolher_modelo_visao` (`backend/ollama/servico_ollama.ts:96`: config `ollama_modelo_visao`, senão o primeiro com `vision`), combinados de formas diferentes em `job_estudar_video.ts:87-88,288`, `job_resumir_canal.ts:40`, `radar/job_gerar_termos.ts:44`, `job_avaliar_nicho.ts:43` e `job_triar_canal.ts:56`.
- **Na prévia de voz:** o `modelo` vem no corpo do pedido (`backend/voz/rotas_vozes_locais.ts:162`), escolhido em `frontend/src/componentes/voz/use_modelo_traducao.ts`.
- **Camadas de baixo** já recebem `modelo: string` por parâmetro: `pedido_das_fases` (`enredo.ts:463`), `garantir_ingles` e `traduzir` (`backend/traducao/ingles.ts`), `planejar_episodios_dos_fatos` (`backend/documento/plano_fatos.ts:141`), `pedir_json` (`backend/radar/pedir_json.ts:16`), `descrever_quadros` (`backend/referencias/descrever_quadros.ts:30`).
- Nenhuma tela grava `ollama_modelo_texto` nem `ollama_modelo_visao`: hoje só mudam direto no banco.
- O erro de job guarda só `mensagem_erro` e `sugestao` (texto); não há código de erro.

## Goals / Non-Goals

**Goals:** um ponto único que diz qual é o modelo; nenhuma regra de reserva; a suíte verde ao fim de cada tarefa.

**Non-Goals:** conferir no Ollama, a cada job, se o modelo ainda está instalado; bloquear a escolha de um modelo que não cabe; medir a VRAM real que o modelo usa depois de carregado.

## Decisions

**D1. Uma chave de config e uma função.** O modelo fica na tabela `config`, chave `ollama_modelo`. Módulo novo `backend/ollama/modelo_sistema.ts` com `ler_modelo_do_sistema(banco): string | null` (para a rota), `gravar_modelo_do_sistema(banco, nome)` e `modelo_do_sistema(banco): string`, síncrona, que lança `ErroOperacional` com a mensagem e a sugestão da spec quando não há valor. Alternativa descartada: coluna ou tabela própria (a `config` já guarda `gpu_voz` e `tema` do mesmo jeito).

**D2. O modelo é resolvido na entrada do job e desce por parâmetro.** Cada manipulador chama `modelo_do_sistema(deps.banco)` uma vez, antes do primeiro pedido, e passa o nome adiante. As funções de baixo (lista no Context) continuam recebendo `modelo: string`: seguem puras e os testes delas não mudam. Alternativa descartada: ler a config dentro de `construir_pedido_chat` (esconderia o banco no serviço HTTP do Ollama e trocaria o modelo no meio de um job).

**D3. Deps de radar e referências.** `modelo_texto` e `modelo_visao` (funções assíncronas nas deps de `job_estudar_video`, `job_resumir_canal`, `job_gerar_termos`, `job_avaliar_nicho`, `job_triar_canal`) viram uma dep só, `modelo: () => string`, com padrão `() => modelo_do_sistema(o.banco)`. Saem `MSG_SEM_MODELO_VISAO`, as mensagens "Nenhum modelo de texto do Ollama foi encontrado" e `url_ollama` das deps que só o usavam para escolher modelo.

**D4. Sem checagem do Ollama por job.** Modelo gravado e depois apagado do Ollama: o job falha com o erro que o chat já dá (`enredo.ts:435`, "o modelo selecionado está instalado") e a seção em Sistema avisa por `escolhido_instalado: false`. Alternativa descartada: chamar `/api/show` antes de cada job (um pedido HTTP a mais por job para um caso raro).

**D5. A rota calcula visão, VRAM e sugestão.** `GET /api/ollama/modelos` chama `capacidades_modelo` de todos os instalados em paralelo (`Promise.all`; cada chamada já tem tempo limite de 3 s e devolve `[]` em falha) e filtra por `vision`. A VRAM vem de uma função injetada no contexto da rota (`vram_total_gb: () => number | null`), ligada no servidor à mesma fonte de `GET /api/recursos` (`backend/sistema/rotas_recursos.ts`); os testes passam um valor fixo. A conta fica numa função pura, `montar_lista_modelos(modelos, vram_total_gb, escolhido)`, em `modelo_sistema.ts`. Alternativa descartada: o frontend cruzar `/api/ollama/modelos` com `/api/recursos` (a regra ficaria na tela e sem teste de backend).

**D6. "Cabe" = tamanho do arquivo + 1,5 GB ≤ VRAM total da maior placa.** A VRAM total, não a livre: a livre muda com o ComfyUI e a voz ligados e faria o aviso piscar. Os 1,5 GB cobrem o contexto (KV cache) por cima dos pesos; é uma estimativa, por isso o resultado é só aviso e nunca bloqueia o "Salvar". Sem placa detectada ou sem `size` no `/api/tags`: `cabe_na_vram` nulo, sem aviso.

**D7. A sugestão nunca é gravada pelo app.** `sugerido` é calculado a cada `GET`; o frontend só o coloca no seletor quando `escolhido` é nulo. `PUT /api/ollama/modelo` é o único caminho que grava, e valida instalado + `vision` (422 se não).

**D8. Link para Sistema pelo texto exato da sugestão.** A mensagem e a sugestão ficam em `compartilhado/contratos/modelo_ia.ts` (`MSG_SEM_MODELO_IA`, `SUGESTAO_SEM_MODELO_IA`), usadas pelo backend para lançar o erro e pelo frontend para reconhecê-lo. Componente novo `frontend/src/componentes/comum/sugestao_erro.tsx`: mostra o texto e, quando ele é igual a `SUGESTAO_SEM_MODELO_IA`, um link "Abrir Sistema" para `/sistema`. Entra onde a sugestão de job aparece: `gaveta_fila.tsx:84`, `fila/linha_job.tsx:39`, `serie/plano/alerta_geracao.tsx:9`, `serie/lista_fatos.tsx:44`, `episodio/dialogo_pedir_ia.tsx:60`, `referencias/alerta_erro_referencia.tsx:21`, `telas/descobrir/radar.tsx:62`. Alternativa descartada: coluna `jobs.codigo_erro` (mexe no esquema, na fila e no SSE para um único caso).

**D9. Remoção do `modelo` do projeto em três passos, para a suíte não quebrar no meio.** Cerca de 76 arquivos de teste criam projeto com `modelo:` e o contrato é objeto exato. (a) Os jobs passam a usar o modelo do sistema e a coluna sai do SQL, do `INSERT`/`UPDATE` e da leitura; o contrato aceita `modelo` opcional e o ignora. (b) Os testes perdem o campo, pasta por pasta (edição mecânica de uma linha). (c) O contrato deixa de ter o campo e passa a rejeitá-lo, com o teste da spec `projetos`. Alternativa descartada: tudo numa tarefa só (76 arquivos de uma vez, sem ponto de parada verde).

**D10. Modelo nos testes.** `banco_temporario()` (`testes/apoio/auxiliar_enredo.ts:20`, usado 108 vezes) grava `ollama_modelo = 'modelo-fake'`; os testes que abrem o banco direto e rodam job de IA chamam o mesmo auxiliar novo `definir_modelo_de_teste(banco)`. Os testes do erro sem modelo apagam a chave.

**D11. Prévia de voz.** O campo `modelo` sai do corpo (`compartilhado/contratos/vozes_locais.ts:75`) e a rota usa `modelo_do_sistema`; sem modelo e com descrição em português, 422 com a mensagem de D8. Descrição em inglês continua sem precisar de modelo. `use_modelo_traducao.ts` e a prop `escolher_modelo` do `CriarVoz` saem.

**D12. Telas que perdem o modelo.** `passo_tecnica.tsx` deixa de chamar `listar_modelos_ollama` e perde o estado de erro do Ollama (o Ollama desligado aparece no job do enredo, com a sugestão dele); `card_serie.tsx:73` fica sem a linha do modelo; `avancado_configuracoes.tsx` perde o seletor. O único uso de `listar_modelos_ollama` passa a ser a seção em Sistema (`frontend/src/componentes/sistema/secao_modelo_ia.tsx`, novo, montado em `telas/sistema.tsx` antes do painel de ferramentas).

## Risks / Trade-offs

- [O tamanho do arquivo não é a VRAM usada: um modelo "que cabe" pode transbordar para a CPU com contexto grande] → é só aviso; a verificação na tela confere `ollama ps` com `100% GPU` no modelo sugerido.
- [N chamadas a `/api/show` a cada abertura da seção] → em paralelo, locais e só nessa tela; sem cache para refletir modelo recém-instalado.
- [Banco de desenvolvimento antigo tem `projetos.modelo NOT NULL` e o `INSERT` novo falha] → sem migração por decisão do projeto; recriar o banco (anotado na tarefa de verificação).
- [As changes `formatos` e `tipos-de-cena` têm deltas de `telas-projeto` ("Tela de lista e criação de projetos") e `painel-projeto` ("Aba Configurações") escritos sobre o texto antigo, com o modelo do Ollama] → anotado no `openspec/roteiro.md`; o ajuste é feito nelas, depois de esta ser arquivada.
- [Reconhecer o erro pelo texto (D8) quebra se alguém mudar a frase só de um lado] → a frase vem de uma constante única em `compartilhado/`.

## Migration Plan

**Banco (decisão do usuário: preservar os dados).** O `001_esquema.sql` não muda; a migração nova `banco/migrations/002_projetos_sem_modelo.sql` faz `ALTER TABLE projetos DROP COLUMN modelo` e apaga as chaves antigas `ollama_modelo_texto` e `ollama_modelo_visao` de `config`. Banco novo roda 001 e 002 e chega ao mesmo esquema do banco em uso, que só roda a 002 e mantém as credenciais, as referências e o resto. Editar o 001 não serviria: o banco em uso já tem o 001 registrado, não reaplicaria e ficaria com a coluna `NOT NULL`. A chave `ollama_modelo` não é migrada: na primeira abertura a tela Sistema mostra a sugestão para o usuário confirmar.

Ordem das tarefas: função e rota (aditivo) → tela Sistema → jobs trocados grupo a grupo → remoção do campo do projeto (D9) → telas → limpeza. Voltar atrás é reverter os commits.
