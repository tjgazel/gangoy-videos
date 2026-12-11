# Design

## Context

Conferido no código:
- `job_estudar_video.ts` transcreve com `transcrever_segmentos` (`{ texto, idioma, segmentos }`) e grava a `FichaVideo` (JSON em `referencias_videos.ficha`); do áudio guarda só `palavras_por_minuto`, `idioma`, `lufs`, silêncio e trilha. Vídeo e áudio vivem em `referencias/<id>/tmp/<video>` e são apagados no `finally`. Vídeo com ficha não é estudado de novo.
- `job_resumir_canal.ts` calcula as médias sem IA e pede o resto ao modelo; a `FichaCanal` é JSON em `referencias.ficha_canal`.
- As referências de uma série saem de `canal_referencias` (canal da série) e de `formatos.referencias_ids` (formato de origem): `ids_das_referencias` em `backend/pacote/exemplos_referencias.ts`, hoje privada.
- Da vozes-automaticas: `moldura` e `ajustar_altura` (`descrever_voz.ts`), `buscar_variacao_voz` (8 sementes, ajuste por altura, usa `LIMITES_CHECAGEM_VOZ.faixas_f0` em `sentido_da_falha`), `checar_audio` e `avaliar_semelhanca` (`checagem_voz.ts`, cosseno com z-score das vozes padrão do idioma e gênero), `medidor_voz.ts` + `medir_voz.py` (F0 mediana e 38 números de MFCC), `criar_desenhada` com `projeto_id`, `NOMES_VOZ` no `agendador_gpu.ts`, `use_jobs_de.ts` no front.
- O motor recebe `{ texto, descricao, semente, saida }`: voz desenhada não tem arquivo de áudio.
- O modelo do sistema (Ollama) vê imagem, mas não ouve áudio: nada sobre a voz pode vir dele, só sobre o texto.
- A troca de `voz_narrador` já deixa as cenas narradas desatualizadas (a assinatura da cena inclui a voz).

## Goals / Non-Goals

**Goals:** garantia estrutural de que não há clonagem (o áudio da referência nunca chega ao motor e não fica em disco); decisões em TypeScript puro, testáveis com medidas falsas; uma checagem só (a da vozes-automaticas, com dois parâmetros a mais); sem migração, sem pasta nova, sem download.

**Non-Goals:** separar voz e música da referência; item novo na checagem (ritmo, sotaque); voz do canal como entidade própria no banco.

## Decisions

**D1. O perfil vai dentro das fichas (JSON), com contrato em `compartilhado/contratos/narrador.ts`.**
```ts
type SotaqueNarrador = 'brasileiro' | 'europeu' | 'americano' | 'britanico'
interface PerfilNarrador {           // FichaVideo.narrador: PerfilNarrador | null
  genero: 'masculino' | 'feminino' | null   // medido pela altura
  faixa_etaria: 'adulto'                    // presumida (D3)
  altura_hz: number | null; variacao_st: number | null; ppm_fala: number | null
  tom: string                               // pt-BR, do modelo
  sotaque: SotaqueNarrador | null           // presumido pelo idioma
  timbre: number[] | null                   // 38 números (MFCC), só para evitar
  trechos: number
}
type PerfilNarradorCanal = Omit<PerfilNarrador, 'timbre' | 'trechos'> & { videos: number }  // FichaCanal.narrador
```
`LIMITES_NARRADOR` (mesmo arquivo) guarda trechos (5 de 10 s, mínimo 2), limiares do gênero (155 e 175 Hz), dispersão máxima entre trechos (25%), alvo de altura (3 semitons) e os cortes de ritmo e entonação da descrição. Ficha sem o campo `narrador` (as de hoje) é lida como nula.
- Descartado: colunas novas (as fichas já são JSON e ninguém consulta por esses campos); pedir o perfil ao modelo (ele não ouve).

**D2. Medição em trechos de fala, com o medidor que já existe.** `backend/referencias/medir_narrador.ts`: escolhe até 5 trechos de 10 s dentro dos segmentos da transcrição (os mais longos, um por quinto do vídeo), extrai cada um com o ffmpeg para WAV 16 kHz mono em `tmp/<video>/narrador/` e chama `medidor.medir` em cada um. Resumo puro: altura = mediana das medianas; timbre = média dos MFCC; se `(máx − mín) / mediana` passa de 25% ou sobram menos de 2 trechos medidos, altura, gênero e timbre ficam nulos. `medir_voz.py` passa a devolver também `f0_variacao_st` (intervalo interquartil do F0 em semitons; campo opcional no `validar_medidas`). `ppm_fala` sai da transcrição (palavras ÷ tempo dos segmentos) e não depende do medidor.
- Descartado: medir o vídeo inteiro (minutos de pyin na CPU, e mistura abertura, música e convidados); script Python novo (o medidor já serve); separar voz e música (não há separador instalado; ver Risks).

**D3. Gênero pela altura; idade presumida; tom pelo texto.** Gênero: abaixo de 155 Hz masculino, de 175 a 280 Hz feminino, senão indefinido (o usuário escolhe no diálogo). Idade: sempre `adulto`, exibida como "presumida" e corrigível no diálogo; não há como medi-la sem modelo novo (Open Question 5). Tom: campo `tom_narrador` a mais no pedido que o estudo já faz ao modelo, que recebe a transcrição e as medidas (altura, variação, ritmo) e escreve até 120 caracteres em pt-BR.
- Descartado: chamada separada ao modelo (custo sem ganho); idade por regra de F0 (as faixas de criança e de mulher adulta se cruzam).

**D4. Perfil do canal sem IA, numa função só.** `backend/referencias/perfil_narrador.ts` → `resumir_narrador(fichas)`: gênero da maioria, mediana da altura dos vídeos desse gênero, médias de variação e ritmo, tom e sotaque mais frequentes. Usada pelo `resumir_canal` (grava `FichaCanal.narrador`) e pela voz (referência sem ficha do canal usa as fichas dos vídeos).

**D5. Não clonar é garantido pela estrutura; a semelhança é só uma trava a mais.** (a) O job `criar_voz_narrador` só chama o motor com `descricao` e `semente`, e salva com `criar_desenhada`; (b) os trechos de áudio são apagados com a pasta temporária; (c) do narrador ficam texto e números (38 estatísticas de MFCC não reconstroem uma voz). Em cima disso, os timbres de todos os vídeos de todas as referências da série entram como **timbres a evitar**: variação com semelhança ≥ 0,70 com algum deles é reprovada na busca. Avaliação pedida: vale exigir, porque custa zero (medidas já gravadas, mesma função `avaliar_semelhanca`) e reprova o caso grosseiro; mas não prova diferença, porque o MFCC é grosseiro e a referência tem música e outro microfone. Por isso o requisito de "nunca clonada" está no teste do motor, e não nesse limite.
- Descartado: não guardar o timbre (perde a trava; Open Question 4); só alertar sem reprovar (o usuário não tem como julgar pelo número).

**D6. Checagem: dois parâmetros no pedido, nenhum item novo.** `PedidoChecagem` ganha `faixa_f0?: FaixaF0` (altura alvo, substitui a faixa do gênero) e `evitar?: VozDeReferencia[]` (somados às vozes da série em `semelhanca_do_pedido`). `faixa_alvo(altura_hz, genero, faixa)` (pura, no contrato): `altura × 2^(±3/12)` cruzada com a faixa do gênero; sem altura ou sem cruzamento, a faixa do gênero. `buscar_variacao_voz` repassa os dois, usa a faixa do pedido em `sentido_da_falha` e troca `personagem_id` por `chave_semente`. A chave do narrador é `narrador:<projeto_id>:<n>`, com `n` = vozes de narrador já criadas na série, para um novo pedido dar vozes novas.
- Descartado: segunda função de checagem para o narrador (regra do usuário: uma checagem só).

**D7. Descrição: moldura com sotaque, traços medidos no código, traços de tom pelo modelo.** `moldura(genero, faixa, idioma, sotaque?)` ganha o sotaque (`Brazilian`, `European Portuguese`, `American`, `British`). `backend/voz/descrever_voz_narrador.ts`: moldura + "narrator" + traços das medidas (terço inferior da faixa do gênero → "deep, low-pitched voice"; terço superior → "bright, higher-pitched voice"; `ppm_fala` < 140 → "slow, measured pace"; > 175 → "fast, energetic pace"; `variacao_st` baixa → "calm, steady intonation"; alta → "expressive, dynamic intonation") + 2 a 4 traços em inglês que o modelo tira do `tom` (sem citar gênero, idade, sotaque, altura nem ritmo). Corte em 30 palavras, com os traços medidos antes dos do modelo. Sotaque do perfil só vale se o idioma da referência é o do canal.
- Descartado: copiar o `tom` em português para a descrição (o motor é descrito em inglês); o modelo escrever tudo (D7 da vozes-automaticas).

**D8. Job, rotas e voz da série.** `backend/voz/job_criar_voz_narrador.ts` (em `NOMES_VOZ`, `referencia: 'voz_narrador:<projeto_id>'`, prioridade `interativo`) e `backend/voz/rotas_voz_narrador.ts` (GET dos perfis, POST do job, POST da cópia). `backend/voz/perfil_narrador_serie.ts` monta perfis e timbres a evitar a partir de `ids_das_referencias` (passa a ser exportada). A voz é salva com `projeto_id` (regra D8 da vozes-automaticas: invisível nas outras séries). Pela decisão do usuário de 2026-12-11 (change apagar-serie), apagar a série nunca apaga a voz: ela fica sem dono e passa a servir às séries do idioma dela; voz só sai pelo "Gerenciar vozes", e não sai enquanto alguma série a usa. Uma voz de narrador que ficou sem dono deixa de ser "narrador de outra série do canal" e some da lista de cópia, mas continua escolhível no seletor das séries do idioma. Para a segunda série do canal, a cópia cria outra voz desenhada com a mesma descrição e semente (e as mesmas medidas): voz idêntica, sem GPU e sem coluna nova.
- Descartado: coluna `canal_id` em `vozes_locais` (Open Question 1); voz geral (seria atribuída a personagens de outras séries pela escolha automática).

**D9. "Estudar de novo".** `refazer: true` no `POST /api/referencias/:id/estudar` enfileira todos os selecionados; o job já regrava a ficha e o `resumir_canal` já refaz a do canal. É o caminho para as referências já estudadas ganharem o perfil, sem código de migração.

**D10. Sotaque: não medido nesta change; segue pendente.** Investigado sem baixar nada:
- O faster-whisper instalado (1.2.1, modelo `small`) expõe em `TranscriptionInfo` só `language`, `language_probability` e `all_language_probs`: idioma, sem dialeto nem sotaque.
- Em `ferramentas/voz_local/site` não há `speechbrain` nem `transformers`, e em `ferramentas/voz_local/` só existem os modelos do VoxCPM2 e do whisper. O `funasr` está instalado, mas não traz modelo de sotaque.
- `librosa` e `sklearn` não bastam: um classificador próprio pediria dados rotulados e treino.
- Pistas do texto (grafia britânica na transcrição, vocabulário) são fracas demais para alertar.
Decisão: o sotaque fica **declarado**, não medido: presumido pelo idioma no estudo, corrigível no diálogo, e entra na moldura. A checagem não ganha item de sotaque nem alerta (não há medida para alertar). Medir exige baixar um classificador (Open Question 6); decidido: não agora. A pendência do roteiro continua, com o texto atualizado no arquivamento ("o sotaque do narrador é declarado e vai na descrição; segue sem medida").

**D11. Calibração com o motor real (tarefa 6.1).** Estudar de novo dois canais reais (um `pt` com trilha, um `en`), conferir gênero e altura contra o ouvido, gerar a voz de cada um e registrar aqui: tentativas até aprovar, altura e semelhança com a referência. Limiares de `LIMITES_NARRADOR` são ajustados ali, com os testes.
Resultado da calibração (2026-12-11, só `pt`, por decisão do usuário; o `en` e o sotaque `britanico`/`europeu` ficam sem conferência de ouvido):
- Canal "Amazônia Indecifrável" (documentário com trilha o tempo todo, LUFS −20), estudado de novo: 5 vídeos; 4 com narrador medido (5 trechos cada), o trailer de 28 s sem. Por vídeo: masculino, 106,3 / 112,6 / 117,3 Hz, entonação 4,9 / 5,5 / 6,6 st, 123–126 ppm. Perfil do canal: masculino, adulto, 109,8 Hz, 5,9 st, 122,6 ppm, sotaque brasileiro (presumido). Gênero e altura coerentes com a ficha descrita ("voz masculina grave, ~110–120 Hz").
- Voz gerada pela tela: aprovada na 5ª tentativa (as 4 primeiras reprovadas na checagem); altura 110,7 Hz (alvo 109,8 Hz ± 3 semitons), entonação 3,4 st, semelhança com os timbres das referências 0,41 / 0,41 / 0,43 / 0,52 (limite 0,70). Os 3 semitons da altura alvo bastaram.
- Ajuste: `LIMITES_NARRADOR.entonacao` provisório (2,5 e 5 st) chamava de "Expressiva" a narração calma de documentário (4,9–6,6 st); passa a calma < 4, moderada 4–7,5, expressiva > 7,5. O `tom` do LLM saía cortado no meio da frase e com números de um vídeo só; passa a ser só palavras, cortado em limite de frase.

## Risks / Trade-offs

- [Música e efeitos da referência sujam F0 e MFCC] → só trechos de fala, mediana entre trechos, descarte por dispersão; valor indefinido vira "não medido" e o usuário escolhe. A trava de semelhança fica mais fraca com música (D5).
- [Gênero errado em voz na zona de 155 a 175 Hz ou com dois locutores] → indefinido, e "Gerar" exige a escolha.
- [Altura alvo estreita demais: nenhuma variação aprovada] → ajuste da descrição depois de 4 falhas no mesmo sentido; 3 semitons calibrados em D11.
- [VoxCPM2 pode não obedecer "British" ou "European Portuguese"] → sem medida; conferido de ouvido na verificação na tela e registrado em D11.
- [Trocar o narrador deixa cenas desatualizadas] → o diálogo avisa antes; é o mesmo efeito da troca manual.
- [Fichas atuais sem perfil] → "Estudar de novo" (baixa os vídeos outra vez).
- [Guardar medidas do timbre de terceiros] → são 38 números por vídeo, apagados com a referência; ver Open Question 4.

## Migration Plan

Sem migração: campos novos em JSON, lidos como nulos quando ausentes. Reverter é voltar a versão; os campos a mais são ignorados e as vozes criadas continuam como vozes da série.

## Open Questions

Todas decididas pelo usuário em 2026-12-11 (recomendações aceitas); as tarefas já seguem estas respostas.

1. **De quem é a voz do narrador gerada?** Decidido: (a) da série, com "Usar nesta série" para copiar a mesma voz para outra série do canal. Ao apagar a série, a voz fica sem dono, nunca é apagada (D8).
2. **Ao terminar o job, o narrador troca sozinho?** Decidido: (a) sim, com aviso no diálogo quando já há áudio narrado.
3. **Gerar sem clique ao criar a série?** Decidido: (a) não, só pelo botão.
4. **Reprovar a variação parecida com o narrador da referência e guardar as medidas do timbre dele?** Decidido: (a) sim, reprova a partir de 0,70 e guarda os 38 números do MFCC por vídeo.
5. **Baixar um modelo local de idade e gênero pela voz?** Decidido: (a) não; gênero pela altura, idade presumida adulta, corrigível no diálogo.
6. **Baixar um classificador de sotaque para medir `en` americano × britânico?** Decidido: (a) não agora; a pendência segue, com o sotaque declarado.
7. **Sotaques oferecidos no diálogo:** decidido: `pt` brasileiro e europeu; `en` americano e britânico. Outros entram depois, se o motor os obedecer (D11).
