## MODIFIED Requirements

### Requirement: Aprovar e pedir ajuste no Roteiro
Antes da aprovação, a etapa Roteiro SHALL ter "Aprovar e gerar o episódio 1", que salva edições pendentes e chama a aprovação. "Gerar o plano de novo" SHALL abrir um diálogo com o campo opcional "O que a IA deve mudar?" e o aviso de que o plano atual e as cenas serão substituídos. Depois da aprovação, cada card SHALL ter "Gerar este episódio" no primeiro episódio sem cenas cujo anterior está concluído (ou que é o episódio 1) e "Gerar de novo este episódio" nos já gerados, com o aviso de que os seguintes voltam a pendentes e perdem a conclusão.

#### Scenario: Aprovar (teste automatizado)
- **WHEN** o plano não está aprovado e o usuário clica em "Aprovar e gerar o episódio 1"
- **THEN** a tela chama a aprovação e passa a mostrar o episódio 1 em andamento

#### Scenario: Ajuste com instrução (teste automatizado)
- **WHEN** o usuário abre "Gerar o plano de novo", escreve "Menos episódios" e confirma
- **THEN** a tela chama a geração do enredo com essa instrução

#### Scenario: Botões por episódio (teste automatizado)
- **WHEN** o plano aprovado tem o episódio 1 concluído e os episódios 2 e 3 pendentes
- **THEN** o episódio 1 tem "Gerar de novo este episódio", o 2 tem "Gerar este episódio" e o 3 não tem botão de gerar

### Requirement: Revisão do plano no Roteiro
Com plano gravado, a etapa Roteiro SHALL mostrar o resumo geral num campo de texto e cada episódio com título e resumo editáveis (e momentos, um por linha, sem documento). Sem documento, SHALL ter "Acrescentar episódio" e "Remover" nos episódios sem cenas (antes da aprovação, em todos). "Salvar plano" SHALL gravar as edições; com edições não salvas, a tela SHALL avisar ao sair. Antes da aprovação, SHALL mostrar o aviso "Revise o plano e aprove para gerar o episódio 1."

#### Scenario: Editar e salvar (teste automatizado)
- **WHEN** com o plano mockado de 2 episódios, o usuário muda o resumo geral e o título do episódio 2 e clica em "Salvar plano"
- **THEN** a API recebe o enredo novo e os 2 episódios com o título novo

#### Scenario: Acrescentar e remover (teste automatizado)
- **WHEN** num plano sem documento e não aprovado, o usuário acrescenta um episódio e remove o primeiro
- **THEN** "Salvar plano" manda a lista com os números refeitos a partir de 1

#### Scenario: Retomar depois (verificação na tela)
- **WHEN** o usuário edita o plano, salva, fecha o app e abre o projeto de novo
- **THEN** a etapa Roteiro mostra o plano com as edições e o botão de aprovar

#### Scenario: Acrescentar depois da aprovação (teste automatizado)
- **WHEN** num plano aprovado sem documento o episódio 1 tem cenas e os episódios 2 e 3 não
- **THEN** os episódios 2 e 3 têm "Remover", o 1 não, e há "Acrescentar episódio"

## ADDED Requirements

### Requirement: Concluir o episódio no Roteiro
Cada card de episódio com cenas SHALL ter "Marcar como concluído", habilitado só com o vídeo final do episódio existente e em dia; desabilitado, SHALL dizer o que falta ("Exporte o vídeo final do episódio na Montagem" ou "O vídeo final está desatualizado: exporte de novo"). Concluído, o card SHALL mostrar o chip "Concluído" e "Reabrir". "Gerar este episódio" SHALL aparecer só no primeiro episódio sem cenas cujo anterior está concluído.

#### Scenario: Concluir habilitado (teste automatizado)
- **WHEN** a listagem mockada traz o episódio 1 com vídeo final em dia
- **THEN** "Marcar como concluído" está habilitado e, clicado, chama a conclusão do episódio 1

#### Scenario: Próximo só depois de concluir (teste automatizado)
- **WHEN** o episódio 1 está pronto mas não concluído
- **THEN** o episódio 2 não tem "Gerar este episódio"; com o 1 concluído, tem

### Requirement: Memória no card do episódio
O card de um episódio concluído SHALL ter a seção recolhível "Memória da história", com a memória num campo editável e "Salvar memória"; enquanto o job de memória roda, SHALL mostrar "Escrevendo a memória…".

#### Scenario: Editar a memória (teste automatizado)
- **WHEN** o usuário muda a memória do episódio 1 e salva
- **THEN** a tela chama a edição da memória com o texto novo

### Requirement: Replanejar no Roteiro
Num projeto sem documento, com o último episódio gerado concluído e episódios restantes, a etapa Roteiro SHALL ter "Replanejar os próximos episódios", que abre um diálogo com o campo opcional "Para onde a história deve ir?" e o aviso de que os episódios ainda não gerados serão substituídos. A lista nova aparece na revisão do plano, editável antes de gerar o próximo episódio.

#### Scenario: Replanejar com instrução (teste automatizado)
- **WHEN** o usuário abre "Replanejar os próximos episódios", escreve uma instrução e confirma
- **THEN** a tela chama o replanejamento com a instrução

#### Scenario: Novela que cresce (verificação na tela)
- **WHEN** o usuário conclui o episódio 1 de uma história livre e replaneja pedindo mais episódios
- **THEN** o Roteiro mostra o episódio 1 concluído e a lista nova de episódios depois dele, com "Gerar este episódio" no 2
