# edicao-cena Specification

## Purpose
Define como o usuário edita uma cena do episódio (texto, campos em português e inglês, reescrita e sugestões da IA), como o sistema percebe que a mídia ficou desatualizada e como gera de novo só o que falta, até a prévia do episódio com legendas.

## Requirements

### Requirement: Edição de cena
`PATCH /api/projetos/:id/cenas/:ordem` SHALL atualizar qualquer subconjunto de `texto_fala` (até 600 caracteres; vazio vira cena sem fala), `falante` (`narrador` ou nome de personagem do projeto), `prompt_visual` e `prompt_visual_pt` (até 400), `prompt_movimento` e `prompt_movimento_pt` (até 200; vazio vira nulo), `descricao` e `duracao_s` (dentro da faixa do projeto) e devolver a cena. Chave desconhecida ou valor inválido SHALL dar 400; projeto ou cena inexistente, 404. A mídia da cena SHALL ficar como está.

#### Scenario: Corrigir a fala (teste automatizado)
- **WHEN** o cliente envia `texto_fala` novo para a cena 3
- **THEN** a resposta e a listagem de cenas trazem o texto novo, e o `audio.wav` da cena continua no disco

#### Scenario: Falante inexistente (teste automatizado)
- **WHEN** o cliente envia `falante` "Zé" num projeto sem esse personagem
- **THEN** a resposta é 400 citando `falante`, e a cena não muda

#### Scenario: Prompt de movimento editado (teste automatizado)
- **WHEN** o cliente envia `prompt_movimento_pt` "a câmera se aproxima devagar" para a cena 2
- **THEN** a resposta e a listagem trazem o texto novo, e o `prompt_movimento` continua como estava

#### Scenario: Duração fora da faixa (teste automatizado)
- **WHEN** o cliente envia `duracao_s: 10` num projeto em `movimento`
- **THEN** a resposta é 400 citando a faixa de 3 a 6; num projeto em `ken_burns`, 10 é aceito

### Requirement: Assinatura e estado desatualizado
Ao concluir, os jobs de voz, imagem e vídeo SHALL gravar na cena a assinatura (hash) das entradas que usaram: voz = texto falado e voz resolvida; imagem = prompt positivo, negativo e seed; vídeo = assinatura da imagem, duração e modo de vídeo. Os estados de voz e de render SHALL trazer `desatualizada: true` quando o arquivo existe e a assinatura atual difere da gravada. Assinatura gravada nula (mídia antiga) SHALL contar como em dia.

#### Scenario: Fala editada desatualiza a voz (teste automatizado)
- **WHEN** a cena 2 tem voz sintetizada e o cliente edita o `texto_fala`
- **THEN** o estado de voz traz a cena 2 com `desatualizada: true`; sintetizar de novo volta a `false`

#### Scenario: Ficha editada desatualiza a imagem (teste automatizado)
- **WHEN** a Lia está presente na cena 4, que tem imagem, e a `descricao_visual` da Lia muda
- **THEN** o estado de render traz a imagem da cena 4 desatualizada, e as cenas sem a Lia não

#### Scenario: Mídia antiga (teste automatizado)
- **WHEN** uma cena tem `audio.wav` e assinatura de voz nula
- **THEN** o estado traz `desatualizada: false`

### Requirement: Reescrita da cena pela IA
`POST /api/projetos/:id/cenas/:ordem/reescrever` com `alvo` (`fala` ou `imagem`) e `instrucao` (1 a 1.000 caracteres) SHALL enfileirar um job Ollama `reescrever_cena`, com referência `cena:<id>:cena_<n>:<alvo>`, e responder 202. O job SHALL gravar uma sugestão sem mudar a cena: para `fala`, o texto novo; para `imagem`, o `prompt_visual` novo e, opcionalmente, a `ficha` proposta de um personagem presente.

#### Scenario: Instrução inválida (teste automatizado)
- **WHEN** o cliente pede a reescrita sem `instrucao` ou com 1.001 caracteres
- **THEN** a resposta é 400, e nenhum job é criado

### Requirement: Sugestão guardada
`GET /api/projetos/:id/cenas/:ordem/sugestao?alvo=` SHALL devolver a última sugestão daquele alvo (404 sem ela), e `DELETE` na mesma rota SHALL descartá-la. Uma ficha proposta SHALL trazer o id do personagem e a `descricao_visual` nova, e só personagens presentes na cena entram.

#### Scenario: Sugestão de fala (teste automatizado)
- **WHEN** o cliente pede `alvo` `fala` com "mais curta" e o Ollama fake devolve um texto
- **THEN** o job conclui, a sugestão traz o texto, e o `texto_fala` da cena não mudou

#### Scenario: Imagem com correção de ficha (teste automatizado)
- **WHEN** o cliente pede `alvo` `imagem` com "a Lia tem cabelo longo" e o Ollama fake devolve o prompt e a ficha da Lia
- **THEN** a sugestão traz o `prompt_visual` novo e `ficha` com o id da Lia e a descrição nova, e a ficha gravada da Lia não mudou

#### Scenario: Ficha de quem não está na cena (teste automatizado)
- **WHEN** o Ollama fake propõe ficha para um personagem ausente da cena
- **THEN** a sugestão vem sem `ficha`

### Requirement: Uso das vozes
`GET /api/projetos/:id/vozes/uso` SHALL devolver, para o narrador e cada personagem que fala, `dono` (`narrador` ou id), `nome`, `voz` atual `episodios_com_audio` (números dos episódios com ao menos uma fala desse dono já sintetizada, em ordem) e `vozes_do_audio` (vozes com que esses áudios foram gerados, gravadas pelo job de voz em `cenas.voz_audio`).

#### Scenario: Voz estabelecida (teste automatizado)
- **WHEN** a Lia fala nos episódios 1 e 2, e só as falas do episódio 1 têm áudio
- **THEN** o item da Lia traz `episodios_com_audio` [1] e `vozes_do_audio` com a voz usada no áudio

### Requirement: Gerar o pendente do episódio
`POST /api/projetos/:id/episodios/:n/midia` SHALL enfileirar, para as cenas do episódio `n`, a voz das falas sem áudio ou desatualizadas e a imagem das cenas sem imagem ou desatualizadas; o vídeo de uma cena SHALL ser enfileirado depois que a imagem dela concluir, e já de saída quando só o vídeo estiver faltando ou desatualizado. O corpo opcional `tipos` (subconjunto de `voz`, `imagem` e `video`) SHALL limitar o que entra; sem ele, entram os três. Com `tipos` sem `video`, a imagem concluída não encadeia o vídeo. A resposta SHALL ser 202 com os jobs; sem nada a fazer, 200 com lista vazia; `tipos` inválido, 400.

#### Scenario: Só o que mudou (teste automatizado)
- **WHEN** no episódio 1 só a cena 2 teve a fala editada e a cena 3 não tem imagem
- **THEN** são criados o job de voz da cena 2 e o de imagem da cena 3; ao concluir a imagem, entra o vídeo da cena 3

#### Scenario: Só as vozes (teste automatizado)
- **WHEN** o cliente pede a mídia do episódio 1 com `tipos: ["voz"]`, e a cena 2 está sem voz e a cena 3 sem imagem
- **THEN** só o job de voz da cena 2 é criado

#### Scenario: Só as imagens, sem encadear o vídeo (teste automatizado)
- **WHEN** o cliente pede `tipos: ["imagem"]` e a cena 3 está sem imagem
- **THEN** o job de imagem da cena 3 é criado e, ao concluir, nenhum vídeo é enfileirado

#### Scenario: Tipo inválido (teste automatizado)
- **WHEN** o cliente manda `tipos: ["audio"]`
- **THEN** a resposta é 400 e nenhum job é criado

### Requirement: Campos duplos na tela
Os cards da cena e do personagem SHALL mostrar cada par lado a lado, como num tradutor: "Português" e "Inglês (vai para a IA)", ambos editáveis, com "Traduzir →" (`pt_en`) e "← Traduzir" (`en_pt`). Os botões SHALL ficar desabilitados com edição não salva no par ou origem vazia e mostrar o andamento do job. Com `traducao_desatualizada`, o par SHALL mostrar "Tradução desatualizada". A reescrita da imagem SHALL propor os dois lados do prompt e da ficha.

#### Scenario: Botões do par (teste automatizado)
- **WHEN** o usuário edita o campo em português sem salvar
- **THEN** "Traduzir →" fica desabilitado; depois de salvar, clicar chama `traduzir` com `pt_en`

#### Scenario: Ficha proposta nos dois idiomas (teste automatizado)
- **WHEN** a reescrita de imagem recebe do Ollama fake a ficha nos dois idiomas
- **THEN** a sugestão traz `descricao_visual` e `descricao_visual_en`, e aplicar grava os dois

#### Scenario: Movimento no card (verificação na tela)
- **WHEN** o usuário abre o card de uma cena na edição do episódio
- **THEN** o card mostra o par "Movimento", e salvar o lado inglês marca o vídeo como desatualizado

### Requirement: Gerar a cena
`POST /api/projetos/:id/cenas/:ordem/midia` SHALL enfileirar, só para aquela cena, o que falta ou está desatualizado: a voz da fala, a imagem e o vídeo (encadeado depois da imagem, ou já de saída quando só o vídeo falta). Com `{ "refazer": true }`, SHALL refazer a voz, a imagem e o vídeo mesmo em dia. Sem nada a fazer e sem `refazer`, SHALL responder 200 com lista vazia. Valem as mesmas recusas do render (409 sem inglês, 422 sem checkpoint).

#### Scenario: Só a voz da fala editada (teste automatizado)
- **WHEN** a cena 3 tem tudo gerado e só a fala foi editada
- **THEN** só o job de voz da cena 3 é criado

#### Scenario: Refazer tudo (teste automatizado)
- **WHEN** a cena está em dia e o cliente pede `refazer: true`
- **THEN** são criados os jobs de voz e de imagem, e o vídeo entra quando a imagem concluir

### Requirement: Prévia do episódio com legendas
`GET /api/projetos/:id/episodios/:n/previa` SHALL devolver as cenas do episódio na ordem, cada uma com a duração do clipe, as URLs do vídeo, da imagem e do áudio que existirem e as legendas (`inicio`, `fim` em segundos dentro da cena, `texto`). Com palavras na cena, as legendas SHALL ser os blocos por palavra da linha do tempo (mesma regra do `.srt` da exportação), com tempos relativos à cena; sem palavras, SHALL valer a regra antiga: até 2 linhas de 42 caracteres e o tempo dividido pelo tamanho do texto, dentro do tempo do áudio.

#### Scenario: Legenda pelo tempo das palavras (teste automatizado)
- **WHEN** a cena 2 tem palavras e a fala "A guerra começou em agosto."
- **THEN** a prévia traz para a cena 2 dois blocos (4 + 1 palavras), com `inicio` da primeira palavra e `fim` da última de cada bloco

#### Scenario: Fala longa em duas legendas (teste automatizado)
- **WHEN** a cena 2 não tem palavras, tem uma fala de 150 caracteres e áudio de 9 s
- **THEN** a prévia traz para a cena 2 duas legendas seguidas, cobrindo de 0 a 9 s

### Requirement: Motor e referências na assinatura da imagem
A assinatura da imagem da cena SHALL incluir, além do prompt e do seed, a marca do motor de imagem e a assinatura de cada referência usada, na ordem. Aprovar, trocar ou remover a referência de uma ficha SHALL deixar desatualizadas as imagens das cenas que a usam ou passariam a usar, sem enfileirar nada. As imagens gravadas antes desta change (geradas pelo Z-Image) SHALL aparecer como desatualizadas, sem nada ser refeito sozinho.

#### Scenario: Referência aprovada desatualiza as cenas da ficha (teste automatizado)
- **WHEN** as cenas 2 e 5 têm imagem em dia, a "Ana" está presente só na 2 e a referência da Ana é aprovada
- **THEN** o estado de render traz a imagem da cena 2 desatualizada e a da cena 5 em dia, e nenhum job é criado

#### Scenario: Troca da referência (teste automatizado)
- **WHEN** a cena 2 foi gerada com a candidata 1 da Ana e a candidata 3 é aprovada no lugar
- **THEN** a imagem da cena 2 fica desatualizada; gerar de novo volta a `false`

#### Scenario: Imagem do motor anterior (teste automatizado)
- **WHEN** uma cena tem imagem e a assinatura gravada pela regra anterior (só prompt e seed)
- **THEN** o estado traz a imagem como desatualizada, e nenhum job é criado
