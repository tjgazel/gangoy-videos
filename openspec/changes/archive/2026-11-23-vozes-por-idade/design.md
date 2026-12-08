# Design

## Context

- **Catálogo:** `listar_vozes` (`servico_tts.ts`) junta as vozes do motor (`.bin` em `ferramentas/kokoro/pesos/voices`) com `VOZES_DERIVADAS` (`vozes_derivadas.ts`), que só entram se `componentes_da_voz` estão todos no motor. O gênero vem do 2º caractere do id (`genero_da_voz`); a origem é calculada só no frontend (`ordem_vozes.ts`).
- **Síntese:** `tts_real` chama o Python (`ferramentas/tts/sintetizar.py`) com o id cru; misturas são média ponderada dos `.bin`. Não há pós-processamento. O job grava `audio.tmp.wav` e renomeia para `audio.wav`. A prévia usa o mesmo `sintetizar`.
- **Rodízio:** `escolher_voz` (`voz.ts`) filtra ids com prefixo `p`, depois pelo gênero, tira o narrador e devolve `candidatos[k % n]`; `gravar_cast` (`enredo.ts`) o chama para quem está sem voz.
- **Assinatura da voz:** hash do texto falado e do id da voz; um sufixo no id já a muda.
- **ffmpeg do app:** `ferramentas/ffmpeg/bin/ffmpeg.exe` tem o filtro `rubberband` (tom e velocidade sem mudar o outro), conferido com uma amostra da cena 3 do Léo.

## Decisions

**D1 · Ajuste como sufixo do id.**
- Formato: `<voz base>[@tom<+|-><n>][@vel<x>]`, ex. `pm_alex@tom+3`, `pf_dora@tom-2@vel0.92`. Tom de −6 a +6 semitons; velocidade de 0.8 a 1.2.
- Uma função pura `separar_ajuste(id)` devolve `{ base, tom, vel }` ou erro de faixa. `componentes_da_voz`, `genero_da_voz` e `escolher_voz` usam a `base`.
- **Descartado:** colunas novas de tom na ficha, porque o id já viaja por personagem, narrador, cena, prévia e assinatura.

**D2 · ffmpeg depois do Kokoro, em `sintetizar`.**
- `sintetizar` separa o ajuste, chama o TTS com a base num arquivo temporário e, havendo ajuste, roda `rubberband=pitch=2^(tom/12):tempo=vel` para a saída final (WAV 24 kHz mono 16 bits). Assim a cena e a prévia herdam o ajuste.
- O ffmpeg entra como dependência injetável (como no `job_exportar`); sem ffmpeg, a síntese com ajuste falha com erro e sugestão, e a voz sem ajuste continua funcionando.
- **Revisto na verificação (o usuário ouviu 5 métodos e escolheu o E):** o `rubberband` soou robótico. O método final pede ao Kokoro a velocidade `vel / 2^(tom/12)` e o ffmpeg só reamostra (`asetrate=24000·2^(tom/12),aresample=24000`), que sobe o tom e devolve a velocidade pedida sem nenhum filtro de esticar o tempo.
- **Descartados:** `rubberband` (robótico), `rubberband` em modo suave, formantes preservados e `asetrate` + `atempo`.

**D3 · Catálogo com faixa etária.** `VOZES_DERIVADAS` ganha `faixa_etaria` (padrão `adulto`) e seis entradas, que exigem só a voz base:

| id | nome | faixa |
|---|---|---|
| `pf_dora@tom+5` | Menina 6 anos | criança |
| `pf_dora@tom+3` | Menina 12 anos | criança |
| `pm_alex@tom+5` | Menino 6 anos | criança |
| `pm_alex@tom+3` | Menino 12 anos | criança |
| `pf_dora@tom-2@vel0.92` | Vovó | idoso |
| `pm_alex@tom-2@vel0.92` | Vovô | idoso |

`GET /api/vozes` devolve `faixa_etaria` em todas (motor = `adulto`). Os tons da menina podem ser ajustados na verificação na tela.

**D4 · Faixa etária na ficha.**
- Migration 030: `ALTER TABLE personagens ADD COLUMN faixa_etaria TEXT CHECK (faixa_etaria IN ('crianca','adulto','idoso'))`, nula.
- As regras de elenco (plano, lote, bloco e a primeira fase) pedem `faixa_etaria` junto do gênero; os esquemas zod aceitam o campo opcional. `gravar_cast` grava a faixa só ao criar (sync só acrescenta).
- Criação e edição pela API aceitam a faixa; editar não troca a voz.

**D5 · Rodízio por gênero e faixa.** `escolher_voz` recebe a faixa (nula = adulto): candidatos do gênero e da faixa; sem nenhum, os adultos do gênero; o resto da regra (narrador, `k mod n`, banco inteiro) fica igual. Vozes de criança e de idoso nunca entram nos candidatos de um adulto.

**D6 · Tela.**
- `card_personagem.vue`: seletor "Faixa etária" (Criança, Adulto, Idoso) só para tipo `personagem`, enviado na edição.
- `seletor_voz.vue`/`ordem_vozes.ts`: recebe a faixa do personagem, ordena primeiro gênero + faixa e mostra um chip "Criança" ou "Idoso" nas vozes dessas faixas.

## Risks / Trade-offs

- **Som de "esquilo":** +5 semitons na Dora pode ficar artificial; a verificação na tela ajusta o tom das entradas antes de arquivar.
- **Tempo de síntese:** um passo de ffmpeg por cena (fração de segundo para falas curtas).
- **Personagens existentes:** ficam sem faixa (adultos) e com a voz que têm; no Léo, marcar "Criança" e trocar a voz é ação do usuário.
