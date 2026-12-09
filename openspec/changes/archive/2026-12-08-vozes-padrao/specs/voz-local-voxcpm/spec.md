## ADDED Requirements

### Requirement: Qualidade da voz desenhada
O sistema SHALL sintetizar com o VoxCPM2 usando 25 passos de inferência, igualar o volume de toda fala gerada e enviar ao modelo a descrição da voz em inglês.

#### Scenario: Passos de inferência
- **WHEN** o motor do VoxCPM2 sintetiza uma fala, de prévia ou de cena
- **THEN** usa 25 passos de inferência e `cfg_value` 2.0

#### Scenario: Volume igualado
- **WHEN** o áudio bruto do VoxCPM2 é convertido para WAV mono de 24 kHz
- **THEN** a conversão aplica a normalização de volume `loudnorm`, para as falas saírem com o mesmo volume

#### Scenario: Descrição em português
- **WHEN** a prévia de uma voz desenhada recebe uma descrição que parece português
- **THEN** o sistema a traduz para o inglês com o Ollama local, sintetiza com a tradução e a devolve como `descricao_modelo`
- **AND** a voz salva a partir da prévia guarda a descrição em inglês

#### Scenario: Descrição já em inglês
- **WHEN** a descrição não parece português
- **THEN** o sistema a usa como veio, sem chamar o Ollama

#### Scenario: Tradução falha
- **WHEN** o Ollama não consegue traduzir a descrição
- **THEN** a prévia responde com erro e sugere escrever a descrição em inglês

### Requirement: Vozes padrão
O app SHALL trazer uma lista versionada de 14 vozes padrão desenhadas: 4 de criança, 4 de adulto e 4 de idoso, com 2 masculinas e 2 femininas em cada faixa, e mais 2 de narrador, uma de cada gênero, na faixa adulto. Cada voz SHALL ter o id fixo `padrao-<chave>`, com a descrição e a semente da lista.
- Na inicialização, o backend SHALL cadastrar no workspace cada chave da lista que ainda não foi semeada nesse workspace, sem gerar áudio, e SHALL guardar as chaves semeadas.
- Uma voz padrão apagada SHALL NOT voltar sozinha.
- "Restaurar vozes padrão" SHALL recriar, com o mesmo id, descrição e semente, só as vozes padrão que faltam.
- O catálogo SHALL marcar a voz padrão com `padrao: true`.

#### Scenario: Primeira inicialização (teste automatizado)
- **WHEN** o backend inicia num workspace sem vozes padrão semeadas e com o VoxCPM2 pronto
- **THEN** o catálogo traz as 14 vozes `voxcpm/padrao-<chave>` com `padrao: true`, gênero e faixa etária, e o aviso de vozes padrão fica pendente

#### Scenario: Apagada não volta sozinha (teste automatizado)
- **WHEN** o usuário apaga `voxcpm/padrao-idoso_m2` e o backend reinicia
- **THEN** a voz continua apagada, e as outras 13 seguem iguais, sem duplicar

#### Scenario: Chave nova numa versão futura (teste automatizado)
- **WHEN** a lista ganha uma 15ª chave e o backend reinicia num workspace que já semeou as 14
- **THEN** só a voz nova é cadastrada

#### Scenario: Restaurar (teste automatizado)
- **WHEN** o usuário restaura as vozes padrão com 2 delas apagadas
- **THEN** as 2 voltam com o mesmo id, descrição e semente, e nenhuma é duplicada

#### Scenario: Aviso único (teste automatizado)
- **WHEN** o usuário fecha o aviso de vozes padrão
- **THEN** o aviso não aparece de novo

#### Scenario: Ouvir as vozes padrão (verificação na tela)
- **WHEN** o usuário abre o seletor de voz num workspace novo
- **THEN** encontra as 14 vozes com a etiqueta "Padrão" e ouve a prévia de cada uma com a voz escolhida na página de candidatas
