# Design

## Context

- **Catálogo atual:** `listar_vozes` (`servico_tts.ts`) junta as vozes do Kokoro
  (`.bin` em `ferramentas/kokoro/pesos/voices`) com `VOZES_DERIVADAS`
  (`vozes_derivadas.ts`). O gênero vem do 2º caractere do id (`genero_da_voz`); a
  origem e o idioma são heurísticos do frontend (`ordem_vozes.ts`).
- **Síntese atual:** `tts_real` chama o Python do Kokoro; `sintetizar` separa
  `@tom/@vel`, pede a voz base e usa o ffmpeg. O job grava `audio.tmp.wav` e renomeia
  para `audio.wav`. A prévia usa o mesmo caminho.
- **Assinatura:** `assinatura_voz` é o sha256 de `[texto_falado, voz]`. O id da voz
  entra cru; qualquer mudança de grafia invalida a cena.
- **Voz misturada:** o formato já é `id:peso+id:peso` (`pf_dora:60+if_sara:40`), com
  `:` separando id e peso. Esse formato é só do Kokoro.
- **Prévia:** a rota grava sempre `<workspace>/.tmp/previa_voz.wav` e sobrescreve.
- **Elenco:** `escolher_voz` filtra ids com prefixo `p` e usa `faixa_da_voz`; o enredo
  chama `listar_vozes` e grava a voz em `personagens.voz`.
- **Chave:** o projeto não tem integração com o ElevenLabs nem variável de ambiente
  para a chave.

## Decisions

**D1 · Id qualificado com `/`, não com `:`.**
- Formato: `kokoro/<id>` e `eleven/<voice_id>`. Exemplos: `kokoro/pf_dora`,
  `kokoro/pm_alex@tom+3`, `kokoro/pf_dora:60+if_sara:40`, `eleven/abc123`.
- O primeiro `/` separa o provedor; o resto é o id nativo, que pode conter `:` e `+`
  (mistura e ajuste do Kokoro). O `:` foi descartado porque já separa peso na voz
  misturada; `kokoro:pf_dora` seria ambíguo.
- Id sem `/` é legado e vale como Kokoro. `normalizar_id` devolve a forma qualificada
  na leitura; novas gravações já saem qualificadas.
- **Assinatura compatível:** `id_para_assinatura` remove o prefixo `kokoro/` e mantém
  `eleven/`. Assim, `pf_dora` e `kokoro/pf_dora` produzem a mesma assinatura (áudio
  antigo continua válido), mas trocar para `eleven/abc` muda a assinatura e invalida a
  cena. Sem essa regra, toda cena antiga apareceria desatualizada só por causa do
  prefixo.
- **Descartados:** `kokoro:pf_dora` (colide com peso), colunas `provedor` em três
  tabelas (migração e contratos maiores) e objeto JSON no campo de voz (perde
  comparação e índice).

**D2 · Catálogo unificado com adaptadores.**
- Interface `ProvedorVoz` com `listar`, `sintetizar`, `disponivel` e `custo`.
  Kokoro embrulha a ponte Python atual; ElevenLabs usa um cliente HTTP injetável.
- `GET /api/vozes` devolve `{ vozes, avisos }`. Cada voz:
  `id`, `provedor`, `voice_id`, `nome`, `idioma`, `genero`, `faixa_etaria`, `origem`,
  `disponivel`, `custo_creditos_por_caractere`, `modelo_padrao`.
- Provedor sem chave ou sem instalação não vira erro: é omitido e gera um aviso.
  Sem nenhum provedor, `vozes: []` e um aviso de configuração.
- Cache do catálogo: Kokoro lê o disco (invalida ao instalar/remover vozes);
  ElevenLabs tem cache curto (1 h) e invalida ao trocar a chave.
- **Elenco automático:** por padrão só entram vozes Kokoro. Com
  `projetos.provedor_elenco = 'nuvem'`, entram as duas; a escolha de voz paga fica
  pendente de confirmação antes da síntese em lote.
- **Descartado:** listar as 550+ vozes da biblioteca de uma vez; a lista é filtrada por
  idioma, gênero e faixa e mostra uma seleção curada.

**D3 · Roteador de síntese e áudio.**
- `sintetizar` lê o provedor do id. `kokoro/...` chama a ponte Python; `eleven/...`
  chama o adaptador HTTP. `PedidoSintese` continua igual; `pesos` é ignorado pelo
  ElevenLabs.
- `@tom/@vel` é ajuste do Kokoro. Em id `eleven/...` com ajuste, a síntese falha com
  erro claro, em vez de ignorar o ajuste em silêncio.
- O ElevenLabs devolve MP3/PCM; o adaptador grava num temporário e o ffmpeg do app
  normaliza para WAV mono 16 bits/24 kHz. Sem ffmpeg, a síntese de nuvem falha com
  sugestão de instalação.
- Timeout de 5 min e `AbortSignal` como no Kokoro. Falha não cai para Kokoro no áudio
  final: o job fica em erro e preserva o `audio.wav` anterior. Fallback silencioso
  trocaria o timbre que o público conhece.
- **Descartado:** pedir PCM pronto ao ElevenLabs e confiar no formato; a normalização
  com o ffmpeg já existe no app e vale para qualquer resposta.

**D4 · Prévia com texto e arquivo único.**
- `POST /api/vozes/previa` aceita `{ voz, texto? }`; `texto` de 1 a 300 caracteres,
  com a frase padrão quando ausente.
- Cada pedido grava `previa_<uuid>.wav` em `<workspace>/.tmp/previas/` e apaga o
  arquivo ao terminar a resposta. Uma varredura remove arquivos com mais de 1 h.
- O cache do frontend passa a ser por `voz|texto`; sem isso, o teste cego tocaria a
  frase errada.
- **Descartado:** devolver o áudio em memória; o `sendFile` atual e o player do
  navegador já funcionam com arquivo temporário.

**D5 · Teste cego em modal.**
- Botão "Testar vozes" na configuração de voz e no card do personagem.
- O modal pede o papel (narrador ou personagem), a frase (padrão de ~120 caracteres,
  editável até 300) e monta 4 candidatos: 2 Kokoro (original + derivada) e 2
  ElevenLabs (conta/biblioteca), filtrados por gênero, faixa e idioma.
- O custo das prévias pagas aparece antes de gerar. Os players são A/B/C/D, sem nome
  nem provedor, até "Revelar". A escolha é salva pelas rotas existentes; fechar sem
  salvar não altera nada.
- Com um provedor indisponível, o modal avisa e oferece 4 candidatos do provedor
  disponível; o teste comparativo só acontece com os dois.
- **Descartado:** rota nova de teste cego; a prévia com texto e as rotas de salvamento
  existentes bastam.

**D6 · Consumo e custo.**
- Migration 032 cria `consumo_voz` (`projeto_id`, `ordem`, `provedor`, `modelo`,
  `caracteres`, `creditos`, `criado_em`). Uma linha por síntese concluída; Kokoro
  entra com 0 crédito para os caracteres aparecerem no total.
- `GET /api/projetos/:id/voz/custo?mes=YYYY-MM` devolve o previsto (soma dos caracteres
  do roteiro atual por provedor) e o realizado no mês, com créditos, reais e restante
  da cota. A cota, o preço e o câmbio vêm da configuração (`ELEVENLABS_*`), nunca
  fixos no código.
- Alerta visual em 80% da cota. O lote `POST /api/voz/:id` com qualquer cena paga
  exige `confirmar_custo: true`; sem isso, 422 com o resumo e nenhum job. A cena
  avulsa (interativa) é permitida, mas a tela mostra o custo antes.
- **Descartado:** confiar só na estimativa do roteiro; regeração e retries não
  apareceriam. O ledger é a fonte do realizado.

**D7 · Elenco e provedor fixo.**
- Migration 031 acrescenta `projetos.provedor_elenco` (`local` padrão, `nuvem` opção).
- O mesmo dono (narrador ou personagem) usa o mesmo provedor em todas as cenas e
  episódios. Trocar o provedor de um dono com áudio mostra o aviso de continuidade e
  invalida só as cenas dele.
- O narrador de projeto novo continua `kokoro/pf_dora` até o teste cego salvar outra
  voz. O padrão do banco não muda nesta change.
- **Descartado:** trocar provedor automaticamente por disponibilidade ou custo; isso
  quebraria a voz que o público já associa ao personagem.

**D8 · Chave e segurança.**
- `ELEVENLABS_API_KEY` no ambiente; `config.ts` expõe só um booleano de
  disponibilidade. A chave nunca vai para resposta, log, erro ou frontend.
- Sem chave, o adaptador fica indisponível e o catálogo avisa; o app continua com
  Kokoro.
- **Fora do escopo:** gravar a chave no banco ou numa tela; isso pede um cofre local e
  fica para outra change.

## Risks / Trade-offs

- **Qualidade em pt-BR:** a biblioteca do ElevenLabs varia; o teste cego existe para
  decidir por papel, não por impulso.
- **Latência e limites:** a nuvem pode demorar ou limitar requisições; o job já tem
  timeout, cancelamento e status por cena.
- **Custo estimado x realizado:** o câmbio e o preço mudam; o cartão mostra estimativa
  e o ledger mostra o que foi realmente enviado.
- **Assinaturas antigas:** a regra de `id_para_assinatura` precisa de teste de
  regressão; sem ela, o prefixo invalida todas as cenas.
- **Dependência do ffmpeg:** sem ele, só o Kokoro funciona; a mensagem precisa ser
  clara.
- **Voz misturada:** o `/` resolve a ambiguidade, mas o parser precisa ser testado com
  id misturado, ajuste e legado juntos.
