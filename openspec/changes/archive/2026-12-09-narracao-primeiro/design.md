# Design

## Context

- Voz: `backend/voz/job_sintetizar_voz.ts` sintetiza **uma cena por job** (VoxCPM2, voz resolvida por personagem/falante) em `cena_<ordem>/audio.wav` e, com transcritor, faz a checagem de pronúncia com até 3 tentativas. O whisper é `ferramentas/tts/transcrever.py` (faster-whisper, CPU int8, sem VRAM), chamado por `backend/voz/transcritor.ts`; hoje devolve só `texto` ou `segmentos` (`--segmentos`), **sem tempo por palavra**.
- Assinaturas já existem por cena (`assinatura_voz`, `assinatura_imagem`, `assinatura_video` em `backend/midia/assinatura_cena.ts`) e servem para "desatualizado".
- Mídia: Ken Burns por ffmpeg (`backend/midia/ken_burns.ts`, 24 fps, clipe limitado a 3–12 s) e movimento por IA no ComfyUI (3–6 s). Export: `backend/montagem/job_exportar.ts` (concat + `mov_text`), legenda em `backend/montagem/legenda.ts`.
- A API roda num `utilityProcess` do Electron (`electron/main/processo_api.ts`), com fila própria (`backend/fila/`) e agendador por GPU (`gpu: null` = recurso compartilhado).
- Marca do canal (`compartilhado/contratos/canal.ts`): `cor_principal`, `cor_destaque`, `fonte_titulos` (fontes `@fontsource` locais), `logo`.

## Goals / Non-Goals

**Goals:** uma fonte de verdade (linha do tempo) lida igual pelo Player e pelo render; tempos vindos da fala; render 100% local; formato pronto para trilhas futuras.

**Non-Goals:** sub-cortes automáticos dentro de uma cena (cortes/min do formato), edição livre de trilhas (arrastar itens), render em GPU, retirar o job Ken Burns por ffmpeg (continua para a prévia do card; sai numa change futura).

## Decisions

### D1 · Narração = falas por cena em sequência, sem áudio único
Mantém-se a síntese **por cena** e a narração do episódio é só a sequência das falas na trilha `narracao` (pausa padrão 0,4 s entre cenas e 0,4 s no fim, constantes em `backend/linha_do_tempo/`; no futuro vêm do Formato do canal). O Remotion mistura os `audio.wav`; não se grava um WAV concatenado.
- Descartado: **um áudio só do episódio** (uma chamada de TTS): perde a voz por personagem, a nova tentativa de pronúncia por cena e a ressíntese parcial.
- Descartado: concatenar WAVs fisicamente antes do render: arquivo redundante que desatualiza a cada ressíntese.

### D2 · Tempo por palavra no mesmo passo da pronúncia
`transcrever.py` ganha `--palavras` (`word_timestamps=True`, idioma do canal), devolvendo `{texto, palavras:[{inicio,fim,texto}]}`; `transcritor.ts` ganha `transcrever_palavras`. O job de voz passa a usar só esse modo: o `texto` alimenta a checagem de pronúncia e as palavras são alinhadas e gravadas, numa única transcrição. Para áudios já existentes, job `transcrever_palavras` (CPU, `gpu: null`).
- Alinhamento (função pura `backend/voz/alinhar_palavras.ts`): tokens do texto falado (sem rubrica) × palavras ouvidas, normalizados (minúsculas, sem acento/pontuação, números por extenso com `numero_por_extenso` de `comparar_pronuncia.ts`), por LCS; trocas entre âncoras com a mesma contagem casam 1:1, senão o tempo do trecho é dividido pelo tamanho; palavra sem par é interpolada. Grafia final = roteiro.
- Armazenamento: migração `042_cena_palavras.sql` com `cenas.voz_palavras` (JSON) e `cenas.voz_palavras_assinatura` (= `assinatura_voz` do áudio transcrito).
- Descartado: `palavras.json` ao lado do WAV (fica fora da transação e das assinaturas do banco); alinhamento forçado (aeneas/MFA): dependência pesada nova para ganho pequeno.

### D3 · Cena cortada pela fala, ajuste encaixado na palavra
A cena vai do início do seu item de narração ao início do seguinte (ver spec `linha-do-tempo`). O usuário move o corte entre duas cenas até ±1,5 s, encaixado no início/fim da palavra mais próxima (corte J/L); a narração nunca se move. Ajustes ficam em `ajustes.cortes[]` chaveados pelo par de `cena_id` e pela `assinatura_voz` das duas cenas: remontar descarta o ajuste se uma delas mudou.
- Visual: `imagem` → Ken Burns feito **na composição** (mesmo `escolher_movimento(seed)` de `ken_burns.ts`), em qualquer duração, sem o teto de 12 s; `video` (movimento por IA) → toca e congela o último quadro se for mais curto; `espera` → tela "Cena N ainda não gerada".
- Descartado: exigir `video.mp4` de Ken Burns por cena para o final (duração presa ao clipe, render duplo).

### D4 · Linha do tempo: contrato Zod versionado, guardada no banco
- Contrato em `compartilhado/contratos/linha_do_tempo.ts`: `versao: 1`, `fps: 30`, 1920×1080, tempos em segundos (float), arquivos relativos à pasta do projeto, `trilhas` como `discriminatedUnion('tipo')` (`narracao | cenas | legenda`), `estilo_legenda` (fonte, cor do texto, cor de destaque, posição, `max_palavras`), vindo da marca do canal com override do episódio. Trilhas futuras (`musica`, `sfx`, `grafico`, `transicao`) entram como novos membros da união com `versao: 2` e uma função `migrar_linha_do_tempo` (1→2) no leitor; itens têm `id` estável para receber referências.
- Banco: migração `043_linhas_do_tempo.sql`, tabela `linhas_do_tempo(projeto_id, episodio, versao, conteudo, ajustes, assinaturas, criada_em, atualizada_em, PK(projeto_id, episodio))`, `ON DELETE CASCADE` com o projeto. `assinaturas` = por cena (voz, imagem, vídeo, texto) e a lista de `cena_id`; o `GET` compara com o estado atual para `desatualizada`.
- Montagem síncrona na rota (funções puras + leitura de assinaturas/arquivos), sem job: é rápida.
- Código em `backend/linha_do_tempo/`: `montar_linha_do_tempo.ts`, `legenda_palavras.ts`, `ajustes_linha_do_tempo.ts` (puras), `linhas_do_tempo.ts` (banco), `rotas_linha_do_tempo.ts`.
- Descartado: arquivo `linha_do_tempo.json` no workspace (sem transação; desatualização e API já vivem no banco). Descartado: guardar só ajustes e sempre derivar (deixa de ser fonte de verdade e não comporta trilhas manuais futuras).

### D5 · Remotion: composição em `video/`, render no processo da API
- Pasta nova `video/` na raiz: `video/raiz.tsx` (`registerRoot`), `video/episodio.tsx` (composição `Episodio`, `calculateMetadata` pela `duracao_s`), `video/visual_cena.tsx`, `video/ken_burns.tsx`, `video/legenda_palavras.tsx`, `video/fontes.ts`. Props: `{ linha_do_tempo, urls: Record<arquivo, url> }`; cada lado resolve as URLs.
- Preview: `@remotion/player` no renderer (alias `@video` em `tsconfig.web.json` e `electron.vite.config.ts`); URLs por `url_midia` (já com token).
- Render: job da fila na **API (utilityProcess)**, com `selectComposition` + `renderMedia` (`codec: 'h264'`, `onProgress`, `cancelSignal`), `gpu: null`, `concurrency` ≈ metade dos núcleos. O Chrome headless busca a mídia num **servidor estático efêmero** (127.0.0.1, porta aleatória, prefixo aleatório, só a pasta do projeto), fechado ao fim — a API principal e seu token não são expostos.
- Bundle: a documentação do Remotion para Electron manda **não** chamar `bundle()` no app empacotado. Script `electron/scripts/bundle_video.cjs` roda `@remotion/bundler` no `build` e grava `out/video-bundle/`, levado por `extraResources` (`GANGOY_DIR_VIDEO_BUNDLE`); em dev, sem a pasta, a API chama `bundle()` uma vez e guarda o caminho.
- Binários: compositor `@remotion/compositor-win32-x64-msvc` em `asarUnpack` e passado em `binariesDirectory`. Navegador: Chrome Headless Shell como **ferramenta do painel Ferramentas** (`<instalação>/ferramentas/chrome-headless-shell/`), instalada pelo app e passada em `browserExecutable`; em dev, `ensureBrowser()`.
- Versões do Remotion fixadas (sem `^`), todas iguais entre os pacotes.
- **Spike medido (1.1/1.2):** Remotion 4.0.549 em todos os pacotes (`remotion`, `@remotion/player`, `@remotion/renderer`, `@remotion/bundler` em dev). Render de 3 s (90 quadros, 1080x1920, imagem + áudio, h264) com Chrome Headless Shell 158 (`ensureBrowser()`), `browserExecutable` e `binariesDirectory` apontando o compositor: **≈0,03 s/quadro** (≈0,024 com `chromiumOptions.gl: null`; `concurrency: 4` sem ganho nesse caso trivial), 20 núcleos, CPU/software. **fps escolhido: 30.** Modo do Chrome: headless-shell em software (sem GPU), validado em script avulso fora do utilityProcess e sem ComfyUI carregado; cena com Ken Burns e legenda deve custar mais e fica para medir no grupo 5.
- Descartado: render no processo main (como no template oficial): a fila, o cancelamento e o SSE já vivem na API. Descartado: Revideo (MIT, menos maduro para legenda/gráficos); ASS + ffmpeg (preview diferente do render final).

### D6 · Export = render + ffmpeg só para volume e arquivos
`job_exportar.ts` é reescrito: valida a linha do tempo → `renderizar` (injetável) para `<final>.render.tmp.mp4` → `loudnorm` em duas passagens (`I=-14:TP=-1:LRA=11`, `-c:v copy`, AAC) → `.m4a` → `.srt`/`.vtt` dos blocos da trilha `legenda` (reaproveita `para_srt`/`para_vtt`) → metadados com `lufs` → renomeia. Sai o concat e o `mov_text`. `montar_legendas` (tempo pelo tamanho do texto) fica só como fallback da prévia de cena sem palavras. A normalização no final (e não só na fala) já cobre a música da change seguinte.

### D7 · Estúdio substitui a página do episódio
`frontend/src/telas/projeto/editar_episodio.tsx` vira o Estúdio. Componentes novos em `frontend/src/componentes/episodio/estudio/` (`player_estudio.tsx`, `linha_do_tempo_estudio.tsx`, `trilha_estudio.tsx`, `inspector_cena.tsx`, `pendencias_narracao.tsx`, `use_linha_do_tempo.ts`) e cliente em `frontend/src/api_linha_do_tempo.ts` (arquivo novo, para não disputar `api.ts`). Sem linha do tempo, mostra a `GradeCenas` atual + pendências. O inspector reaproveita `use_campos_cena`/`acoes_cena`. Saem `player_episodio.tsx`, `use_player_episodio.ts` e `montagem_timeline.tsx` quando o Estúdio cobrir os testes deles.

## Risks / Trade-offs

- [Tamanho do instalador: compositor (dezenas de MB) + bundle] → Chrome fora do instalador (painel Ferramentas); só o compositor do Windows x64 é empacotado.
- [Tempo de render: Chrome tira um screenshot por quadro; episódio de 10 min a 30 fps = 18 mil quadros] → `concurrency` ajustável, progresso por quadro, cancelamento; o spike mede s/quadro e decide se 24 fps vira padrão.
- [GPU ocupada pelo ComfyUI] → render com `gpu: null` (não espera a GPU) e Chrome em modo de software se o spike mostrar disputa de VRAM.
- [React 19, Vite e `@fontsource` no bundle Webpack do Remotion] → spike prova Player no renderer e render com fonte do canal antes das demais tarefas.
- [Licença Remotion: grátis até 3 pessoas] → registrado no README; equipe maior exige licença de empresa.
- [Alinhamento errado em fala com números/siglas] → números por extenso na normalização; palavras sem par interpoladas; legenda usa a grafia do roteiro.

## Migration Plan

1. Migrações 042 e 043 (só colunas/tabela novas; nada é apagado).
2. Episódios existentes: cenas com áudio sem palavras aparecem como pendência com "Transcrever falas" (job `transcrever_palavras`); depois "Montar linha do tempo". O usuário aceitou recriar dados de teste, então não há conversão automática.
3. Rollback: reverter o código; colunas e tabela extras não quebram a versão anterior.

## Open Questions

- Padrão de fps (30 ou 24) e de `max_palavras` da legenda: decididos pelo spike e ajustáveis no JSON, sem mudar specs.
