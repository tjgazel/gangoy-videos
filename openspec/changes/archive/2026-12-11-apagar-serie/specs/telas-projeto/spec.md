## MODIFIED Requirements

### Requirement: Vozes na tela Sistema
A tela Sistema SHALL permitir criar, ouvir, excluir e restaurar vozes sem abrir um projeto, pelo cartão do VoxCPM2. O "Criar voz" SHALL NOT pedir modelo: a tradução da descrição usa o modelo de IA do sistema. "Gerenciar vozes" SHALL mostrar as vozes dos dois idiomas, cada voz padrão com a etiqueta do idioma ("PT" ou "EN"), e cada voz padrão clonada com a linha "Origem: <fonte> · <licença>" e o link da fonte. "Gerenciar vozes" SHALL ser o único lugar do app que apaga voz. Cada voz usada em alguma série SHALL mostrar o aviso "Em uso em <canal> › <série> (<onde>)" para cada uso, com o botão de apagar desabilitado e a dica de trocar a voz nessas séries antes; voz sem uso SHALL ser apagada após a confirmação.

#### Scenario: Botões no cartão
- **WHEN** o VoxCPM2 está pronto na tela Sistema
- **THEN** o cartão dele mostra "Criar voz" e "Gerenciar vozes"

#### Scenario: Gerenciar vozes
- **WHEN** o usuário abre "Gerenciar vozes"
- **THEN** vê todas as vozes, as padrão primeiro, com gênero, faixa, ouvir e excluir
- **AND** excluir pede confirmação
- **AND** "Restaurar vozes padrão" aparece quando falta alguma voz padrão

#### Scenario: Voz em uso com aviso que impede (teste automatizado)
- **WHEN** "Gerenciar vozes" lista uma voz usada como narrador da série "Mistérios" do canal "Contos"
- **THEN** a linha mostra "Em uso em Contos › Mistérios (narrador)", o botão de apagar fica desabilitado e a API de exclusão não é chamada

#### Scenario: Voz sem uso apaga (teste automatizado)
- **WHEN** o usuário clica em apagar numa voz sem uso e confirma
- **THEN** a API de exclusão recebe o id e a lista é recarregada

#### Scenario: Idioma, origem e licença (teste automatizado)
- **WHEN** "Gerenciar vozes" lista `padrao-adulto_f1` (desenhada, `pt`), `padrao-en_adulto_f1` (clonada, fonte "Kokoro-82M", licença "Apache-2.0") e uma voz do usuário
- **THEN** a primeira mostra "PT", a segunda mostra "EN" e "Origem: Kokoro-82M · Apache-2.0" com o link, e a do usuário não mostra etiqueta de idioma nem linha de origem

#### Scenario: Criar voz fora de um projeto
- **WHEN** o "Criar voz" é aberto sem projeto aberto
- **THEN** não mostra o campo "Modelo para traduzir"
- **AND** a prévia é pedida sem `modelo` no corpo

#### Scenario: Criar voz dentro de um projeto
- **WHEN** o "Criar voz" é aberto com um projeto aberto
- **THEN** não mostra o campo "Modelo para traduzir" e a prévia é pedida sem `modelo` no corpo

## REMOVED Requirements

### Requirement: Excluir voz no seletor
**Reason**: decisão do usuário (2026-12-11): voz só é apagada pelo "Gerenciar vozes", com o aviso de uso antes.
**Migration**: a lixeira sai do seletor de voz da série; para apagar uma voz, use "Gerenciar vozes" na tela Sistema. "Restaurar vozes padrão" continua na configuração de voz.
