# Spec Delta

## MODIFIED Requirements

### Requirement: Edição de cena
`PATCH /api/projetos/:id/cenas/:ordem` SHALL atualizar qualquer subconjunto de `texto_fala` (até 600 caracteres; vazio vira cena sem fala), `falante` (`narrador` ou nome de personagem do projeto), `prompt_visual` e `prompt_visual_pt` (até 400), `prompt_movimento` e `prompt_movimento_pt` (até 200; vazio vira nulo), `descricao` e `duracao_s` (3 a 6) e devolver a cena. Chave desconhecida ou valor inválido SHALL dar 400; projeto ou cena inexistente, 404. A mídia da cena SHALL ficar como está.

#### Scenario: Corrigir a fala (teste automatizado)
- **WHEN** o cliente envia `texto_fala` novo para a cena 3
- **THEN** a resposta e a listagem de cenas trazem o texto novo, e o `audio.wav` da cena continua no disco

#### Scenario: Falante inexistente (teste automatizado)
- **WHEN** o cliente envia `falante` "Zé" num projeto sem esse personagem
- **THEN** a resposta é 400 citando `falante`, e a cena não muda

#### Scenario: Prompt de movimento editado (teste automatizado)
- **WHEN** o cliente envia `prompt_movimento_pt` "a câmera se aproxima devagar" para a cena 2
- **THEN** a resposta e a listagem trazem o texto novo, e o `prompt_movimento` continua como estava

## ADDED Requirements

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
