# Design

## Context

Conferido no código:
- `escolher_voz` (`backend/voz/voz.ts`) devolve a livre ou a menos usada; quem atribui é `gravar_cast` (`backend/roteiro/enredo.ts`, 4 pontos de chamada, dentro de transação) e `preencher_vozes_faltantes` (inicialização, `servidor.ts` ~296, antes de o executor existir).
- O motor (`motor_voxcpm.ts`) já enfileira as sínteses, uma por vez; a prévia (`rotas_vozes_locais.ts`) o chama direto com `{ texto, descricao, semente, saida }` e normaliza com `args_normalizar_voxcpm`.
- `transcritor.ts` já passa `PYTHONIOENCODING=utf-8`, `PYTHONUTF8=1` e `CUDA_VISIBLE_DEVICES=''`; `transcrever_segmentos` devolve `{ texto, idioma, segmentos }` e nunca lança.
- `escolher_gpu` (`agendador_gpu.ts`) só manda `sintetizar_voz` para a placa da voz. `PedidoJob` tem `referencia` e `projeto_id`.
- `librosa==0.11.0` está em `ferramentas/tts/voz_local_requisitos.txt` e em `ferramentas/voz_local/site`.
- A ficha do personagem só tem `nome`, `genero`, `faixa_etaria`, `descricao_visual` e `descricao_visual_en` (não há campo de personalidade).
- `GET /api/vozes` e `/api/vozes-locais` são globais; o corte por idioma é feito no front (`frontend/src/componentes/voz/seletor_voz.tsx`, `ordem_vozes.ts`). `express.json()` está no limite padrão (100 kB).
- Série = linha de `projetos`. Voz desenhada não tem arquivo em disco.

## Goals / Non-Goals

**Goals:** lógica de decisão (limites, estado, busca, troca) em TypeScript puro e testável com medidas falsas; Python só mede; nenhuma pasta nova (sem delta de `estrutura-codigo`); nenhum download.

**Non-Goals:** escolher a melhor entre as aprovadas (fica a primeira); medir sotaque; regerar áudio de cena.

## Decisions

**D1. Python só mede; a decisão fica em TypeScript.** Script novo `ferramentas/tts/medir_voz.py <wav>`: `librosa.load(sr=16000)`, `effects.trim(top_db=30)`, `pyin(fmin=60, fmax=600)` e MFCC (`n_mfcc=20`, sem o coeficiente 0, média e desvio = 38 números). Devolve na stdout `{ "f0_mediana_hz": number|null, "mfcc": number[38], "duracao_s": number }`. `backend/voz/medidor_voz.ts` o chama como o transcritor (mesmo Python, mesmo env, `spawn` injetável, nunca lança: `ok` | `ausente` | `erro`). Transcrição e medição rodam em paralelo (as duas na CPU).
- Descartado: um script único que transcreve e mede (duplicaria o carregamento do whisper de `transcrever.py`); portar pyin/MFCC para TypeScript (sem biblioteca, resultado diferente do validado); flag nova em `transcrever.py` (mistura responsabilidades).

**D2. Contrato e limites em `compartilhado/contratos/checagem_voz.ts`.** Constante única `LIMITES_CHECAGEM_VOZ` (`clareza_min: 0.90`, `semelhanca_max: 0.70`, `tentativas: 8`, `ajuste_apos: 4`, faixas de F0 por gênero e faixa) e os tipos:
```ts
type EstadoItem = 'ok' | 'alerta' | 'nao_verificada'
interface ItemChecagem { estado: EstadoItem; valor: number | string | null; motivo: string | null }
interface ChecagemVoz { estado: 'aprovada' | 'alerta' | 'nao_verificada'
  itens: { idioma: ItemChecagem; clareza: ItemChecagem; altura: ItemChecagem; semelhanca: ItemChecagem & { parecida_com: string | null } } }
```
`backend/voz/checagem_voz.ts` tem as funções puras (`avaliar_altura`, `avaliar_transcricao`, `semelhanca_timbre`, `avaliar_semelhanca`, `montar_checagem`) e `checar_audio(deps, pedido)`, que junta transcritor e medidor.
- Clareza reaproveita `comparar_pronuncia` (já normaliza acento, pontuação e números), com o limite próprio de 0,90. Descartado: portar o `difflib` do script da curadoria (segunda medida de texto no app). O limite é reconferido na tarefa 2.5.

**D3. Semelhança com referência fixa.** O cosseno é calculado depois de padronizar cada dimensão (z-score) pela média e pelo desvio das **vozes padrão do mesmo idioma e gênero**, lidas de `banco/vozes_padrao/medidas.json` (`{ versao, vozes: { "<id>": { f0_mediana_hz, mfcc } } }`, gerado na tarefa 2.5 com o motor real e entregue no pacote). Medidas de cada voz, por ordem: coluna `vozes_locais.medidas` → arquivo do pacote → medir agora (sintetiza a frase neutra com a voz, mede e grava na coluna). Sem o arquivo, o item fica `nao_verificada`.
- Descartado: z-score pelo conjunto comparado (com duas vozes o cosseno dá sempre −1); medir as 52 padrão na máquina do usuário (≈10 min de GPU); modelo de speaker embedding (download novo; fica registrado como evolução).

**D4. Job `criar_voz_personagem`, na placa da voz.** `escolher_gpu` passa a tratar um conjunto `NOMES_VOZ` (`sintetizar_voz`, `criar_voz_personagem`). Parâmetros: `{ projeto_id, personagem_id, voz_anterior, origem: 'automatico' | 'usuario', workspace }`; `referencia: 'voz_auto:<personagem_id>'` (idempotência: não enfileira com job `pendente` ou `executando` dessa referência). Prioridade `batch` no disparo automático e `interativo` no botão. O manipulador (`backend/voz/job_criar_voz_personagem.ts`) recebe `motor`, `ffmpeg`, `checar_audio`, `chat` e `modelo` por dependência e repassa o `signal` a todos; áudios em `.tmp/vozes_auto`, apagados no `finally`.
- Descartado: dois jobs (descrição na `compartilhada`, síntese na placa): a prévia já chama Ollama e motor na mesma requisição, e o ganho não paga o encadeamento. Grupo novo de GPU: a regra de `sintetizar_voz` já serve.

**D5. Disparo derivado do banco, uma tentativa por personagem.** `enfileirar_vozes_automaticas(banco, executor, projeto_id, workspace, pronto)` (`backend/voz/disparo_voz_automatica.ts`) escolhe os personagens pelas regras da spec e é chamado (a) ao fim dos manipuladores do enredo em `job_enredo.ts` (que já têm `obter_executor`) e (b) na inicialização, depois de criar o executor, para cada projeto. A coluna `personagens.voz_tentada_em` é gravada quando o job termina (com ou sem voz), nunca no cancelamento.
- Descartado: `gravar_cast` devolver quem ficou repetido (encanamento por 4 pontos de um arquivo de 1.900 linhas, e não cobre a inicialização); idempotência pelo histórico de jobs (é limpo por idade).
- Consequência assumida: na primeira inicialização, séries antigas com voz repetida e sem áudio ganham um job cada (batch, cancelável, uma vez só). O preenchimento da inicialização (`voz-tts`) não muda: quem troca a voz é o job.

**D6. Troca só sem áudio; pedido do usuário troca sempre.** No job automático a voz nova só vai ao personagem se ele ainda tem `voz_anterior` e nenhuma cena com `falante` = nome dele tem `voz_audio`. Motivo: trocar sozinho deixaria desatualizadas falas que o usuário já ouviu. A voz fica salva na série e pode ser escolhida no seletor. No botão "Gerar voz" o usuário pediu a troca, então ela acontece (as cenas ficam desatualizadas, como em qualquer troca manual).
- Descartado: trocar sempre (surpreende quem já gerou áudio); descartar a voz aprovada quando não troca (joga fora até 4 min de GPU).

**D7. Descrição: moldura fixa no código, traços pelo modelo.** `backend/voz/descrever_voz.ts`: `moldura(genero, faixa, idioma)` devolve a parte fixa (ex.: "A Brazilian boy around nine years old, child male voice"; "An elderly American lady in her seventies, female voice") no estilo de `VOZES_PADRAO`; o Ollama (`modelo_do_sistema`) recebe nome, gênero, faixa e `descricao_visual_en` (ou `descricao_visual`) e devolve só de 3 a 6 traços em inglês (timbre, ritmo, jeito). O código tira as palavras da lista `PALAVRAS_GRAVES` quando a faixa é criança, corta em 30 palavras e junta. Ajuste por altura (D2 `ajuste_apos`): acrescenta "high-pitched, bright voice" ou "lower-pitched, warm voice" conforme o sentido da falha. Sementes: hash do id do personagem + índice da tentativa.
- Descartado: o modelo escrever a descrição inteira (gênero, idade e sotaque não podem depender dele); só a moldura fixa (personagens da mesma combinação teriam a mesma descrição e dependeriam só da semente).

**D8. Vínculo por coluna.** Migração `006_vozes_da_serie.sql`: `ALTER TABLE vozes_locais ADD COLUMN projeto_id TEXT REFERENCES projetos(id) ON DELETE CASCADE`, `ADD COLUMN medidas TEXT`, e `ALTER TABLE personagens ADD COLUMN voz_tentada_em INTEGER`. `vozes_do_elenco(banco, idioma, projeto_id?)` passa a filtrar `projeto_id IS NULL OR projeto_id = ?`; `VozLocalApi` ganha `projeto_id`; o seletor de voz esconde as vozes de outra série; `atualizar` do personagem recusa voz de outra série. A voz da série é uma desenhada comum (pode ser renomeada e, sem uso, excluída). Nome: `<personagem> · <título da série>`, com sufixo numérico se já existir.
- Descartado: tabela de ligação (uma voz gerada tem uma série só); voz geral visível em todas as séries (o catálogo cresceria a cada série e a exclusão em cascata perderia o sentido).

**D9. "Criar voz": checagem em rota própria, sobre o áudio da prévia.** `POST /api/vozes-locais/checagem` com `{ wav_base64, texto, genero?, faixa_etaria?, projeto_id? }` → `ChecagemVoz`; `express.json({ limit: '5mb' })` só nessa rota. Roda na CPU e não salva nada. O front toca o áudio na hora e pede a checagem em seguida ("Conferindo…"); `projeto_id` vem quando o diálogo abre pelo cartão do personagem. Sem `projeto_id`, `idioma` e `semelhanca` não são comparados.
- Descartado: checar dentro de `/previa` (somaria 10 a 15 s antes de o usuário ouvir); sintetizar de novo a frase neutra (dobra o custo de GPU por variação).

**D10. Rota do botão.** `POST /api/personagens/:id/voz-automatica` → 202 `{ job }`; 409 com job ativo; 503 sem VoxCPM2 (mensagens de `provedor_voxcpm.ts`). O cartão acompanha o job pela `referencia` com `frontend/src/hooks/use_jobs_de.ts` e recarrega personagens e vozes ao terminar.

**D11. Pendência "Vozes no limite da checagem".** A tarefa 2.5 mede as 52 vozes padrão pelo app e grava os pares de mesmo idioma e gênero com semelhança ≥ 0,70 neste arquivo. Se `narrador_m` × `adulto_m1` seguir acima do limite, a semente de `adulto_m1` é trocada com as checagens do app (mesmo critério da curadoria, que já ajustou vozes originais). Sotaque do conjunto `en`: não medido; a moldura pede "American" e o risco fica registrado.

**Resultado da tarefa 2.5 (2026-12-11).** A primeira medição, com a frase neutra de uma só frase (~5 s), oscilou conforme o texto: 4 vozes abaixo de 0,90 de clareza e 8 fora da faixa de altura, várias delas aprovadas na curadoria com outra frase. Por decisão do usuário, `FRASE_NEUTRA` passou a ter duas frases (~10 s, teste no contrato). A suspeita de salto de oitava na `crianca_f4` (480 Hz) não se confirmou: a fala ficava inteira entre 420 e 540 Hz, e com a frase longa ela passou. Com a frase longa, 7 vozes ainda saíam da faixa de altura e foram ajustadas: `crianca_f2` 403, `adulto_f1` 142, `en_crianca_m3` 2903, `en_crianca_f1` 4901 e `en_adulto_f3` 2803 (clonada; a semente pouco move a altura, que ficou em 161 Hz) só com a semente; `crianca_m3` 1203 e `en_crianca_m2` 2202 com a descrição trocada para "high-pitched childish voice ... little kid" e uma idade menor (com "boyish" ficavam graves em 20 sementes). A medição final das 52 vozes passou em idioma, clareza (mínima 0,91) e altura, e nenhum par de mesmo idioma e gênero chegou a 0,65 de semelhança; `narrador_m` × `adulto_m1` passa, então `adulto_m1` ficou como estava. Script de uso único fora do repositório; a busca de semente usou folga de 10 Hz dentro da faixa.

## Risks / Trade-offs

- [Semelhança por MFCC é grosseira: aprova vozes parecidas ou reprova diferentes] → limite único em `LIMITES_CHECAGEM_VOZ`; o chip "Voz repetida" e o "Criar voz" continuam como saída manual; speaker embedding fica para outra change.
- [Trocar o difflib por `comparar_pronuncia` muda a escala da clareza] → a tarefa 2.5 confere que as 52 padrão passam em 0,90 e ajusta a constante se preciso.
- [Job longo (até ~4 min) segura a placa da voz] → prioridade batch, progresso por tentativa, cancelável; áudio interativo passa na frente entre jobs, não no meio de um.
- [Ollama e VoxCPM2 na mesma placa em máquina de uma GPU] → já acontece na prévia com descrição em português; a falha do modelo cai na moldura fixa.
- [Instalação antiga do VoxCPM2 sem librosa] → medidor responde `erro`, itens `nao_verificada`, o job não aprova nada e avisa no resumo.
- [Inicialização enfileira jobs para séries antigas] → uma vez por personagem, batch, só sem áudio; ver D5.
- [Sotaque `en` não medido] → fora do escopo; a moldura fixa o sotaque na descrição.

## Migration Plan

Migração 006 só acrescenta colunas nulas. Reverter: voltar a versão do app; as colunas são ignoradas e as vozes de série aparecem como vozes comuns.

## Open Questions

- Texto final dos motivos de alerta e do resumo do job: ajustado na verificação na tela.

Decididas pelo usuário (2026-12-11):
- O botão "Gerar voz" no cartão fica, e troca a voz mesmo com fala já sintetizada.
- Séries existentes com voz repetida e sem áudio ganham um job em lote por personagem, uma vez só, na primeira inicialização.
- Se a checagem no app confirmar `narrador_m` × `adulto_m1` com semelhança ≥ 0,70, a tarefa 2.5 troca a semente de `adulto_m1` (voz original); `narrador_m` fica.
