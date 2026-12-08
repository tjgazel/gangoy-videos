# Design

## Context

Estado de partida: changes 1 e 2 aplicadas (`ErroOperacional` em `backend/modulos/erros.ts`,
contratos em `compartilhado/contratos/`, `api.ts` tipado, `stores/projeto_atual.ts`,
`componentes/dock_jobs.vue`, `telas/projeto/etapa_*.vue`, `telas/sistema.vue`, `testes/ui`).
Hoje cada `job_*.ts` repete criar → executando → concluir/falhar e é chamado de dentro do
request; `fila_jobs.ts` importa `emitir_evento` do singleton `rotas/evento.ts`; o `agendador_gpu`
só organiza promessas em memória. Decisões compartilhadas (rotas, migration 009, `referencia`,
SSE) estão no roadmap §3, §4 e §6 e não são repetidas aqui.

## Goals / Non-Goals

**Goals:** a fila persistida é a única fonte do que roda; toda execução passa por um ciclo de vida
só; o executor é testável sem tempo real nem processo externo.

**Non-Goals:** ETA, histórico de duração, reordenar a fila pela tela, mais de um job por GPU,
cancelar em lote.

## Decisions

### D-1 `DepsServidor` com adaptador posicional
`criar_servidor(deps: DepsServidor)` com `caminho_banco` obrigatório e o resto opcional
(`porta`, `fonte_recursos`, `url_ollama`, `url_comfyui`, `ffmpeg`, `deps_voz`, `probes` e
`deps_instalar` da change 1, `barramento`, `relogio`, `manipuladores`). Se o primeiro argumento
for `string`, um adaptador monta o objeto a partir dos posicionais. `InstanciaServidor` passa a
expor `barramento` e `executor`. Alternativa descartada: migrar as ~15 chamadas de teste na mesma
tarefa (mais de 5 arquivos, risco alto sem ganho).

### D-2 Barramento por instância, vinculado ao banco
`backend/modulos/barramento_eventos.ts`: `criar_barramento(): BarramentoEventos` com
`emitir(tipo, dados)` e `assinar(fn) → desinscrever`. Cada servidor cria o seu. `fila_jobs.ts`
ganha `vincular_barramento(banco, barramento)` (um `WeakMap` banco → barramento) e anuncia por ele;
sem vínculo, não emite. **Decisão local:** o `WeakMap` evita passar o barramento em toda função
da fila e em todo `job_*.ts`; é estado por instância (cada servidor tem seu banco), não singleton.
Alternativa descartada: parâmetro `barramento` em todas as funções (toca 5 jobs e ~10 testes de
uma vez). `rotas/evento.ts` só registra a rota e recebe `barramento` e `relogio`.

### D-3 Relógio injetável e heartbeat
`backend/modulos/relogio.ts`: `Relogio = { agora(), a_cada(ms, fn) → parar, esperar(ms, signal?) }`
com `relogio_real`. Testes usam `testes/apoio/relogio_falso.ts` (`avancar(ms)` dispara os
intervalos e resolve os `esperar`). O SSE escreve `: ping\n\n` a cada 15 000 ms e para no `close`.

### D-4 Migration 009 e `parametros`
`banco/migrations/009_jobs_execucao.sql`: `progresso INTEGER NOT NULL DEFAULT 0`, `etapa TEXT`,
`projeto_id TEXT`, `cancelado_em INTEGER`, `parametros TEXT` (JSON). **Decisão local:**
`parametros` não está no roadmap §3; sem ele o executor não consegue reexecutar um job retomado
depois de reiniciar o app (os closures se perdem). Fica na faixa 009, reservada a esta change.
Índice `(status, gpu, prioridade, criado_em)`.

### D-5 `executar_como_job` e o contrato dos manipuladores
`backend/modulos/ciclo_job.ts`:
- `ApoioJob = { job: Job, parametros: unknown, signal: AbortSignal, reportar(progresso, etapa?) }`.
- `ManipuladorJob = (apoio: ApoioJob) => Promise<void>`.
- `executar_como_job(ctx: { banco, relogio }, meta: { job_id, signal }, fn)`: marca `executando`
  (progresso 0), roda `fn`, termina `concluido` (100), `erro` (`ErroOperacional` → mensagem e
  sugestão; outro erro → mensagem + "Erro inesperado. Tente novamente.") ou `interrompido` quando
  `signal.aborted`. Nunca lança.
- `reportar` limita a 0–99, arredonda e só grava e emite quando o inteiro ou a etapa mudam
  (evita inundar o SSE no polling do ComfyUI).
- `backend/modulos/manipuladores_jobs.ts`: `criar_manipuladores(deps)` devolve
  `Record<NomeJob, ManipuladorJob>` (`gerar_enredo`, `render_imagem`, `render_video`,
  `sintetizar_voz`, `exportar`); cada `job_*.ts` exporta o seu manipulador recebendo `deps`.

### D-6 `ExecutorJobs`
`backend/modulos/executor_jobs.ts`, `criar_executor({ banco, relogio, manipuladores, gpus })`:
- `enfileirar({ nome, parametros, prioridade, referencia, projeto_id }) → Job`: grava `pendente`
  com `gpu = escolher_gpu(nome, gpus)` e acorda o worker do recurso.
- Um worker por chave `chave_recurso(gpu)` (`gpu ?? 'compartilhada'`), criado sob demanda. O
  worker pega `proximo_pendente(banco, chave)` (interativo antes de batch, FIFO), roda por
  `executar_como_job` com um `AbortController` guardado em `controladores[job_id]` e repete até
  não haver pendente. Fonte da verdade é o banco, não uma fila em memória.
- `cancelar(id)`: pendente → `interrompido` + `cancelado_em` (o worker não o vê mais);
  executando → `abort()` no controlador e `cancelado_em`. Outros estados → `null` (rota 409).
- `retomar(id)`: `retomar_job` + acordar o worker. `aguardar(id) → Promise<Job>` resolve quando o
  job chega a um estado final (usado pela rota de enredo e pelos testes).
- `iniciar()`: boot marca `executando` → `interrompido` (crash sem `parar`) e acorda todos os
  recursos com pendentes. `parar()`: aborta os executando, espera os workers e então
  `ao_fechar_aplicacao`.
- `agendador_gpu.ts` passa a exportar `chave_recurso`, `comparar_prioridade` e `escolher_gpu`,
  usados pelo executor e por `proximo_pendente`; `agendar` fica para os testes C-6/C-7 antigos.
Alternativa descartada: usar `agendar` direto (lote fixo em memória, sem entrada contínua, sem
cancelamento, sem retomar).

### D-7 Escolha da GPU (decisão local)
`escolher_gpu(nome, gpus)`, com GPUs identificadas pela posição `"0"`, `"1"`… do perfil:
`render_imagem`/`render_video` → `"0"` (o processo do ComfyUI usa o dispositivo CUDA padrão);
`sintetizar_voz` → a GPU de maior VRAM livre diferente de `"0"`, se houver, senão `"0"`;
`gerar_enredo` e `exportar` → `null` (Ollama gerencia a própria GPU; ffmpeg é CPU). Sem GPU,
tudo vai para `compartilhada`. Assim voz e render rodam em paralelo numa máquina com 2 GPUs.

### D-8 Rotas assíncronas e enredo
Rotas de produção saem de `servidor.ts` para `rotas/render.ts`, `rotas/voz.ts`,
`rotas/exportar.ts` e as de fila para `rotas/jobs.ts`, cada uma `registrar_rotas_x(app, ctx)`.
Validação síncrona continua (404/400/422 com `ErroOperacional`); depois enfileiram e respondem 202.
"Renderizar tudo" enfileira, por cena, `render_imagem` e `render_video` (batch); cena avulsa e voz
avulsa são `interativo`; tudo da voz e export são batch. O `render_video` falha com mensagem pt-BR
se `imagem.png` não existir (imagem falhou ou foi cancelada). **Decisão local:**
`POST /api/projetos/:id/gerar-enredo` enfileira `gerar_enredo` interativo e espera
`executor.aguardar(id)`, mantendo a resposta 200 com o enredo (o roadmap não lista essa rota como
202 e a etapa Roteiro espera o resultado). **Decisão local:** os caminhos de voz seguem os atuais
(`POST /api/voz/:id` e `/cena/:ordem`); o `POST /api/voz/:id/sintetizar` do roadmap §4 é tratado
como o nome dessa mesma ação, sem rota nova.

### D-9 Progresso real por ferramenta
- ComfyUI: **polling de `/history`** (já existe em `servico_comfyui.aguardar`), sem WebSocket.
  `aguardar` ganha `{ signal, relogio, ao_poll(decorrido_ms) }`. Progresso estimado
  `min(90, 10 + 80 × decorrido / esperado)`, com `esperado` 30 s para imagem e 90 s para vídeo
  (constantes). Etapas: "Na fila do ComfyUI" (5), "Gerando imagem" ou "Gerando vídeo",
  "Salvando arquivo" (95). Abort → `POST /interrupt` e erro de abort. WebSocket descartado: exige
  `client_id`, reconexão e um cliente WS no Node só para ganhar precisão de passo.
- Kokoro (uma cena por job): "Sintetizando fala" (10) → "Gravando áudio" (90). A ponte recebe
  `signal` e mata o processo filho no abort.
- ffmpeg export: progresso por cena, `i/(N+1)`, etapas "Cena i de N" e "Juntando clipes";
  `execFile` com `signal`. `-progress` descartado: o export roda 2N+1 comandos curtos, e por cena
  já basta.

### D-10 Frontend
- `stores/fila.ts`: única `EventSource`; `estado_conexao: 'conectando' | 'aberta' | 'caiu'`;
  `ouvir(tipo, fn)` para outros eventos (o progresso de instalação de `sistema.vue` deixa de abrir
  conexão própria); ao reabrir após queda, recarrega `GET /api/jobs`. Ações `cancelar` e
  `retomar` via `api.ts`.
- `stores/projeto_atual.ts`: getter `cenas_jobs` → por ordem `{ imagem, video, voz }` com o último
  job (por `criado_em`) cuja `referencia` casa `<tipo>:<projeto_id>:cena_<ordem>`, e
  `job_export` (`export:<id>:final`). Sai o polling de 5 s: arquivo novo é recarregado quando um
  job da referência vira `concluido`.
- `componentes/base/progresso_job.vue` (props `job`): rótulo amigável (`Imagem · cena 2`,
  `Vídeo · cena 2`, `Voz · cena 3`, `Exportação final`, `Roteiro`), `v-progress-linear` na cor
  acento `#22D3EE`, "%", etapa, botão "Cancelar" com `aria-label` quando pendente ou executando.
- `componentes/gaveta_fila.vue` (novo, `v-navigation-drawer` temporário à direita) aberta pelo
  dock. Cancelado aparece como "Cancelado" (interrompido com `cancelado_em`) no `chip_status`.

## Risks / Trade-offs

- [Corrida entre cancelar e concluir] → `executar_como_job` decide o estado final num só
  `UPDATE ... WHERE status = 'executando'`; quem chega depois não sobrescreve.
- [Dois workers pegando o mesmo job] → só o worker da chave pega jobs daquela chave e o executor
  tem um worker por chave; `proximo_pendente` + `marcar_executando` rodam sem `await` entre eles.
- [Progresso do ComfyUI é estimativa] → limitado a 90 % até o `/history` confirmar; texto da etapa
  não promete tempo.
- [Testes atuais dependiam da resposta síncrona] → helper `testes/apoio/aguardar_jobs.ts` espera os
  jobs da resposta 202 chegarem a estado final; cada tarefa de rota lista os testes que muda.
- [WeakMap banco → barramento esconde dependência] → documentado em `fila_jobs.ts`; a change 8
  (`Config` central) pode trocar por injeção explícita.
- [Wrapper temporário] → as tarefas 3.2, 3.5 e 3.7 mantêm a função antiga como wrapper até a rota
  da tarefa seguinte deixar de usá-la; a 3.9 remove todos de uma vez.

## Migration Plan

Migration 009 só adiciona colunas com default; jobs antigos ficam com `progresso` 0 e
`referencia` como estavam. No primeiro boot, jobs `executando` antigos viram `interrompido`.
Rollback: voltar o código; as colunas extras são ignoradas pelo código anterior.
