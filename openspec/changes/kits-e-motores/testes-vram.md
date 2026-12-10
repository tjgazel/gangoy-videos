# Resultados da rodada de testes de VRAM e tempo

Prompt de cena: farol abandonado numa noite de tempestade (em inglês, ver `lib.py`). Saídas em `vram\out\`. Log bruto em `vram\log.jsonl`. Scripts: `lib.py`, `zimg.py`, `klein.py`, `wan.py`, `hun.py`, `ace.py`, `mmaudio.py`, `seedvr.py`, `par.py`.

## Método e ressalvas
- GPU 0 = 5070 Ti (instância 8188, a do app, `--cache-none`). GPU 1 = 5060 Ti (instância 8189 que subi com `--cuda-device 1 --cache-none`). Todas as instâncias com `--cache-none`, então "quente" = modelo já no cache de arquivos do Windows, não na VRAM (o ComfyUI recarrega os pesos a cada execução).
- Tempo = do POST /prompt até aparecer no /history (inclui carregar modelos). "Frio" = depois de `POST /free`; "quente" = repetição logo em seguida. Nem todo "frio" da GPU 0 foi precedido de /free (Z-Image bf16 e klein da GPU 0 são frios só de arquivo; o klein frio da GPU 0 começou com o Z-Image ainda residente).
- VRAM de pico = maior valor de `nvidia-smi memory.used` (amostra a cada ~0,4 s) da GPU inteira. Na GPU 0 há cerca de 1,2 a 1,7 GB de uso base de outros programas (área de trabalho etc.); a GPU 1 tem cerca de 0,3 GB. O pico perto de 15 a 16 GB significa que a placa está cheia e o ComfyUI está descarregando pesos para a RAM (carregamento dinâmico), não que o modelo "cabe".
- RAM de pico = RAM usada do sistema inteiro (total 64 GB), lida de `/system_stats`; inclui cerca de 25 GB de base (outros programas). Não é só o processo do ComfyUI.
- Um único valor por caso (sem repetição para medir variância), semente fixa.
- Não medi: interpolação de quadros (não há modelo RIFE/FILM, pulado); Wan 720p "quente"; HunyuanVideo com 81 quadros (os 121 couberam); SeedVR2 na GPU 1; MMAudio quente.

## Caso 1: Z-Image Turbo, 1280x720, 8 passos, cfg 1, 1 imagem
| GPU | Variante | frio s | quente s | VRAM pico GB | Obs |
|---|---|---|---|---|---|
| 0 | bf16 | 13,2 | 7,0 | 15,0 / 15,3 | placa cheia (12,3 GB de pesos + base), offload parcial |
| 0 | nvfp4 | 7,1 | 5,1 | 13,9 | 4,5 GB de pesos |
| 1 | bf16 | 16,2 | 15,2 | 14,9 | |
| 1 | nvfp4 | 9,1 | 9,2 | 13,4 | |

## Caso 2: FLUX.2 klein 4B fp8 (variante destilada, 4 passos, cfg 1), 1280x720
| GPU | frio s | quente s | VRAM pico GB | Obs |
|---|---|---|---|---|
| 0 | 4,2 | 3,0 | 15,3 / 13,4 | o 15,3 do frio estava contaminado por pesos do Z-Image ainda residentes |
| 1 | 7,0 | 6,1 | 12,3 / 12,1 | |

O pico alto (12 a 13 GB) para um modelo de 4 GB é o texto codificador qwen_3_4b (8 GB) mais o modelo, carregados juntos.

## Caso 3: Wan 2.2 14B I2V fp8 + LoRA lightx2v, 4 passos (2+2), 81 quadros a 16 fps (5,06 s), imagem do caso 1
| GPU | Resolução | frio s | quente s | VRAM pico GB | RAM sistema pico GB | Obs |
|---|---|---|---|---|---|---|
| 0 | 832x480 | 76,8 | 74,6 | 13,5 | 40 | |
| 0 | 1280x720 | 280,3 | não medi | 14,4 | 52 | RAM perto do limite de 64 GB |
| 1 | 832x480 | 139,5 | 138,6 | 13,2 | 40 | |
| 1 | 1280x720 | 545,0 | não medi | 14,0 | 51 | |

A GPU 1 leva cerca de 1,8x (480p) a 1,9x (720p) o tempo da GPU 0. Nenhum OOM.

## Caso 4: HunyuanVideo 1.5 480p I2V step distilled fp8, 848x480, 121 quadros a 24 fps (5,04 s), 8 passos, cfg 1, shift 5
(passos e shift escolhidos por mim: o template baixado é o 720p com super-resolução, não há template do destilado 480p; cfg 1 e shift 5 vêm da tabela do template)
| GPU | frio s | quente s | VRAM pico GB | Obs |
|---|---|---|---|---|
| 0 | 168,3 | 163,0 | 15,5 | coube com 121 quadros, VRAM cheia |
| 1 | 315,4 | não medi | 15,4 | 1,9x mais lento |

Neste fluxo o Hunyuan 480p (163 s) é mais lento que o Wan 480p (75 s) para a mesma duração; a qualidade deve ser comparada nos vídeos.

## Caso 5: ACE-Step 1.5 turbo, trilha instrumental de 60 s (tags "dark ambient, cinematic, suspense", letra `[Instrumental]`), 8 passos, saída mp3 320k (60,0 s confirmados)
| GPU | frio s | quente s | VRAM pico GB | Obs |
|---|---|---|---|---|
| 0 | 12,3 | 8,1 | 12,1 | |
| 1 | 11,1 | 11,1 | 13,2 | quase igual à GPU 0 (carga leve) |

## Caso 6: MMAudio large 44k fp16, 5 s de efeitos para o vídeo do Wan 480p (reamostrado para 25 fps)
| GPU | frio s | VRAM pico GB | Obs |
|---|---|---|---|
| 0 | 403,6 | 15,6 (cheia) | rodou numa 4ª instância minha (porta 8191), em paralelo com a g1 |
| 1 | 725,4 | 15,6 (cheia) | em paralelo com a g0 |

- Muito lento: 13 a 28 s por passo (25 passos), com avisos `cudaMallocAsync recovered from an allocation failure`. A VRAM enche e a alocação fica sendo recuperada o tempo todo. Os dois tempos foram medidos com as duas rodando ao mesmo tempo (e a RAM em 51 GB), então podem estar pessimistas; não repeti sozinhas.
- A instância 8188 (a do app) NÃO enxerga os nós do MMAudio (`/object_info` sem `MMAudio*`): foi iniciada antes de instalar o `ComfyUI-MMAudio`. Precisa reiniciar a 8188 para o app usar. Eu não a reiniciei.
- O nó baixou sozinho o BigVGAN (`nvidia/bigvgan_v2_44khz_128band_512x`) para `models\mmaudio\nvidia\`.
- O nó assume quadros a 25 fps para a sincronia (e 8 fps para o CLIP, pegando os primeiros 40 quadros). Alimentei com o vídeo reamostrado para 25 fps com ffmpeg; com o vídeo cru de 16 fps o áudio seria truncado em 3,2 s.

## Caso 7: SeedVR2, vídeo 832x480 (81 quadros) para 1280x720 (corte central), 1 passo, sem correção de cor, sem chunk manual (`SeedVR2TemporalChunk` em auto)
| GPU | Modelo | frio s | quente s | VRAM pico GB | Obs |
|---|---|---|---|---|---|
| 0 | 3B int8 | 49,4 | 51,3 | 12,4 | |
| 0 | 7B fp8 | 58,7 | não medi | 15,2 | |
| 1 | ambos | não medi | | | |

(a leitura de VRAM da GPU 1 nessas linhas é do MMAudio que rodava ao mesmo tempo, ignorar). Saída 1280x720, 5,06 s, confirmada.

## Duas GPUs
### A. Paralelo por instância (8188 + 8189 ao mesmo tempo)
- Imagens (Z-Image bf16 1280x720): lote de 8 só na GPU 0 = 44,7 s. Dividido 4+4: GPU 0 terminou em 21,4 s, GPU 1 em 41,6 s (inclui carga fria); total 41,6 s. Ganho de apenas 7% com divisão igual, porque a GPU 1 é o gargalo. Uma divisão proporcional (por ex. 6+2) ficaria em torno de 30 s (estimativa, não medida).
- Vídeos (Wan 480p, 81 quadros, 2 vídeos): só na GPU 0 em sequência = 2 x ~76 s = ~152 s (extrapolado de 2 medições individuais); dividido: GPU 0 77,1 s e GPU 1 138,1 s, total 139,9 s. Ganho de 8% para 2 vídeos; para 3 vídeos (2 na GPU 0, 1 na GPU 1) seria ~154 s contra ~228 s, ganho de ~1,5x (estimativa dos tempos medidos, não medi).
- RAM do sistema com dois Wan 14B em paralelo (480p): pico de 47 GB de 64 GB. Com 720p nos dois o pico individual já é 51 a 52 GB, então dois 720p ao mesmo tempo provavelmente não cabem (não testei).
- Sem erro de OOM nos testes em paralelo.

### B. `MultiGPU_WorkUnits` (divisão do CFG; instância 8190 com `--cuda-device all`)
- No Windows o ComfyUI força uma GPU só: é preciso `--cuda-device all` (aviso no log). Dessa forma a 8190 enxergou as duas placas.
- Z-Image bf16 1280x720, 20 passos, cfg 3,5: sem o nó 30,4 s frio / 25,3 s quente; com o nó 28,5 s frio / 28,2 s quente. Sem ganho (a GPU 1, em PCIe x4 e mais lenta, atrasa o conjunto; o modelo é carregado nas duas placas).
- Wan 14B sem LoRA, 6 passos, cfg 3,5, 640x384, 33 quadros: sem o nó 26,3 s; com o nó 33,4 s e 31,1 s (mais lento). Os dois pesos de 14 GB foram carregados em cada placa (VRAM 15 GB nas duas).
- Wan 14B sem LoRA, 832x480, 81 quadros, 6 passos, cfg 3,5: sem o nó 181,6 s (frio); COM o nó o processo do ComfyUI CAIU (`Fatal Python error: Aborted` dentro de `scaled_dot_product_attention`, no worker thread do `comfy/multigpu.py`), duas vezes (reproduzível). Em tamanho pequeno (640x384x33) funciona.
- Conclusão B: funciona com placas diferentes e PCIe x4 em tarefas pequenas, mas não trouxe ganho em nenhum caso medido e derruba o ComfyUI no Wan em 832x480x81. Não recomendo.

## Conclusões e recomendação
- Cena estática (imagem): Z-Image nvfp4 é o mais rápido da família Z-Image (5 s na GPU 0) e klein 4B fp8 é o mais rápido de todos (3 s na GPU 0). Z-Image bf16 enche a GPU de 16 GB (offload parcial); o nvfp4 deixa folga. Qualidade: comparar os PNGs em `out\`.
- Vídeo: Wan 14B + lightx2v em 832x480 leva ~75 s na GPU 0 (5 s de vídeo); 1280x720 leva ~280 s e usa 52 GB de RAM. HunyuanVideo 480p com 121 quadros leva ~163 s e usa 15,5 GB (no limite). Comparar a qualidade dos MP4.
- Placa para cada coisa: tudo pesado (vídeo, SeedVR2, MMAudio) na GPU 0 (5070 Ti, PCIe x16), cerca de 1,8 a 1,9x mais rápida em vídeo. A GPU 1 (5060 Ti, x4) serve bem para tarefas leves e curtas (ACE-Step quase empata, imagens com klein/Z-Image nvfp4) e como segunda fila de trabalho independente, não para dividir um mesmo job.
- Melhor uso das duas: instâncias separadas (8188 + 8189) com jobs independentes, dividindo de forma proporcional (~2:1 a favor da GPU 0). O limite é a RAM (64 GB) em vídeos 720p.
- MMAudio está muito lento (7 a 12 min para 5 s) e deve ser reavaliado antes de entrar no fluxo; investigar a causa da VRAM cheia.

## Rodada extra: efeitos sonoros HunyuanVideo-Foley x MMAudio (cada um sozinho na GPU 0, instância 8189 `--cuda-device 0 --cache-none`)
Entrada: vídeo Wan 480p reamostrado para 25 fps (127 quadros, 5 s). Prompt: tempestade, chuva, ondas batendo nas rochas, vento, trovão distante. Foley: fp8_e4m3fn, precisão bf16, cfg 4,5, euler. MMAudio: large 44k, 25 passos, cfg 4,5.
| Modelo | Config | frio s | quente s | VRAM pico GB | RAM sistema pico GB |
|---|---|---|---|---|---|
| Foley | 50 passos | 72,7 (1ª vez, inclui baixar SigLIP2/CLAP) / 32,8 (frio após /free) | 31,3 | 8,7 | 43 |
| Foley | 25 passos | não medi | 25,3 | 8,7 | 43 |
| MMAudio | fp16 (padrão do exemplo) | 351,8 | 169,4 | 16,0 (cheia) | 39 |
| MMAudio | bf16 | 13,1 | 12,2 | 7,5 | 34 |
| MMAudio | fp32 | 16,1 | 16,2 | 13,3 | 39 |
Teste de 5 passos, sem vídeo: fp16 ~38 s e 16 GB; bf16 e fp32 ~9 s. `--disable-cuda-malloc` (sem cudaMallocAsync) não mudou nada (~40 s em fp16), e a entrada de vídeo também não é a causa.
Causa provável da lentidão: o modo `fp16` do MMAudio neste torch 2.15+cu134/Blackwell cai num caminho muito lento e que consome 16 GB (GPU parada, VRAM cheia); com `base_precision` e `precision` em bf16 (ou fp32) ficou 13x a 27x mais rápido. Não achei o operador exato (não fiz profiling por operador).
Volume de saída (mean/max dB): MMAudio fp16 -19,4/-5,1; bf16 -19,1/-4,9; fp32 -19,4/-5,0; Foley -14,7/-0,9. Qualidade subjetiva: comparar os arquivos.
Saídas em `out\`: foley_s50_cold.flac, foley_s50_cold2.flac, foley_s50_warm.flac, foley_s25_warm.flac, mmaudio_solo_cold.flac, mmaudio_solo_warm.flac, mmaudio_solo_bf16_{cold,warm}.flac, mmaudio_solo_fp32_{cold,warm}.flac.
