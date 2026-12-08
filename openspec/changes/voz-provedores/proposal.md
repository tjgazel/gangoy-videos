# Proposal

## Why

Hoje o app só fala pelo Kokoro local. Em pt-BR o Kokoro tem três vozes adultas
(`pf_dora`, `pm_alex`, `pf_santa`) e as derivadas por tom; isso basta para rascunho,
mas não para a marca de um canal faceless, em que a voz é o que o ouvinte reconhece.
O usuário já tem chave do ElevenLabs e quer comparar as duas opções antes de decidir,
sem comprometer o orçamento nem trocar o timbre de um personagem no meio da série.
O código atual também assume Kokoro em pontos espalhados (gênero pela 2ª letra, ids
com prefixo `p`, ajuste `@tom`, prévia num arquivo fixo), então uma mistura improvisada
quebraria continuidade, cache e assinaturas de cena.

## What Changes

- **Catálogo unificado de vozes**, com id qualificado por provedor
  (`kokoro/pf_dora`, `eleven/<voice_id>`), metadados (idioma, gênero, faixa, origem),
  disponibilidade e custo por caractere. Ids antigos continuam válidos como Kokoro.
- **Roteador de síntese**: o id decide o adaptador (Kokoro local ou ElevenLabs HTTP);
  o áudio sai normalizado em WAV mono 16 bits/24 kHz e a falha de um provedor não troca
  o timbre em silêncio.
- **Provedor fixo por personagem/papel**, com aviso de continuidade e invalidação das
  cenas quando o provedor muda. O narrador continua em Kokoro até o teste cego aprovar
  outra voz.
- **Teste cego de vozes** na interface: 4 candidatos (2 Kokoro + 2 ElevenLabs), players
  A/B/C/D sem nomes, revelação e salvamento pelas rotas atuais.
- **Prévia com texto opcional** e arquivo temporário único, para as quatro prévias do
  teste não se sobrescreverem.
- **Custo visível**: cartão com caracteres por provedor, créditos, reais e restante do
  plano; alerta em 80%; lote com voz paga só depois de confirmação explícita.
- **Elenco automático** continua local por padrão; pode escolher ElevenLabs só com
  opção explícita do projeto e confirmação de custo antes de sintetizar.

## Capabilities

### New Capabilities
- Nenhuma.

### Modified Capabilities
- `voz-tts`: catálogo unificado, ids qualificados, roteador, ElevenLabs, normalização
  de áudio, prévia com texto e consumo.
- `personagens`: voz automática com provedor e confirmação de custo.
- `telas-projeto`: chips de provedor/origem, teste cego, cache por voz+texto e cartão
  de custo.

## Impact

- **Backend:** `servico_tts.ts`, `voz.ts`, `job_sintetizar_voz.ts`,
  `assinatura_cena.ts`, `rotas/voz.ts`, `enredo.ts`, `config.ts`, novo adaptador
  ElevenLabs, migration 031 (opção de elenco) e 032 (consumo).
- **Frontend:** `api.ts`, `seletor_voz.vue`, `ordem_vozes.ts`, `previa_voz.ts`,
  `voz_config.vue`, `card_personagem.vue`, `editar_episodio.vue`, novo modal de teste
  cego e cartão de custo.
- **Compatibilidade:** ids antigos e assinaturas de voz existentes continuam válidos;
  só a troca real de provedor invalida cenas.
- **Fora do escopo:**
  - clonagem de voz, outros provedores (Azure, Google) e voz em outros idiomas;
  - decidir a política final de mescla (o teste cego decide);
  - assinatura do ElevenLabs, publicação no YouTube, radar de tendências e edição de
    vídeo;
  - tela para gravar a chave; nesta change, `ELEVENLABS_API_KEY` vem do ambiente.
