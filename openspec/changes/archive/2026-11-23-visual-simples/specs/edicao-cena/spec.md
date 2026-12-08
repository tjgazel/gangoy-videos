# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Gerar a cena
`POST /api/projetos/:id/cenas/:ordem/midia` SHALL enfileirar, só para aquela cena, o que falta ou está desatualizado: a voz da fala, a imagem e o vídeo (encadeado depois da imagem, ou já de saída quando só o vídeo falta). Com `{ "refazer": true }`, SHALL refazer a voz, a imagem e o vídeo mesmo em dia. Sem nada a fazer e sem `refazer`, SHALL responder 200 com lista vazia. Valem as mesmas recusas do render (409 sem inglês, 422 sem checkpoint).

#### Scenario: Só a voz da fala editada (teste automatizado)
- **WHEN** a cena 3 tem tudo gerado e só a fala foi editada
- **THEN** só o job de voz da cena 3 é criado

#### Scenario: Refazer tudo (teste automatizado)
- **WHEN** a cena está em dia e o cliente pede `refazer: true`
- **THEN** são criados os jobs de voz e de imagem, e o vídeo entra quando a imagem concluir

### Requirement: Prévia do episódio com legendas
`GET /api/projetos/:id/episodios/:n/previa` SHALL devolver as cenas do episódio na ordem, cada uma com a duração do clipe, as URLs do vídeo, da imagem e do áudio que existirem e as legendas (`inicio`, `fim` em segundos dentro da cena, `texto`), calculadas pela mesma regra da exportação: até 2 linhas de 42 caracteres e o tempo dividido pelo tamanho do texto, dentro do tempo do áudio.

#### Scenario: Fala longa em duas legendas (teste automatizado)
- **WHEN** a cena 2 tem uma fala de 150 caracteres e áudio de 9 s
- **THEN** a prévia traz para a cena 2 duas legendas seguidas, cobrindo de 0 a 9 s, iguais às do `.srt` da exportação

