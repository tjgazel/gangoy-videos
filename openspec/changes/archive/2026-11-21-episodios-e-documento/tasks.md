# Tasks

> Uma tarefa por vez, teste primeiro. Testes nunca chamam o Ollama real, o ComfyUI real nem o
> workspace real. "Modelo" é o subagente sugerido. A tarefa **[MANUAL]** é verificação no app
> rodando.

## 1. Banco

- [x] 1.1 Migration com a marca `-- gangoy:sem-fk`
  - Modelo: sonnet
  - Cobre: banco-migracoes, Migration que recria tabela (Violação desfaz a migration)
  - Ler antes: `backend/banco.ts:34-64`, `testes/banco_migracoes.test.ts`, `testes/banco_fk.test.ts`
  - Arquivos: `backend/banco.ts`, `testes/banco_migracao_sem_fk.test.ts` (novo)
  - Contexto: com a marca na 1ª linha, rodar `PRAGMA foreign_keys=OFF` antes do `BEGIN` e `PRAGMA foreign_key_check` antes do `COMMIT`; uma linha devolvida lança e faz `ROLLBACK`. Num `finally`, rodar `PRAGMA foreign_keys=ON`. Arquivo sem a marca segue igual.
  - Teste primeiro: em diretório temporário, uma migration marcada que recria uma tabela-pai preserva os filhos; outra que deixa um filho órfão dá erro citando o arquivo; nos dois casos `PRAGMA foreign_keys` volta a 1.
  - Feito quando: o teste novo e os de banco verdes

- [x] 1.2 Migration 015: recriar `projetos`
  - Modelo: sonnet
  - Cobre: banco-migracoes, Recriar projetos sem perder filhos; projetos, Máximo de minutos por episódio (coluna)
  - Ler antes: `banco/migrations/003_projetos.sql`, `grep -h "ALTER TABLE projetos" banco/migrations/*.sql`, `testes/migration_012_013.test.ts`
  - Arquivos: `banco/migrations/015_projetos_episodio.sql` (novo), `testes/migration_015.test.ts` (novo), `docs/003-reanalise/roadmap.md`
  - Contexto: marca `-- gangoy:sem-fk`. Criar `projetos_novo` com todas as colunas atuais (as de 003 e as acrescentadas de 006 a 014, com os mesmos defaults e checks), exceto o check de `num_cenas`, que passa a ser `>= 0`. Acrescentar `max_min_episodio INTEGER NOT NULL DEFAULT 3 CHECK (max_min_episodio BETWEEN 1 AND 30)`, `documento_historia TEXT` e `documento_nome TEXT`. Em seguida: `INSERT ... SELECT`, `DROP` e `RENAME`. No roadmap §3, registrar "`015`–`016` change 10".
  - Teste primeiro: banco com 2 projetos, cenas e personagens, depois aplica a 015. Nada some, o `UPDATE num_cenas = 60` passa, `max_min_episodio` vale 3 e `foreign_key_check` vem vazio.
  - Feito quando: o teste novo e os `migration_*.test.ts` verdes

- [x] 1.3 Migration 016: `episodios` e `cenas.episodio`
  - Modelo: haiku
  - Cobre: episodios, Plano de episódios (tabela)
  - Ler antes: `banco/migrations/005_cenas.sql`, `testes/migration_011.test.ts`
  - Arquivos: `banco/migrations/016_episodios.sql` (novo), `testes/migration_016.test.ts` (novo)
  - Contexto: `CREATE TABLE episodios (projeto_id TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE, numero INTEGER NOT NULL CHECK (numero >= 1), titulo TEXT NOT NULL DEFAULT '', resumo TEXT NOT NULL DEFAULT '', texto_fonte TEXT, PRIMARY KEY (projeto_id, numero))` e `ALTER TABLE cenas ADD COLUMN episodio INTEGER NOT NULL DEFAULT 1 CHECK (episodio >= 1)`.
  - Teste primeiro: cenas antigas ficam com `episodio` 1; apagar o projeto apaga os episódios.
  - Feito quando: o teste novo verde

## 2. Projeto

- [x] 2.1 `max_min_episodio` no projeto; o PUT preserva o documento
  - Modelo: sonnet
  - Cobre: projetos, Máximo de minutos por episódio (todos os cenários)
  - Ler antes: `backend/contratos/esquema_projeto.ts`, `backend/modulos/projetos.ts:100-160`, `compartilhado/contratos/projeto.ts`
  - Arquivos: `backend/contratos/esquema_projeto.ts`, `backend/modulos/projetos.ts`, `compartilhado/contratos/projeto.ts`, `testes/projetos_episodio.test.ts` (novo)
  - Contexto: na criação, `max_min_episodio` é inteiro de 1 a 30 com default 3. No PUT o campo é opcional, e ausente mantém o valor atual (como o checkpoint). O UPDATE nunca toca `documento_*`. A leitura do projeto traz `documento_nome` e `documento_caracteres` (`length(documento_historia)`), nunca o texto.
  - Teste primeiro: os três cenários da spec, via rotas HTTP com banco temporário.
  - Feito quando: o teste novo e `testes/projetos*.test.ts` verdes

## 3. Documento

- [x] 3.1 Extração e divisão do texto (`unpdf`)
  - Modelo: sonnet
  - Cobre: documento-historia, Upload do documento (PDF com texto); Documento recusado; Divisão do documento em episódios
  - Ler antes: `npx context7` ou README do `unpdf` (`extractText`, `getDocumentProxy`), design D5 e D6
  - Arquivos: `package.json` (`npm i unpdf`), `backend/modulos/documento.ts` (novo), `testes/documento.test.ts` (novo), `testes/apoio/historia.pdf` (novo, PDF mínimo com texto, gerado à mão)
  - Contexto: `extrair_texto(nome, bytes): Promise<string>` aceita `.txt`, `.md` e `.pdf`; outra extensão, PDF sem texto ou mais de 60.000 caracteres lançam `ErroOperacional` 422 com sugestão. `normalizar` troca CRLF por LF, junta espaços e reduz 3 ou mais quebras para 2. `dividir_em_partes(texto, max_min)` corta entre parágrafos (`\n\n`), com limite `max_min × 60 × 10`.
  - Teste primeiro: `.md` → texto normalizado; `historia.pdf` → contém a frase; `.docx`, texto de 60.001 caracteres e PDF sem texto → 422; o cenário "Divisão determinística".
  - Feito quando: o teste novo verde e `npm run typecheck` limpo

- [x] 3.2 Rota do documento
  - Modelo: sonnet
  - Cobre: documento-historia, Upload do documento (Texto e Markdown); Documento recusado (Arquivo recusado)
  - Ler antes: `grep -n "express.json\|app.use(" backend/servidor.ts`, `backend/rotas/exportar.ts` (padrão de rota), `testes/rotas_exportar.test.ts`
  - Arquivos: `backend/rotas/documento.ts` (novo), `backend/servidor.ts`, `testes/rotas_documento.test.ts` (novo)
  - Contexto: `POST /api/projetos/:id/documento?nome=` com `express.raw({ type: () => true, limit: '20mb' })` só nessa rota, mais `DELETE`. Projeto inexistente → 404. A rota passa pelo token de sessão como as demais.
  - Teste primeiro: os cenários da spec via HTTP; em falha, o documento anterior continua gravado.
  - Feito quando: o teste novo e `testes/seguranca*.test.ts` verdes

## 4. Enredo em duas fases

- [x] 4.1 Contratos da fase 1 e da fase 2, e `num_ctx`
  - Modelo: haiku
  - Cobre: enredo-cenas, Geração de enredo via Ollama (contratos); documento-historia, Prompts fiéis ao documento (`num_ctx`)
  - Ler antes: `backend/contratos/esquema_enredo.ts`, `backend/modulos/servico_ollama.ts:20-90`
  - Arquivos: `backend/contratos/esquema_enredo.ts`, `backend/modulos/servico_ollama.ts`, `testes/contratos_enredo_fases.test.ts` (novo)
  - Contexto: `esquema_plano` = `{ ok, enredo, personagens[], episodios[1..20]{titulo, resumo} }`; `esquema_episodio` = `{ ok, cenas[] }` (a cena de hoje); os dois `.strict()`. `construir_pedido_chat` aceita `num_ctx?` e, quando vem, manda `options.num_ctx`. Exportar `calcular_num_ctx(caracteres)` (D7).
  - Teste primeiro: plano com 0 ou 21 episódios é inválido; o pedido sem `num_ctx` não tem `options`; `calcular_num_ctx(60000)` vale 24576.
  - Feito quando: o teste novo e `testes/contratos_enredo*.test.ts` verdes

- [x] 4.2 Fase 1: plano de episódios
  - Modelo: sonnet
  - Cobre: episodios, Plano de episódios; enredo-cenas, Geração de enredo via Ollama (fase 1, Regeneração)
  - Ler antes: `backend/modulos/enredo.ts:29-120` e `:240-386`, `testes/auxiliar_enredo.ts`, `testes/enredo.test.ts`
  - Arquivos: `backend/modulos/enredo.ts`, `testes/auxiliar_enredo.ts`, `testes/enredo_plano.test.ts` (novo)
  - Contexto: `gerar_plano(banco, projeto_id, deps)` monta o prompt da fase 1 (episódios de até `max_min_episodio` min), valida com `esquema_plano` e, numa transação, grava o enredo, substitui `episodios`, apaga as cenas, zera `num_cenas` e sincroniza o cast como hoje. O `auxiliar_enredo.ts` ganha o fake de duas fases: a 1ª chamada devolve o plano e as seguintes as cenas por episódio.
  - Teste primeiro: os cenários de "Plano de episódios".
  - Feito quando: o teste novo verde

- [x] 4.3 Fase 2: cenas do episódio e limite de duração
  - Modelo: sonnet
  - Cobre: episodios, Cenas geradas por episódio em cadeia (gravação); Limite de duração do episódio; enredo-cenas, Número de cenas decidido pelo modelo
  - Ler antes: o que a 4.2 deixou em `enredo.ts`, `testes/enredo_estrutura.test.ts`
  - Arquivos: `backend/modulos/enredo.ts`, `testes/enredo_episodio.test.ts` (novo)
  - Contexto: `gerar_cenas_episodio(banco, projeto_id, n, deps)`. O prompt leva o enredo, o resumo de n e de n−1, o cast e o limite de min. A resposta passa por `esquema_episodio`, pelo teto `enredo_max_cenas` e pela soma das `duracao_s` contra `max_min × 60`. Numa transação: `DELETE` das cenas do episódio n, `INSERT` com `ordem` a partir de `max(ordem) + 1`, `num_cenas = COUNT(*)` e criação dos falantes novos (como hoje). Devolve se existe o episódio n+1.
  - Teste primeiro: "Episódio longo demais", "Teto de segurança", "Número de cenas variável" e "Mais de 30 cenas no projeto".
  - Feito quando: o teste novo verde

- [x] 4.4 Jobs em cadeia
  - Modelo: sonnet
  - Cobre: episodios, Cenas geradas por episódio em cadeia (Cadeia completa); enredo-cenas, Geração do enredo enfileirada
  - Ler antes: `backend/modulos/job_enredo.ts`, `backend/modulos/manipuladores_jobs.ts:1-80`, `testes/job_enredo.test.ts`, `testes/apoio/aguardar_jobs.ts`
  - Arquivos: `backend/modulos/job_enredo.ts`, `backend/modulos/manipuladores_jobs.ts`, `testes/job_enredo.test.ts`, `testes/enredo_cadeia.test.ts` (novo)
  - Contexto: `gerar_enredo` chama `gerar_plano` e, no sucesso, enfileira `gerar_cenas_episodio` com `{ projeto_id, episodio: 1 }`, referência `enredo:<id>:ep_1`. O job de episódio, ao concluir, enfileira o próximo. Com o fake de duas fases, os testes antigos de `job_enredo` e `rotas_enredo_job` continuam verdes.
  - Teste primeiro: "Cadeia completa" e "Enfileirar o enredo", via executor real e Ollama fake.
  - Feito quando: os testes novos e todos os `testes/*enredo*.test.ts` verdes

- [x] 4.5 Rotas de episódios e pipeline do roteiro
  - Modelo: sonnet
  - Cobre: episodios, Listagem de episódios; Gerar de novo a partir de um episódio; enredo-cenas, Pipeline acompanha o enredo
  - Ler antes: `backend/rotas/exportar.ts` (padrão), `backend/modulos/servico_estado_projeto.ts` (grep `roteiro`), `testes/rotas_enredo_job.test.ts`
  - Arquivos: `backend/rotas/episodios.ts` (novo), `backend/servidor.ts`, `backend/modulos/servico_estado_projeto.ts`, `testes/rotas_episodios.test.ts` (novo)
  - Contexto: `GET /api/projetos/:id/episodios` e `POST /api/projetos/:id/gerar-enredo/episodio/:n` (apaga as cenas com `episodio >= n` e enfileira n). A etapa `roteiro` passa a considerar qualquer job com `enredo:<id>:*`, e o `motivo` do erro cita "episódio N".
  - Teste primeiro: "Estado por episódio" e "Recomeçar do episódio 2" (404 e 422 inclusos).
  - Feito quando: o teste novo e `testes/servico_estado_projeto.test.ts` verdes

- [x] 4.6 Documento nas duas fases
  - Modelo: sonnet
  - Cobre: documento-historia, Prompts fiéis ao documento (Prompt fiel ao documento)
  - Ler antes: `backend/modulos/documento.ts` (3.1), as funções de fase em `enredo.ts`
  - Arquivos: `backend/modulos/enredo.ts`, `testes/enredo_documento.test.ts` (novo)
  - Contexto: com `documento_historia`, a fase 1 recebe as partes já divididas (`dividir_em_partes`), pede um título por parte e grava `texto_fonte`; um plano com número de episódios diferente do número de partes é inválido. A fase 2 usa o `texto_fonte` e a instrução de não inventar. Em ambas, `num_ctx = calcular_num_ctx(prompt.length)` quando o prompt passa de 12.000 caracteres.
  - Teste primeiro: o cenário "Prompt fiel ao documento", com o pedido capturado pelo fake.
  - Feito quando: o teste novo verde

- [x] 4.7 Normalização e nova tentativa na fase 2 (achado da 7.2)
  - Modelo: sonnet
  - Cobre: episodios, Normalização e nova tentativa na fase 2; enredo-cenas, Resposta inválida
  - Ler antes: `gerar_cenas_episodio` e `montar_prompt_episodio` em `backend/modulos/enredo.ts`, design D3
  - Arquivos: `backend/modulos/enredo.ts`, `testes/enredo_normalizacao.test.ts` (novo), `testes/enredo_episodio.test.ts`
  - Contexto: `normalizar_resposta_episodio(bruto)` roda antes do zod e de uma checagem extra (fala com mais de 90 caracteres). Na falha, uma 2ª chamada leva os erros no prompt. O prompt pede falas de até 85 caracteres.
  - Teste primeiro: os dois cenários da spec, mais "Resposta inválida" com duas respostas ruins.
  - Feito quando: os testes novos e `testes/enredo*.test.ts` verdes

- [x] 4.8 Minutos por episódio: alvo de 3 a 10, padrão 5 (D9)
  - Modelo: sonnet
  - Cobre: projetos, Máximo de minutos por episódio; telas-projeto, Episódio e documento no wizard
  - Arquivos: `banco/migrations/017_episodio_blocos.sql` (novo; `episodios.blocos TEXT` e o UPDATE da faixa), `backend/contratos/esquema_projeto.ts`, `backend/modulos/projetos.ts` (padrão 5), `frontend/src/componentes/projeto/passo_tecnica.vue`, `frontend/src/telas/novo_projeto.vue`, mais os testes `testes/projetos_episodio.test.ts`, `testes/migration_017.test.ts` (novo) e `testes/ui/novo_projeto.test.ts`
  - Teste primeiro: os cenários de projetos e do wizard, com os números novos.

- [x] 4.9 Momentos no plano e blocos do documento (D9)
  - Modelo: opus
  - Cobre: episodios, Plano de episódios; documento-historia, Divisão do documento em episódios
  - Arquivos: `backend/contratos/esquema_enredo.ts`, `backend/modulos/documento.ts`, `backend/modulos/enredo.ts` (fase 1), `testes/enredo_plano.test.ts`, `testes/documento.test.ts`
  - Teste primeiro: "Plano gravado" com momentos, "Última parte curta juntada" e os blocos do documento.

- [x] 4.10 Um job por bloco e duração com tolerância (D9)
  - Modelo: opus
  - Cobre: episodios, Cenas geradas por bloco em cadeia; Duração do episódio com tolerância; Episódio curto alongado; Listagem de episódios; Gerar de novo a partir de um episódio
  - Arquivos: `backend/modulos/enredo.ts` (fase 2), `backend/modulos/job_enredo.ts`, `backend/rotas/episodios.ts`, `backend/modulos/servico_estado_projeto.ts`, `frontend/src/stores/projeto_atual.ts`, mais os testes de cadeia, episódio e rotas
  - Teste primeiro: "Cadeia completa", "Bloco longo demais", "Bloco encaixado", "Episódio curto" e a listagem com `ep_<n>_b<k>`.

## 5. Exportação e montagem

- [x] 5.1 Job `exportar` por episódio
  - Modelo: sonnet
  - Cobre: export-video, Exportação por episódio
  - Ler antes: `backend/modulos/job_exportar.ts:20-174`, `testes/job_exportar.test.ts`
  - Arquivos: `backend/modulos/job_exportar.ts`, `testes/job_exportar_episodio.test.ts` (novo)
  - Contexto: o payload ganha `episodio?` e `cenas` passa a listar as ordens do episódio. O nome de saída é `video_final_ep<n>` quando `episodio` vem preenchido e o projeto tem mais de um episódio; senão, `video_final`. A lista do concat fica separada por episódio (`lista_clipes_ep<n>.txt`).
  - Teste primeiro: os cenários "Dois episódios, dois arquivos" e "Um episódio só", com o ffmpeg fake.
  - Feito quando: o teste novo e `testes/job_exportar.test.ts` verdes

- [x] 5.2 Rota de exportar e estado da montagem por episódio
  - Modelo: sonnet
  - Cobre: export-video, Pedido e estado da exportação por episódio
  - Ler antes: `backend/rotas/exportar.ts`, `compartilhado/contratos/montagem.ts`, `backend/modulos/montagem.ts`
  - Arquivos: `backend/rotas/exportar.ts`, `compartilhado/contratos/montagem.ts`, `backend/modulos/montagem.ts`, `testes/rotas_exportar_episodio.test.ts` (novo)
  - Contexto: `POST /api/exportar/:id { episodio? }` valida só as cenas do episódio. Sem o campo e com vários episódios → 422. `GET /api/projetos/:id/montagem` mantém `final` (do episódio 1, para compatibilidade) e acrescenta `episodios[]`. `estado_final` recebe o arquivo e as ordens.
  - Teste primeiro: "Episódio incompleto" e a montagem com 2 episódios.
  - Feito quando: o teste novo, `testes/rotas_exportar.test.ts` e `testes/rotas_montagem.test.ts` verdes

- [x] 5.3 Pipeline da montagem por episódio
  - Modelo: haiku
  - Cobre: pipeline-producao, Prontidão da etapa montagem
  - Ler antes: `backend/modulos/servico_estado_projeto.ts:130-250`
  - Arquivos: `backend/modulos/servico_estado_projeto.ts`, `testes/servico_estado_projeto.test.ts`
  - Contexto: `total` igual ao número de episódios e `feitas` igual aos finais atualizados, reusando o `estado_final` da 5.2.
  - Teste primeiro: "Contagem por episódio"; os cenários antigos continuam verdes.
  - Feito quando: o teste e `testes/rotas_projetos_pipeline.test.ts` verdes

## 6. Telas

- [x] 6.1 Cliente da API
  - Modelo: haiku
  - Cobre: cliente-api, Funções de documento e episódio no cliente
  - Ler antes: `grep -n "export async function exportar_mp4\|function requisitar\|X-Gangoy-Token" frontend/src/api.ts`
  - Arquivos: `frontend/src/api.ts`, `testes/ui/api_episodios.test.ts` (novo)
  - Contexto: `enviar_documento` usa `fetch` com `body: arquivo` e `Content-Type: application/octet-stream`, pela mesma função interna das demais (token e base). `exportar_mp4(id, episodio?)` manda `{ episodio }` só quando definido.
  - Teste primeiro: o cenário "Upload pelo cliente", com `fetch` espionado.
  - Feito quando: o teste novo e `testes/ui/*api*.test.ts` verdes

- [x] 6.2 Wizard: minutos por episódio e documento
  - Modelo: sonnet
  - Cobre: telas-projeto, Episódio e documento no wizard; Criação com documento
  - Ler antes: `frontend/src/telas/novo_projeto.vue:80-140`, `frontend/src/componentes/projeto/passo_ideia.vue`, `passo_tecnica.vue:110-160`, `testes/ui/novo_projeto.test.ts`
  - Arquivos: `frontend/src/telas/novo_projeto.vue`, `frontend/src/componentes/projeto/passo_ideia.vue`, `frontend/src/componentes/projeto/passo_tecnica.vue`, `testes/ui/novo_projeto.test.ts`
  - Contexto: `v-file-input` com `accept=".txt,.md,.pdf"` no passo Ideia; `v-text-field type=number` de 1 a 30 no passo Técnica. O `submeter` segue a ordem da spec e, se o documento falhar, para com o erro (`EstadoTela` ou alerta) e não chama `gerar_enredo`.
  - Teste primeiro: os três cenários do wizard.
  - Feito quando: o teste e `testes/ui/novo_projeto*.test.ts` verdes

- [x] 6.3 Agrupamento por episódio nas etapas Cenas, Render e Voz
  - Modelo: sonnet
  - Cobre: telas-projeto, Cenas agrupadas por episódio (Agrupamento)
  - Ler antes: `frontend/src/telas/projeto/etapa_cenas.vue:15-40`, `etapa_render.vue:330-360`, `etapa_voz.vue:290-310`, `frontend/src/stores/projeto_atual.ts`
  - Arquivos: `frontend/src/componentes/projeto/grupo_episodio.vue` (novo), `frontend/src/telas/projeto/etapa_cenas.vue`, `frontend/src/telas/projeto/etapa_render.vue`, `frontend/src/telas/projeto/etapa_voz.vue`, `testes/ui/grupo_episodio.test.ts` (novo)
  - Contexto: `grupo_episodio.vue` recebe `cenas` e `episodios` e, pelo slot com a cena, renderiza um cabeçalho por episódio quando há mais de um. Os dois PUTs (Render e Voz) mandam `max_min_episodio` junto.
  - Teste primeiro: o cenário "Agrupamento"; `etapa_render*.test.ts` e `etapa_voz.test.ts` continuam verdes.
  - Feito quando: os testes verdes

- [x] 6.4 Roteiro com a lista de episódios
  - Modelo: sonnet
  - Cobre: episodios, Gerar de novo a partir de um episódio (Botão no roteiro); telas-projeto, Cenas agrupadas por episódio (Roteiro)
  - Ler antes: `frontend/src/telas/projeto/etapa_roteiro.vue`, `testes/ui/etapa_roteiro.test.ts`
  - Arquivos: `frontend/src/telas/projeto/etapa_roteiro.vue`, `testes/ui/etapa_roteiro_episodios.test.ts` (novo)
  - Contexto: lista vinda de `listar_episodios`, com chip de estado, resumo, cenas e duração. O botão "Gerar de novo a partir deste episódio" chama `regerar_a_partir_do_episodio`. A lista recarrega no evento `job_atualizado` com referência `enredo:<id>:*`.
  - Teste primeiro: episódio em erro mostra o motivo e o botão; o clique chama a API com o número.
  - Feito quando: o teste novo e `etapa_roteiro.test.ts` verdes

- [x] 6.5 Montagem por episódio
  - Modelo: sonnet
  - Cobre: telas-projeto, Montagem por episódio (Exportar um episódio)
  - Ler antes: `frontend/src/telas/projeto/etapa_montagem.vue`, `frontend/src/componentes/montagem/montagem_final.vue`, `testes/ui/etapa_montagem.test.ts`
  - Arquivos: `frontend/src/telas/projeto/etapa_montagem.vue`, `frontend/src/componentes/montagem/montagem_final.vue`, `testes/ui/etapa_montagem_episodios.test.ts` (novo), `testes/ui/montagem_final.test.ts`
  - Contexto: `montagem_final.vue` recebe a `url` por prop em vez do nome fixo. Com mais de um episódio, um bloco por item de `episodios[]`. Com um só, a tela fica como hoje.
  - Teste primeiro: "Exportar um episódio".
  - Feito quando: o teste novo e `testes/ui/*montagem*.test.ts` verdes

## 7. Verificação

- [x] 7.1 Suíte, typecheck e specs
  - Modelo: haiku
  - Cobre: todos os cenários marcados como teste automatizado
  - Feito quando: `npm test` e `npm run typecheck` verdes e `openspec validate episodios-e-documento --strict` válido

- [x] 7.2 [MANUAL] Verificação na tela com o Ollama real
  - Cobre: os cenários de verificação na tela (Documento vira vídeo, Botão no roteiro, Projeto em episódios na tela, Dois vídeos na tela)
  - Roteiro:
    1. `npm run dev`;
    2. criar no wizard um projeto com um `.md` de cerca de 6.000 caracteres e 3 min por episódio: a etapa Roteiro lista os episódios, e o dock mostra um job por bloco;
    3. Cenas, Render e Voz agrupam por episódio; as falas seguem o texto;
    4. forçar o erro de um episódio (por exemplo, `max_min_episodio` 1 com um trecho longo) e usar "Gerar de novo a partir deste episódio";
    5. renderizar dois episódios em Ken Burns e exportar os dois na Montagem: dois players, e a etapa fica pronta só depois do segundo;
    6. repetir o passo 2 com um PDF;
    7. anotar aqui o tempo por episódio e o `num_ctx` usado.
  - Resultado (2026-11-20/21, gemma4:26b-a4b-it-qat, banco real com as migrations 015–017 aplicadas sem perda; backup em `GangoyVideosWorkspace/backups/gangoy-antes-015.sqlite`):
    - **1ª rodada (alvo 1 min):** a fase 1 dividiu o `.md` (2.497 caracteres) em 4 episódios, mas a fase 2 falhou várias vezes. O modelo devolveu `duracao_s` 7 e 8, falas de até 127 caracteres (o Kokoro fala ~15 car/s, medido no "O farol da Lia") e omitiu `texto_fala`, e um episódio passou do limite por causa das cenas visuais. Correções: 4.7 (normalização, divisão de falas longas no servidor, nova tentativa e encaixe das durações) e a divisão do documento a 10 car/s. O usuário definiu o alvo de 3 a 10 min (padrão 5, ±1), e daí vieram a D9 e as tarefas 4.8 a 4.10, com um job por bloco.
    - **2ª rodada (alvo 3 min, projeto novo pelo wizard):** 2 episódios.
      - Episódio 1: 3 blocos, 27 cenas, 2:26.
      - Episódio 2: o trecho final curto, 1 bloco, 15 cenas, 1:30. É o máximo possível com 15 cenas de 6 s, então foi aceito abaixo do mínimo, como a spec prevê.
      - Os jobs `ep_1_b1` a `ep_1_b3` e `ep_2_b1` concluíram. A ordem ficou contínua de 1 a 42, e a fala mais longa tem 82 caracteres.
      - As falas seguem o texto: o narrador fica com a narração, e Bia e Lurdes com os diálogos. Os diálogos mantêm o travessão e a atribuição ("disse ela").
    - **Telas:** o Roteiro lista os episódios com estado e o botão; a regeração a partir de um episódio funcionou. Cenas, Render e Voz agrupam por episódio, com título e duração. O stepper se atualiza sozinho, depois de uma correção na store `projeto_atual`.
    - **Render e voz:** 42 imagens, 42 vídeos Ken Burns e 31 vozes.
    - **Montagem:** dois blocos com "Exportar episódio N". O `video_final_ep1.mp4` tem 146 s e o `video_final_ep2.mp4` 90 s, com um player cada, e a etapa ficou "Pronta 2/2".
    - **`num_ctx`:** com documento curto, o prompt não passa de 12.000 caracteres e o pedido segue sem `options`.
    - **Não feito na tela:** o passo 6 (PDF). A extração do PDF real pelo `unpdf` está coberta por `testes/rotas_documento.test.ts`.
    - **Evidências:** `evidencias/7.2-*.jpg`.
