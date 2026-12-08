## ADDED Requirements

### Requirement: Revisão do plano no Roteiro
Com plano gravado, a etapa Roteiro SHALL mostrar o resumo geral num campo de texto e cada episódio com título e resumo editáveis (e momentos, um por linha, sem documento). Sem documento e antes da aprovação, SHALL ter "Acrescentar episódio" e "Remover" por episódio. "Salvar plano" SHALL gravar as edições; com edições não salvas, a tela SHALL avisar ao sair. Antes da aprovação, SHALL mostrar o aviso "Revise o plano e aprove para gerar o episódio 1."

#### Scenario: Editar e salvar (teste automatizado)
- **WHEN** com o plano mockado de 2 episódios, o usuário muda o resumo geral e o título do episódio 2 e clica em "Salvar plano"
- **THEN** a API recebe o enredo novo e os 2 episódios com o título novo

#### Scenario: Acrescentar e remover (teste automatizado)
- **WHEN** num plano sem documento e não aprovado, o usuário acrescenta um episódio e remove o primeiro
- **THEN** "Salvar plano" manda a lista com os números refeitos a partir de 1

#### Scenario: Retomar depois (verificação na tela)
- **WHEN** o usuário edita o plano, salva, fecha o app e abre o projeto de novo
- **THEN** a etapa Roteiro mostra o plano com as edições e o botão de aprovar

### Requirement: Aprovar e pedir ajuste no Roteiro
Antes da aprovação, a etapa Roteiro SHALL ter "Aprovar e gerar o episódio 1", que salva edições pendentes e chama a aprovação. "Gerar o plano de novo" SHALL abrir um diálogo com o campo opcional "O que a IA deve mudar?" e o aviso de que o plano atual e as cenas serão substituídos. Depois da aprovação, cada card SHALL ter "Gerar este episódio" no primeiro episódio pendente cujo anterior está pronto e "Gerar de novo este episódio" nos já gerados, com o aviso de que os seguintes voltam a pendentes.

#### Scenario: Aprovar (teste automatizado)
- **WHEN** o plano não está aprovado e o usuário clica em "Aprovar e gerar o episódio 1"
- **THEN** a tela chama a aprovação e passa a mostrar o episódio 1 em andamento

#### Scenario: Ajuste com instrução (teste automatizado)
- **WHEN** o usuário abre "Gerar o plano de novo", escreve "Menos episódios" e confirma
- **THEN** a tela chama a geração do enredo com essa instrução

#### Scenario: Botões por episódio (teste automatizado)
- **WHEN** o plano aprovado tem o episódio 1 pronto e os episódios 2 e 3 pendentes
- **THEN** o episódio 1 tem "Gerar de novo este episódio", o 2 tem "Gerar este episódio" e o 3 não tem botão de gerar
