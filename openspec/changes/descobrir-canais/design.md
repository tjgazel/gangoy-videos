# Design: descobrir-canais

## Context
A biblioteca de referências (`backend/referencias/`) cadastra um canal por URL, lista os vídeos com yt-dlp e estuda a pré-seleção em jobs `estudar_video`; `canal_referencias` liga referências a canais do app. O cartão YouTube (`backend/provedores/provedores.ts`) só tem Client ID e Client Secret. O app ainda não chama nenhuma API externa. A visão local já existe (`descrever_quadros.ts`, lotes de 4 imagens, `escolher_modelo_visao`). Links `http(s)` já abrem no navegador padrão (`electron/main/index.ts`).

Cota conferida na documentação oficial em 10/12/2026 (revisão de 01/06/2026): `search.list` tem balde próprio de **100 chamadas por dia**, custo 1 por chamada e por página; os demais métodos somam 10.000 unidades por dia; tudo zera à meia-noite do Pacífico. **Confirmado com a chave real em 10/12/2026:** `channels.list`, `playlistItems.list` e `videos.list` custam 1 unidade por chamada; `maxResults` de 50 e lotes de 50 ids funcionam; `statistics` traz `subscriberCount`, `viewCount` e `videoCount`. O Console do Google marcou 14 buscas e 220 unidades no mesmo período em que o app contou 2 + 109 + 109, valor exato.

## Goals / Non-Goals
**Goals:** nenhuma busca sem pedido do usuário; custo previsível e visível; cálculos (nota, painel, variações) em funções puras; toda rede atrás de dependências injetáveis para os testes.
**Non-Goals:** cliente genérico da API do YouTube (só as 4 leituras usadas); histórico por vídeo; cache entre temas.

## Decisions

### D1. Dados
- `temas`: `id`, `nome`, `nome_chave` (único), `idiomas`, `palavras_chave`, `exclusoes`, `termos` (`{ pt: [], en: [] }`), `canal_id` (ON DELETE SET NULL), datas.
- `buscas`: `id`, `tema_id` (CASCADE), `termos` (cópia usada), `fonte`, `estado`, `erro`, `custo_estimado` e `custo_real` (`{ buscas, unidades }`), `painel` e `parecer` (JSON, nulos até existirem), `criada_em`, `concluida_em`.
- `candidatos`: `id`, `tema_id` (CASCADE), `canal_yt_id`, `nome`, `url`, `idioma`, `pais`, `inscritos`, `views_total`, `num_videos`, `criado_no_youtube`, `amostra` (JSON, até 10 vídeos), `nota`, `componentes` (JSON), `anterior` (`{ nota, inscritos, busca_id }`), `parcial`, `triagem` (JSON), `estado`, `referencia_id` (SET NULL), `busca_id` (última que o viu), datas. `UNIQUE (tema_id, canal_yt_id)`.
- Consumo de cota em `config`, chave `youtube_cota`: `{ dia, buscas, unidades, esgotada }`.
Descartado: tabela de medidas por busca e por candidato (a evolução pedida é do nicho; para o candidato basta `anterior`); candidato global entre temas (o estado salvo/descartado é do tema).

### D2. Coleta pela API (por termo e idioma)
`search.list` com `type=video`, `order=viewCount`, `publishedAfter` = 90 dias, `relevanceLanguage`, `regionCode` (`BR` para pt, `US` para en), e `videoDuration=medium` (4 a 20 min, tira os shorts), numa só chamada para manter 1 busca por termo e idioma; os vídeos mais longos do canal entram pela amostra. Depois: canais distintos (teto de 30 por termo e idioma, dedup no tema inteiro) → `channels.list` (`snippet,statistics,contentDetails`, lotes de 50) → `playlistItems.list` dos uploads (1 por canal, 15 itens) → `videos.list` (`contentDetails,statistics`, lotes de 50). Amostra = os 10 mais recentes com 3 min ou mais e que não são live. Idioma do candidato = o da busca que o achou.
Descartado: `type=channel` (acha por nome, não por resultado recente); paginar o `search.list` (cada página gasta outra das 100 buscas).

### D3. Cota
Estimativa: `buscas = termos × idiomas`; `unidades = buscas × (1 + 30 + 9)` como teto (lotes de canais, uploads por canal, lotes de vídeos). Limites usados no saldo: 100 buscas e 10.000 unidades, constantes num só lugar. O cliente soma o consumo a cada resposta, inclusive erro. Erro de cota do Google marca `esgotada` até a virada do dia, mesmo que o contador local diga que há saldo. Dia calculado com `Intl` no fuso `America/Los_Angeles`.

### D4. Cliente da API
`backend/radar/youtube_api.ts` com `fetch` injetável e 4 funções. A chave vai no cabeçalho `X-Goog-Api-Key` (confirmado com a chave real: "Testar chave" e as buscas funcionaram assim), nunca em log nem em mensagem de erro. Erros do Google viram `ErroOperacional` em pt-BR por motivo (`keyInvalid`, `accessNotConfigured`, `quotaExceeded`, rede).
Descartado: `googleapis` (dependência grande para 4 GETs).

### D5. Fallback yt-dlp
`YoutubeDownload` ganha `buscar_videos(termo, n)` (`ytsearch<n>:` com `--flat-playlist -J`, n = 30). Para cada canal distinto (teto de 15 por termo), `listar_canal` existente dá a amostra; inscritos vêm do JSON da listagem quando houver. Sem `relevanceLanguage`: o termo já vem no idioma. Escolha automática só quando não há chave; com chave e sem saldo, o usuário decide pelo botão.
Descartado: cair no fallback sozinho no meio de uma busca pela API (mistura fontes sem o usuário saber).

### D6. Nota (função pura)
Pesos: views por inscrito 40 (`min(r / 2, 1)`), views de 30 dias 30 (`min(log10(v + 1) / 6, 1)`), idade 20 (`max(0, 1 − meses / 48)`), cadência 10 (`min(vídeos em 30 dias / 4, 1)`). Componente sem dado sai e os pesos restantes são renormalizados para 100; `parcial = true`. Constantes exportadas para ajuste depois da verificação real.

### D7. Triagem
Um job `triar_canal` por candidato (referência `radar:<tema>:<canal_yt_id>`), no mesmo recurso dos jobs de LLM das referências. Baixa as thumbnails da amostra (`i.ytimg.com`, até 6) para `radar/<tema_id>/thumbs/<canal_yt_id>/`, manda em lotes de 4 pelo mesmo caminho de `descrever_quadros` e pede o JSON `{ dark, tem_rosto, estilo, motivo }`. "Dark" no prompt = sem apresentador em cena: narração sobre imagens, animação, IA ou arquivo.
Descartado: baixar quadros do vídeo (custo e risco de download fora do estudo); um job único para os 30 (perde progresso e cancelamento por canal).

### D8. Encadeamento dos jobs
`gerar_termos` (Ollama, texto) → grava `temas.termos`. `descobrir_canais` (`gpu: null`, etapas buscar → canais → vídeos → pontuar) grava candidatos, painel e, ao concluir, enfileira os `triar_canal` (15 por idioma). Quando não resta `triar_canal` pendente ou executando da busca (mesmo padrão de `criar_ao_concluir_estudo`), recalcula a fatia dark do painel e enfileira `avaliar_nicho`. Sem nenhum candidato para triar, o `avaliar_nicho` é enfileirado direto. Triagem pelo botão "Avaliar" não dispara parecer.

### D9. Parecer
Entrada: painel por idioma + 10 melhores candidatos por idioma (nome, nota, inscritos, idade, veredito, 3 títulos). Saída validada por zod; uma nova tentativa com o erro, depois erro do job. Modelo de texto resolvido como em `resumir_canal`.

### D10. Evolução e comparação
Variações calculadas na leitura (função pura sobre a lista de buscas concluídas, por idioma), não gravadas. A comparação usa a última busca concluída de cada tema e não chama IA.

### D11. Estudar candidato
O cadastro de referência vira uma função reutilizável (`cadastrar_e_listar`, extraída de `rotas_referencias.ts`) com a opção `estudar`; a rota do radar chama a função, não o HTTP. O vínculo usa união com os vínculos atuais do canal.

### D12. Provedor e telas
Campo `api_key` (`segredo`, `env: 'YOUTUBE_API_KEY'`) no registro do YouTube; o teste usa uma leitura de 1 unidade. `/descobrir` vira layout com abas (`radar`, `biblioteca`), no molde das abas do canal; estado do radar em hook próprio com os eventos de job já usados pela Biblioteca.

## Risks / Trade-offs
- Custos e limites não confirmados → constantes isoladas (D3) e conferência na tarefa de verificação, com ajuste da estimativa antes de arquivar.
- `relevanceLanguage` é preferência, não filtro → `regionCode` junto; canais no idioma errado são descartados à mão; detecção de idioma fica para depois se a verificação mostrar muito ruído.
- `order=viewCount` favorece canais gigantes → a nota pesa views por inscrito e idade, e o filtro por faixa de inscritos esconde os grandes.
- Thumbnail não prova que o canal é faceless → veredito `incerto` permitido, motivo sempre visível e conferência manual na verificação.
- yt-dlp bloqueado por volume → tetos baixos (D5) e erro traduzido já existente.
- Primeira saída de rede para API externa → só termos de busca saem; chave cifrada e fora dos logs.
- Parecer de IA local pode soar mais seguro do que os dados permitem → selo fixo e números medidos sempre ao lado.

## Decisões fixadas na implementação
- Parecer: `saturacao` é `alta` | `media` | `baixa`; `angulos` tem exatamente 3 itens.
- Nome do tema único sem diferenciar maiúsculas e acentos (mesmo `nome_chave` dos canais).
- Busca nasce `pendente` e termina em `concluida` ou `erro`.
- Chave da API no cabeçalho `X-Goog-Api-Key`; constantes de cota e custo só em `backend/radar/cota.ts`; dia da cota no fuso `America/Los_Angeles` (com horário de verão).
- Erros da API viram `ErroYoutubeApi` com `motivo` (`chave_invalida`, `api_desativada`, `cota`, `rede`, `outro`) e mensagem fixa em pt-BR, nunca com o texto do Google.
- Short = até 60 s ou URL `/shorts/` no yt-dlp; na API, live (`P0D`) e vídeos abaixo de 3 min saem da amostra.
- Nota: componentes normalizados de 0 a 1, nota = round(100 × Σ peso·valor / Σ pesos presentes); sem nenhum dado, nota nula e parcial.
- Painel: `fatia_dark` = `sim` ÷ triados (`incerto` conta como triado); `concentracao` = fatia das views de 30 dias nos 3 maiores canais.
- Busca pela API processa os canais em grupos de 3 (`CANAIS_POR_LOTE_VIDEOS`: 3 × 15 uploads cabem nos 50 ids de `videos.list`), gravando cada candidato pronto; erro de cota mantém os grupos já gravados. Teto por busca = 1 + 30 + 10 unidades.
- Painel calculado sobre todos os candidatos do tema (não só os da busca), sem os descartados.
- Triagem: lotes de 4 thumbnails juntados sem chamada extra (`sim` só se todos `sim`; algum `nao` dá `nao`; resto `incerto`); lote inválido tem 2 tentativas.
- Termos sugeridos: 3 a 8 por idioma; parecer vai para a última busca concluída.
- Encadeamento por wrappers dos manipuladores: `triar_canal` com `busca_id` (automático) fecha a cadeia e dispara o parecer; sem `busca_id` (avulso) não dispara. Triagem com erro também conta para fechar a cadeia.
- `POST buscar` aceita `fonte` (`api` | `ytdlp`); sem `fonte`, API com chave e yt-dlp sem chave; com chave e sem saldo responde 409. Busca "em andamento" = job `descobrir_canais` pendente ou executando do tema.
- `GET /api/radar/temas/:id` é o detalhe completo (ranking por idioma, filtros, histórico com variações, URLs das thumbnails). Thumbnail servida só de `thumbs/<canal>/<arquivo>.jpg` dentro da pasta do tema.
- Estudar candidato cadastra `https://www.youtube.com/channel/<canal_yt_id>` com `estudar: true`; uma referência já cadastrada como `/@handle` não é reconhecida como a mesma.
- Achado da verificação real (10/12/2026): um canal sem amostra de vídeos, só com a idade, saiu com nota 94 e entrou na triagem sem thumbnails, que falhou. Regra: nota só quando os componentes presentes somam pelo menos `PESO_MINIMO_NOTA = 40` de 100 (o fallback do yt-dlp, com views de 30 dias e cadência, chega a 40); abaixo, nota nula e parcial. A triagem automática dos 15 melhores considera só candidatos com thumbnail na amostra.
- Achados da verificação real, triagem e nota: (1) com um lote dizendo "não" e outro "sim", o motivo juntava frases contraditórias; agora o motivo vem só dos lotes que decidiram o veredito. (2) Canais com 1 a 5 inscritos tiravam a razão views por inscrito cheia; o denominador passa a ser no mínimo `INSCRITOS_MIN_RAZAO = 100`, o que também vale para "pequenos em alta" no painel. Os pesos de D6 (40/30/20/10) ficam confirmados.
- Achados da verificação real, fallback e tela: (1) a busca pelo yt-dlp completava até 60 vídeos por canal, um a um, e 15 canais por termo, o que levaria mais de uma hora; agora completa só `VIDEOS_NA_AMOSTRA` (10) vídeos e lê 5 canais novos por termo. (2) As thumbnails do ranking respondiam 401 porque `/api/radar/temas/:id/thumbs/...` não aceitava o token em `?t=`; entrou na lista de rotas de imagem. (3) Pedido do usuário: cartões maiores; a seção Descobrir usa `max-w-7xl`, com um idioma só os cartões ocupam duas colunas na largura toda, e as thumbnails ficam numa grade de 3 em 16:9.
- Decididos com o usuário depois da verificação real: (1) a busca pela API pedia só uma dica de idioma e trazia canais em russo, alemão e espanhol no ranking "Português"; o `videos.list` passa a pedir também `snippet` (mesmo custo de 1 unidade) e o canal fica de fora quando a maioria dos vídeos que informam `defaultAudioLanguage` (ou `defaultLanguage`) fala outra língua. O yt-dlp não informa o idioma e não filtra. (2) Candidatos do yt-dlp com poucos dados chegavam a nota 100 e passavam os completos da API; o ranking (e a escolha dos 15 para a triagem) põe os completos antes dos parciais, cada grupo pela nota.
