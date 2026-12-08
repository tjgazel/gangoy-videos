## ADDED Requirements

### Requirement: Edição de cena
`PATCH /api/projetos/:id/cenas/:ordem` SHALL atualizar qualquer subconjunto de `texto_fala` (até 600 caracteres; vazio vira cena sem fala), `falante` (`narrador` ou nome de personagem do projeto), `prompt_visual` (até 400), `descricao` e `duracao_s` (3 a 6) e devolver a cena. Chave desconhecida ou valor inválido SHALL dar 400; projeto ou cena inexistente, 404. A mídia da cena SHALL ficar como está.

#### Scenario: Corrigir a fala (teste automatizado)
- **WHEN** o cliente envia `texto_fala` novo para a cena 3
- **THEN** a resposta e a listagem de cenas trazem o texto novo, e o `audio.wav` da cena continua no disco

#### Scenario: Falante inexistente (teste automatizado)
- **WHEN** o cliente envia `falante` "Zé" num projeto sem esse personagem
- **THEN** a resposta é 400 citando `falante`, e a cena não muda

### Requirement: Assinatura e estado desatualizado
Ao concluir, os jobs de voz, imagem e vídeo SHALL gravar na cena a assinatura (hash) das entradas que usaram: voz = texto falado e voz resolvida; imagem = prompt positivo, negativo, seed e checkpoint; vídeo = assinatura da imagem, duração e modo de vídeo. Os estados de voz e de render SHALL trazer `desatualizada: true` quando o arquivo existe e a assinatura atual difere da gravada. Assinatura gravada nula (mídia antiga) SHALL contar como em dia.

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
`POST /api/projetos/:id/episodios/:n/midia` SHALL enfileirar, para as cenas do episódio `n`, a voz das falas sem áudio ou desatualizadas e a imagem das cenas sem imagem ou desatualizadas; o vídeo de uma cena SHALL ser enfileirado depois que a imagem dela concluir, e já de saída quando só o vídeo estiver faltando ou desatualizado. A resposta SHALL ser 202 com os jobs; sem nada a fazer, 200 com lista vazia.

#### Scenario: Só o que mudou (teste automatizado)
- **WHEN** no episódio 1 só a cena 2 teve a fala editada e a cena 3 não tem imagem
- **THEN** são criados o job de voz da cena 2 e o de imagem da cena 3; ao concluir a imagem, entra o vídeo da cena 3
