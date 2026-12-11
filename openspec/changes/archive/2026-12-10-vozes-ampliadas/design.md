## Context

Conferido no código:
- `compartilhado/contratos/vozes_padrao.ts`: 14 vozes desenhadas (descrição e semente), id `padrao-<chave>`; a ordem da lista é a do seletor e a da escolha automática.
- `ferramentas/tts/voxcpm_motor.py:68-83`: a voz desenhada vira `(descrição)texto` em `tts.generate`; a clonada passa `prompt_wav_path` e `prompt_text`. Não há parâmetro de idioma nem de sotaque: o idioma falado vem do texto. Que a palavra "Brazilian" na descrição pese no sotaque em inglês é a hipótese do roteiro, a conferir de ouvido.
- `backend/voz/vozes_locais.ts`: semear não gera áudio; guarda as chaves semeadas em `config` e só cadastra chaves novas. A clonada do usuário guarda a referência em `<workspace>/vozes/<id>.wav`, e o banco exige `autorizacao_em` para `tipo = 'clonada'`.
- `backend/voz/voz.ts` (`escolher_voz`): primeira voz livre do mesmo gênero e faixa; sem candidata, `null`. Usada em `enredo.ts` (`gravar_cast`), `ajustar_vozes_exclusivas.ts` e `migrar_vozes_antigas.ts`.
- `backend/voz/palavras_cena.ts` (`idioma_do_projeto`): já lê o idioma do canal da série (`pt` sem canal).
- `backend/personagens/personagens.ts`: a troca manual só valida a exclusividade quando a voz muda.
- A prévia é uma síntese sob demanda, apagada ao fim da resposta; nada é gerado ao semear.

## Goals / Non-Goals

**Goals:** elenco maior sem personagem sem voz; conjunto `en`; vozes clonadas de fonte livre no pacote, com a licença registrada e visível.

**Non-Goals:** os do "Fora do escopo" do proposal.

## Decisions

**D1. Quatro vozes por gênero e faixa, por idioma; dois narradores por idioma (52 no total).**
Quatro cobre até 4 personagens do mesmo gênero e faixa por série (8 adultos), acima do elenco comum das séries de ficção; o reaproveitamento (D8) cobre o resto. Cada voz a mais custa curadoria de ouvido, e descrições da mesma combinação tendem a soar parecidas.
- Descartado: 6 ou mais por combinação (curadoria dobrada, ganho raro); número maior só para adultos (regra desigual para lista, teste e tela, sem dado de uso que a justifique).

**D2. Fonte das vozes novas: Kokoro-82M clonado para adultos e narradores `en`; desenhadas no resto.**
Decisão do usuário: nenhuma voz que exija crédito e nenhum locutor real. Fontes aceitas: Kokoro-82M para clonar e vozes desenhadas no VoxCPM2. Amostra = áudio gerado pelo Kokoro-82M (Apache-2.0, `https://huggingface.co/hexgrad/Kokoro-82M`, sintético) + a transcrição do texto falado. Composição recomendada (10 clonadas, 28 desenhadas novas; a escuta pode trocar clonada por desenhada):

| Conjunto | Clonadas do Kokoro | Desenhadas novas |
|---|---|---|
| `pt` adulto | `adulto_f3` ← `pf_dora`, `adulto_m3` ← `pm_alex`, `adulto_m4` ← `pm_santa` | `adulto_f4` |
| `pt` criança e idoso | nenhuma | 2 por combinação (8) |
| `pt` narrador | nenhuma: `narrador_m` e `narrador_f` atuais ficam | nenhuma |
| `en` adulto | `en_adulto_f1..f3` ← `af_bella`, `bf_emma`, `af_nicole`; `en_adulto_m1..m2` ← `am_michael`, `am_fenrir` | `en_adulto_f4`, `en_adulto_m3`, `en_adulto_m4` |
| `en` criança e idoso | nenhuma | 4 por combinação (16) |
| `en` narrador | `en_narrador_f` ← `af_heart`, `en_narrador_m` ← `bm_george` | nenhuma |

A mesma voz do Kokoro nunca serve a duas vozes padrão (narrador e personagem com o mesmo timbre). Crianças nunca são clonadas; idosos ficam desenhados porque nenhuma fonte tem idade confiável.
- Descartado: gravações de pessoa real em CC BY 4.0 (Hi-Fi TTS, LibriTTS, CML-TTS, MLS): crédito obrigatório e risco de direito de voz e LGPD ao clonar locutor real. Common Voice (os termos pedem não identificar falantes), VCTK e Piper (licença não confirmada para este uso), qualquer NC.
- Descartado: clonar a voz dos canais de referência. O áudio é de terceiros, muitas vezes saída de TTS pago cujos termos proíbem clonar, ou de narrador real; baixar o áudio do YouTube viola os termos da plataforma; e o resultado soaria como imitação do canal.
- Descartado: só vozes desenhadas (timbres parecidos dentro da combinação).

**D3. Amostras e ficha em `banco/vozes_padrao/`, levadas por `extraResources`.**
`banco/vozes_padrao/amostras/<chave>.wav` (WAV mono 16 bits, 24 kHz, 8 a 15 s) e `banco/vozes_padrao/fontes.json`, uma ficha por chave: `fonte`, `licenca`, `link`, `voz_origem` (ex.: `pf_dora`), `transcricao` e `sha256` do WAV. O backend acha a pasta por `dir_vozes_padrao` na config (`GANGOY_DIR_VOZES_PADRAO` no app empacotado, como as migrations). `banco/` já é a pasta dos dados que o app instala; subpasta de `banco/` não é coberta pela spec `estrutura-codigo`, então não há delta dela.
- Descartado: `ferramentas/` (ignorada pelo git, exceto `tts`), pasta nova na raiz, áudio dentro do bundle do backend.
- As amostras são geradas uma vez, fora do app, por instrução manual (tarefa 5.1): o Kokoro não é dependência do app nem do repositório, e pasta `scripts/` na raiz quebraria a spec de estrutura. A ficha guarda o que é preciso para refazer (voz e texto).
- Um teste recusa: chave clonada sem WAV ou sem ficha, WAV fora de 5 a 30 s, `sha256` diferente, fonte diferente de "Kokoro-82M" ou licença diferente de "Apache-2.0". Assim outra fonte só entra com uma change que reveja esta decisão.

**D4. Contrato da lista: idioma, papel e tipo por voz.**
`VozPadrao` ganha `idioma: 'pt' | 'en'`, `papel: 'personagem' | 'narrador'` e `tipo: 'desenhada' | 'clonada'` (desenhada traz `descricao` e `semente`; clonada traz só `semente`, e o resto vem da ficha). As chaves `pt` não mudam (ids das séries existentes continuam válidos); as `en` levam o prefixo `en_` (`padrao-en_adulto_m1`). `ChaveVozPadrao` deixa de ser união escrita à mão e vira `string`. `e_narrador_padrao` consulta o papel na lista, e `VOZ_NARRADOR_PADRAO` vira `voz_narrador_padrao(idioma)`. Ordem: `pt` (criança, adulto, idoso, narrador) e depois `en`, com as 14 atuais nas mesmas posições relativas.
- Descartado: dois arquivos de lista, um por idioma (dobra os helpers; o front precisa de uma ordem só).

**D5. Migration 005: `idioma`, `fonte`, `licenca` e `link_fonte` em `vozes_locais`.**
`ALTER TABLE ... ADD COLUMN`, todas nulas; `idioma` com `CHECK` (`pt`, `en` ou nulo). A migration grava `idioma = 'pt'` nas linhas `padrao-%` existentes. Voz do usuário fica com `idioma` nulo e vale para os dois conjuntos. A clonada padrão grava `autorizacao_em` com a hora da semeadura: a licença da ficha é a autorização.
- Descartado: derivar idioma e licença da lista a cada leitura (a voz apagada da lista numa versão futura perderia a origem; o elenco lê direto da tabela).

**D6. Semear e restaurar copiam a amostra para o workspace.**
A clonada padrão vira uma clonada comum: `<workspace>/vozes/padrao-<chave>.wav`, com a transcrição da ficha, e a síntese segue o caminho que já existe. Amostra ausente no pacote: a voz não é cadastrada nem marcada como semeada (entra na próxima inicialização) e o backend registra o aviso. Workspace que já semeou as 14 recebe só as 38 novas, pela regra atual de chaves semeadas; voz padrão apagada não volta. Quando a semeadura cadastra alguma voz, o aviso volta a `pendente` mesmo já visto, e o texto perde o número fixo.
- Descartado: ler a amostra direto do pacote na síntese (caminho absoluto muda entre instalação e desenvolvimento; `excluir` apagaria arquivo do pacote).

**D7. O idioma do canal escolhe o conjunto.**
Candidatas do elenco = vozes com o idioma do canal da série ou sem idioma. `vozes_do_elenco` recebe o idioma; `gravar_cast` e o ajuste da inicialização o leem por `idioma_do_projeto`. Série nova sem voz de narrador recebe o narrador padrão feminino do idioma do canal. O seletor mostra as vozes do idioma do canal, as sem idioma e a selecionada. Mudar o idioma do canal depois não troca vozes ("Voz fixa por dono").
- Descartado: idioma na série ou por personagem (o canal já é a fonte do idioma do roteiro e da transcrição).

**D8. Sem voz livre, reaproveitar a menos usada.**
`escolher_voz`: (1) primeira voz livre do gênero, faixa e idioma, na ordem do catálogo, como hoje; (2) sem livre, a candidata com menos personagens no projeto, com empate resolvido pela ordem do catálogo; (3) sem nenhuma candidata (combinação vazia, banco vazio ou personagem sem gênero), sem voz. A voz do narrador do projeto e as vozes padrão de narrador continuam fora nos passos 1 e 2. `vozes_em_uso` passa a contar repetições (lista com duplicatas).
- Descartado: cair em outra faixa ou outro gênero (voz de adulto em criança é pior que voz repetida); sortear (deixa de ser determinístico).

**D9. Exclusividade: vale para a escolha manual; a automática só repete no esgotamento.**
`assegurar_voz_livre` não muda (só valida quando a voz muda, então salvar outros campos de um personagem com voz repetida passa). O cartão do personagem cuja voz outro personagem do projeto também usa mostra o chip "Voz repetida", com o nome do outro e o botão "Criar voz" (o mesmo fluxo do "Sem voz"). Voz repetida não bloqueia áudio nem vídeo.
- Descartado: liberar a repetição no seletor (pergunta 3 do proposal).

**D10. Inicialização: sai o ajuste de exclusividade e sai a troca das vozes antigas.**
`ajustar_vozes_exclusivas.ts` tiraria na inicialização a voz que o D8 acabou de repetir. Entra `preencher_vozes_faltantes.ts`: por projeto, na ordem de criação, só os personagens sem voz recebem uma pelo D8; quem tem voz não é tocado (idempotente). Assim as séries existentes travadas por "sem voz" destravam. `migrar_vozes_antigas.ts` sai com o requisito "Troca das vozes antigas": o banco nasce do `001_esquema.sql`, sem ids Kokoro ou ElevenLabs. Os testes dos dois arquivos saem junto.
- Descartado: manter o ajuste trocando a ordem dos passos (duas regras contrárias no mesmo boot).

**D11. Tela e catálogo.**
O catálogo (`GET /api/vozes`) e a lista de vozes locais passam a trazer `idioma` (`pt`, `en` ou nulo) e, na clonada padrão, `fonte`, `licenca` e `link_fonte`. "Gerenciar vozes" mostra todas as vozes com a etiqueta de idioma ("PT", "EN") e, na clonada padrão, a linha "Origem: <fonte> · <licença>" com o link. A etiqueta "Padrão" continua valendo para desenhadas e clonadas padrão.

**D12. Custo.**
Semear: 38 linhas no banco e 10 cópias de arquivo, sem GPU. Prévia: uma síntese por clique, como hoje. Pacote: cerca de 5 MB. O custo real é a curadoria: gerar as 10 amostras, escolher descrição e semente de 28 vozes desenhadas e ouvir as 38 no Chrome (grupo 5), pelo "Criar voz" do app (prévia e variações), sem página de candidatas nova.

**D13. Voz inspirada numa referência estudada: desenhar, nunca clonar; fica para uma change própria.**
Direção: o app pode desenhar uma voz (descrição e semente do VoxCPM2) a partir do que o estudo descreve do narrador da referência (gênero, idade aparente, tom, ritmo em palavras por minuto, sotaque), sem baixar nem clonar áudio do canal. Conferido no código: a ficha da referência hoje só tem `palavras_por_minuto` medido e textos livres (`compartilhado/contratos/referencias.ts`, `backend/referencias/job_estudar_video.ts`); não há gênero, idade nem sotaque do narrador. Por isso esta change não implementa: a seguinte acrescenta esses campos ao estudo e o botão que preenche a descrição no "Criar voz".
- Descartado: implementar aqui (muda o estudo de referências e o contrato da ficha, outro assunto e outra verificação); clonar o áudio da referência (ver D2).

**Curadoria (5.3): checagem automática em vez de escuta voz a voz.**
As 52 vozes passaram por uma checagem feita com as ferramentas já instaladas: prévia pelo VoxCPM2 com uma frase no idioma da voz; transcrição pelo faster-whisper (idioma detectado igual ao da voz e ao menos 90% do texto reconhecido); altura (F0 mediana, librosa `pyin`) dentro da faixa do gênero e da idade; e semelhança de timbre (MFCC, cosseno) abaixo de 0,70 com as outras do mesmo idioma e gênero. Quem falhou teve a descrição ajustada e a semente trocada até passar:
- Novas: `crianca_m4` e `en_crianca_m4` soavam como homem adulto (a descrição pedia voz "whispery"); `en_crianca_f1` grave para menina; `en_crianca_f3` pouco clara; `en_idoso_f2` quase igual a `en_idoso_f4`; `en_idoso_f3` aguda para idosa.
- Originais (autorizado pelo usuário): `narrador_f` quase igual a `crianca_f1` e aguda (≈300 Hz); `adulto_f1` aguda (287 Hz); `adulto_f2` e `idoso_f1` pouco claras. A descrição de `narrador_f` passou para inglês, sem depender do modelo para traduzir.
- Todas as clonadas do Kokoro passaram sem troca (o D2 segue como estava).
- Resto conhecido: `narrador_m` e `adulto_m1` ficam com semelhança 0,72, perto do limite; a medida por MFCC é grosseira, e o sotaque (americano ou britânico) não é medido.
- A prévia das vozes padrão passou a falar no idioma da voz (`frase_previa`), antes sempre em português.

## Risks / Trade-offs

- [A clonagem de uma amostra do Kokoro soa parecida com outra, ou ruim em `pt`] → a escuta do grupo 5 troca a clonada por desenhada; a contagem por combinação não depende da clonagem.
- [Descrição sem "Brazilian" não muda o sotaque em inglês] → conferido na escuta; se não mudar, o conjunto `en` ainda vale pelas clonadas com amostra em inglês.
- [Voz repetida passa despercebida] → chip no cartão; a repetição só acontece depois de 4 vozes da combinação.
- [Usuário apagou vozes padrão e a combinação fica vazia] → personagem sem voz, com o alerta e o bloqueio que já existem.
- [Lista real só fecha com a curadoria] → os grupos 1 a 4 usam listas injetadas nos testes; o teste da contagem real (5.2) é o último.

## Migration Plan

Migration 005 preserva as vozes e marca as padrão existentes como `pt`. Na primeira inicialização: semeia as 38 novas e dá voz a quem estava sem. Reverter: voltar a versão do app; as colunas novas são nulas e ignoradas pela versão anterior, e as vozes novas aparecem como vozes comuns.

## Open Questions

As quatro do proposal: composição das clonadas, change da voz inspirada na referência, escolha manual de voz repetida e sotaque do conjunto `en`.
