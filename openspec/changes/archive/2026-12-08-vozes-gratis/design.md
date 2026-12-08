# Design

## Context

- **Kokoro hoje:**
  - roda pelo Python embutido (`ferramentas/python`, Python 3.11.9, que já tem torch 2.15 com CUDA 13.4);
  - o script `ferramentas/tts/sintetizar.py` usa `kokoro_onnx` na CPU;
  - `chamar_python_com` (`servico_tts.ts:88`) abre um processo por chamada, com JSON pelo stdin, timeout de 5 min e abort por `kill()`.
- **Python compartilhado:** é um só, para ComfyUI, Kokoro e torch, e não existe venv. O módulo `venv` nem está disponível nesse Python.
- **Provedor fechado em dois valores:** está em `voz.ts:89`, `consumo_voz.ts`, `job_sintetizar_voz.ts:129`, `rotas/voz.ts`, `enredo.ts:510`, nos CHECKs SQL de `032` e `034` e, no frontend, em `ordem_vozes.ts` e `teste_cego_voz.vue`. Um prefixo desconhecido vira Kokoro (`voz.ts:98`).
- **GPU:** `escolher_gpu` (`agendador_gpu.ts:77`) manda `sintetizar_voz` para a GPU ≠ "0" com mais VRAM livre, mas nada aplica essa escolha ao processo (não há `CUDA_VISIBLE_DEVICES`). A máquina do usuário tem RTX 5070 Ti e RTX 5060 Ti, as duas com 16 GB.
- **ASR:** não existe no código. A API do VoxCPM2 (Context7, `/openbmb/voxcpm`) é `VoxCPM2Model.from_local(..., device="cuda")`, mais `generate(text, reference_wav_path?, prompt_wav_path?, prompt_text?, cfg_value, inference_timesteps, seed)`.
  - A voz desenhada vai como `"(descrição)texto"`.
  - O VoxCPM2 exige Python de 3.10 a 3.12, torch 2.5 ou mais novo e CUDA 12 ou mais novo, todos atendidos.

## Goals / Non-Goals

**Goals:** voz local natural e de uso comercial liberado; checagem automática de pronúncia; nenhuma regressão no ComfyUI nem no Kokoro.

**Non-Goals:** Azure e Google (retirados do roteiro); fine-tuning; máquinas sem NVIDIA.

## Decisions

### D1. Pasta de pacotes isolada, sem tocar no torch
- A ferramenta instala em `ferramentas/voz_local/site` com `pip install --target`, usando o Python embutido.
- As dependências do `voxcpm` e do `faster-whisper` são calculadas com `pip install --dry-run --report` no Python compartilhado, com um arquivo de restrições que fixa `torch`, `torchaudio` e `numpy` nas versões instaladas.
- Só os pacotes que faltam vão para a pasta alvo, com `--no-deps`.
- O motor roda com `PYTHONPATH=<site>` na frente.
- **Alternativa recusada:** instalar no Python compartilhado, que pode atualizar o torch e quebrar o ComfyUI.
- **Alternativa recusada:** um Python 3.12 à parte com torch próprio, que custa mais 3 GB e cria uma segunda pilha CUDA para manter.
- A receita é confirmada na tarefa 1.1 antes de virar código.

### D2. Motor residente por GPU
- `motor_voxcpm.ts` sobe `ferramentas/tts/voxcpm_motor.py` uma vez e conversa por linhas JSON (`carregar`, `sintetizar`, `cancelar`).
- O processo nasce com `CUDA_VISIBLE_DEVICES=<gpu>` vindo do agendador. Se o job pedir outra GPU, o motor é encerrado e sobe de novo nela.
- Ele é encerrado depois de 10 minutos ocioso e quando o app fecha.
- O cancelamento manda `cancelar` e, se o motor não responder em 5 s, mata o processo.
  - Na prática o `generate` não é interrompível (o `generate_streaming` interromperia, mas desliga a nova tentativa interna de casos ruins, `retry_badcase`). Por isso, cancelar no meio de uma cena mata o motor, e a próxima síntese o recarrega (cerca de 13 s). Cancelar com o motor parado não o derruba.
- No Windows, uma thread parada num `ReadFile` síncrono do stdin trava o carregamento de DLLs (numpy/torch) nas outras threads. O motor consulta o pipe com `PeekNamedPipe` e só lê quando há dados (achado na verificação da 5.1).
- Os scripts de `ferramentas/tts/` (Kokoro e VoxCPM2) passam a ser versionados: o `.gitignore` ignora `ferramentas/*` com exceção de `ferramentas/tts/`.
- O spawn é injetável nos testes. O timeout por cena é de 5 min, como hoje.

### D3. Vozes próprias
- A tabela `vozes_locais` (migration 036) guarda `id`, `nome`, `tipo` (`desenhada` ou `clonada`), `descricao`, `semente`, `arquivo_referencia`, `transcricao_referencia`, `genero`, `faixa_etaria`, `autorizacao_em` e `criada_em`.
- A referência fica em `<workspace>/vozes/<id>.wav`, convertida pelo ffmpeg para WAV mono de 24 kHz. A duração é medida pelo ffprobe, que é injetável.
- O catálogo lista essas vozes quando o motor está pronto. A prévia de uma voz desenhada pode ser gerada sem salvar, e o diálogo guarda a última semente ouvida para salvar exatamente aquela voz.

### D4. Provedor aberto e migração dos CHECKs
- O tipo vira `'kokoro' | 'eleven' | 'voxcpm'`, numa constante única que o restante do código importa.
- `separar_provedor` passa a recusar prefixos desconhecidos.
- A migration 035 recria `consumo_voz` e `consumo_voz_previa` com o CHECK novo, copiando os dados, com a marca `gangoy:sem-fk` como na `028`.
- `MODELO_POR_PROVEDOR` ganha `voxcpm: 'voxcpm2'`, e `por_provedor` ganha a chave `voxcpm`.

### D5. Checagem de pronúncia
- **Transcritor:** `faster-whisper` na mesma pasta isolada, modelo `small` na CPU com `int8`, sem gastar VRAM. A prova feita em 08/12 transcreveu bem o português nessa configuração.
- **Processo:** `ferramentas/tts/transcrever.py` decodifica o WAV direto com numpy, sem PyAV, porque a versão 19 do `av` é incompatível. O processo é aberto a cada chamada.
- **Comparação:** `comparar_pronuncia.ts` é uma função pura:
  - normaliza (minúsculas, sem acento só para comparar, sem pontuação, números de 0 a 9999 por extenso);
  - calcula o WER por alinhamento de Levenshtein em palavras;
  - devolve a semelhança e o primeiro trecho divergente (até 6 palavras de cada lado).
- **Estado na cena:** a migration 037 cria em `cenas` as colunas `pronuncia_estado` (`ok`, `revisar` ou `nao_verificada`), `pronuncia_semelhanca`, `pronuncia_trecho` e `pronuncia_em`.
- **Tentativas no job:**
  - as vozes locais repetem até 2 vezes (VoxCPM2 com `semente + 1000·n`; Kokoro igual, porque varia pouco);
  - o job fica com a tentativa de maior semelhança;
  - o ElevenLabs nunca repete.
- **Limite:** 0,85, numa constante. A configuração pela tela fica para depois.

### D6. Teste cego com três provedores
- `escolher_candidatos` faz rodízio entre os provedores disponíveis (Kokoro → VoxCPM2 → ElevenLabs): com os três, sai K, V, E, K; sem ElevenLabs, K, V, K, V; só Kokoro e ElevenLabs, 2 + 2, como antes.
- A regra de idioma da última correção continua valendo: ElevenLabs em outro idioma entra com aviso.

## Prova de conceito (1.1, 08/12/2026)

**Receita** (Python embutido 3.11.9 com torch 2.15.0+cu134):
1. `restricoes.txt` fixa `torch==2.15.0+cu134`, `numpy==2.4.6` e `transformers==5.22.2`.
2. Simulação: `python -m pip install --dry-run --report relatorio.json -c restricoes.txt --extra-index-url https://download.pytorch.org/whl/cu134 voxcpm faster-whisper`. Ela resolve 88 pacotes, entre eles `voxcpm 2.0.3`, `faster-whisper 1.2.1` e `torchaudio 2.11.1+cu134`, e o torch fica de fora.
3. Instalação: `python -m pip install --no-deps --target <site> --extra-index-url https://download.pytorch.org/whl/cu134 -r fixados.txt`, com cada pacote do relatório fixado na versão. Ocupa 1,1 GB.
4. Modelo: `huggingface_hub.snapshot_download('openbmb/VoxCPM2', local_dir=<modelo>)`. Ocupa 4,7 GB.

**Ajustes na D1 e na D2**
- O Python embutido **ignora o `PYTHONPATH`**, por causa do `python311._pth`. Os scripts põem a pasta `site` no `sys.path` logo no início.
- A versão 2.0.3 do `generate` **não recebe `seed`**. A semente é fixada com `torch.manual_seed(semente)` antes de cada geração.
- O carregamento usa `VoxCPM.from_pretrained(<modelo>, load_denoiser=False, optimize=False, local_files_only=True, device='cuda')`:
  - `optimize=False` desliga o `torch.compile`, que no Windows depende de triton;
  - o removedor de ruído não é carregado, porque baixaria outro modelo.
- A saída sai em **48 kHz**. A normalização para 24 kHz mono, como a dos outros provedores, continua necessária.

**Medições** (RTX 5060 Ti com `CUDA_VISIBLE_DEVICES=1`, `cfg_value=2.0`, 10 passos):
- carregar o modelo leva 13 s;
- cada frase de 9 a 10 s de áudio leva de 10,8 a 12,9 s para gerar (RTF de 1,2 a 1,3, mais lento que o tempo real);
- o pico de VRAM fica em cerca de 5,5 GB.

Um episódio de 5 minutos leva uns 6 minutos de síntese.

**Transcrição** (`faster-whisper small`, CPU, `int8`):
- leva 1,2 s para carregar e 1,4 a 2,6 s por frase;
- as 3 frases (vozes desenhadas de mulher e de homem e uma frase com números) foram transcritas **idênticas** ao texto;
- o whisper mistura número por extenso com algarismo ("quatro passos", "passo 3"), então a normalização da D5 precisa converter os dois lados.

**Avaliação do usuário** (08/12/2026): qualidade aprovada. As vozes soam como pessoas reais, sem sotaque estrangeiro e sem timbre robótico.
- **Ressalva:** a voz descrita como "mulher madura ... grave" saiu parecida com a de um rapaz. O gênero e o timbre dependem muito da descrição e da semente.
- **Consequência para o diálogo de desenho (4.2):**
  - trocar a semente e ouvir de novo é um passo essencial;
  - o texto de ajuda sugere descrições explícitas ("voz feminina suave") e desaconselha "grave" para voz de mulher.
- Foram geradas 4 variações (`saida/variacoes/mulher_a..d`), com descrições em português e em inglês, para comparar.

**Instalador (2.6):**
- A lista fixada fica em `ferramentas/tts/voz_local_requisitos.txt` (versionada).
- Os pacotes vão para `ferramentas/voz_local/site`, o modelo para `voz_local/modelo` e o whisper `Systran/faster-whisper-small` para `voz_local/whisper`.
- O pip roda com `--upgrade`, para poder repetir sobre o `--target` existente.
- O modelo só conta como baixado quando existe `download_completo.txt`; um download interrompido não aparece como pronto.
- A sonda usa `find_spec` (leve) mais `torch.cuda.is_available()`, e aceita VRAM de 7,75 GB ou mais (placa de 8 GB).
- No painel: pronto vira `ok`, não instalado vira `ausente` e indisponível vira `falha` com o motivo.

## Risks / Trade-offs

- **Receita de instalação:** o `--target` com `--no-deps` pode deixar uma dependência de fora. A tarefa 1.1 valida a receita, e a sonda importa `voxcpm` de verdade antes de dizer "pronto".
- **Qualidade do português:** não há benchmark de pt-BR. A tarefa 1.1 inclui ouvir 3 frases e transcrevê-las.
- **VRAM:** são cerca de 8 GB por motor. Na 5060 Ti, ele divide espaço com nada mais. Se o ComfyUI estiver na mesma GPU, falta de memória vira erro em pt-BR, com a sugestão de trocar a GPU nas configurações.
- **Velocidade da checagem:** o whisper `small` na CPU adiciona alguns segundos por cena. O custo é aceitável.
- **Uso indevido de clonagem:** a confirmação de autorização é obrigatória e registrada com data. O app não baixa voz de terceiros.
