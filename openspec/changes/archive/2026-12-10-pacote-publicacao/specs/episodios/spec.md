## MODIFIED Requirements

### Requirement: Aprovação do plano de episódios
O projeto SHALL ter `plano_aprovado_em` (nulo até a aprovação). Gravar um plano novo SHALL zerar esse campo. `POST /api/projetos/:id/plano/aprovar` SHALL gravar o momento da aprovação e enfileirar só a geração do pacote do episódio 1 (job `gerar_pacote`), respondendo `202 { jobs }`; nenhuma cena SHALL ser escrita antes de o pacote do episódio ser aprovado. Sem plano SHALL dar 422; com job de enredo pendente ou executando, 409. Aprovar um plano já aprovado SHALL responder 200 sem criar job.

#### Scenario: Aprovar gera só o episódio 1 (teste automatizado)
- **WHEN** um plano com 3 episódios é aprovado e o Ollama fake responde
- **THEN** `plano_aprovado_em` fica preenchido, o episódio 1 ganha um pacote em rascunho, nenhum episódio ganha cenas e os episódios 2 e 3 ficam sem pacote

#### Scenario: Plano novo pede aprovação de novo (teste automatizado)
- **WHEN** um projeto aprovado gera o plano outra vez
- **THEN** `plano_aprovado_em` volta a nulo e nenhum job de episódio é enfileirado

### Requirement: Gerar de novo a partir de um episódio
`POST /api/projetos/:id/gerar-enredo/episodio/:n` SHALL apagar as cenas dos episódios de número maior ou igual a `n`, desfazer a conclusão e apagar a memória desses episódios, enfileirar só o bloco 1 do episódio `n` e responder `202 { jobs: [{ id, referencia }] }`. Os episódios depois de `n` SHALL ficar pendentes, sem regeração automática. Projeto sem plano SHALL dar 422; plano não aprovado, 409; episódio inexistente, 404; com `n > 1`, episódio cujo anterior não está concluído, 409 com mensagem em pt-BR; e episódio `n` sem pacote aprovado, 409 com mensagem em pt-BR que aponta o pacote, sem apagar cena nenhuma. Os pacotes dos episódios SHALL NOT ser apagados por este pedido.

#### Scenario: Recomeçar do episódio 2 (teste automatizado)
- **WHEN** um projeto com 3 episódios gerados, o 1 e o 2 concluídos e o pacote do 2 aprovado, recebe o pedido para o episódio 2
- **THEN** as cenas e a conclusão do episódio 1 continuam iguais, o episódio 2 é regerado com `ordem` contínua depois do episódio 1 e deixa de estar concluído, o episódio 3 fica sem cenas e sem job, e os pacotes dos três continuam

#### Scenario: Episódio fora da ordem (teste automatizado)
- **WHEN** num plano aprovado o episódio 1 tem cenas mas não está concluído, e o cliente pede o episódio 2
- **THEN** a resposta é 409 com mensagem citando a conclusão do episódio 1, e nenhum job é criado

#### Scenario: Plano não aprovado (teste automatizado)
- **WHEN** um projeto com plano ainda não aprovado recebe o pedido para o episódio 1
- **THEN** a resposta é 409 com mensagem em pt-BR, e nenhum job é criado

#### Scenario: Sem pacote aprovado (teste automatizado)
- **WHEN** o episódio 1, com cenas e com o pacote em rascunho, recebe o pedido
- **THEN** a resposta é 409 com mensagem citando o pacote, as cenas continuam e nenhum job é criado

#### Scenario: Botão no roteiro (verificação na tela)
- **WHEN** o episódio 1 está concluído e o usuário abre a etapa Roteiro
- **THEN** o episódio 1 tem "Gerar de novo este episódio" e o episódio 2 tem "Gerar este episódio", que gera só ele
