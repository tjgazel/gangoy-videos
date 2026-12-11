## MODIFIED Requirements

### Requirement: Episódio sem cenas
Um episódio sem cenas SHALL mostrar o resumo, os momentos ou o trecho do documento e "Gerar este episódio", habilitado só com o pacote do episódio aprovado e o anterior concluído (senão, o motivo: "Aprove o pacote antes" ou "Conclua o episódio N antes"). Com a escrita das cenas em andamento, SHALL mostrar o progresso; com erro, a mensagem e "Gerar de novo este episódio".

#### Scenario: Anterior não concluído (teste automatizado)
- **WHEN** o usuário abre o episódio 2 e o 1 não está concluído
- **THEN** "Gerar este episódio" fica desabilitado com "Conclua o episódio 1 antes"

#### Scenario: Pacote não aprovado (teste automatizado)
- **WHEN** o usuário abre o episódio 1 sem cenas e com o pacote em rascunho
- **THEN** "Gerar este episódio" fica desabilitado com "Aprove o pacote antes"

## ADDED Requirements

### Requirement: Seção Pacote do episódio
A tela do episódio SHALL ter, acima das cenas, a seção "Pacote". Sem pacote, SHALL mostrar "Gerar pacote" com um campo opcional de instrução; com o job de pacote em andamento, o progresso; com erro, a mensagem e "Gerar de novo". Aprovado, o pacote SHALL ficar recolhido num resumo com o título, a promessa e a miniatura da capa, com "Editar" e "Gerar de novo" (com confirmação de que a aprovação será desfeita).

#### Scenario: Sem pacote (teste automatizado)
- **WHEN** o pacote vem com `estado` `sem` e o usuário escreve uma instrução e clica em "Gerar pacote"
- **THEN** a tela pede a geração com a instrução e mostra o progresso do job

#### Scenario: Gerar de novo com confirmação (teste automatizado)
- **WHEN** o pacote está aprovado e o usuário clica em "Gerar de novo"
- **THEN** a tela pede confirmação dizendo que a aprovação será desfeita, e só chama a geração depois de confirmar

#### Scenario: Pacote antes do roteiro (verificação na tela)
- **WHEN** o usuário aprova o plano de uma série e abre o episódio 1
- **THEN** a seção Pacote mostra a geração em andamento e depois os 5 títulos, a promessa e a capa, e as cenas só começam a ser escritas depois de "Aprovar e escrever o roteiro"

### Requirement: Rascunho do pacote na tela
Em rascunho, a seção Pacote SHALL mostrar as variações de título para escolher uma, o campo para escrever o título com o contador de caracteres (limite 100, aviso acima de 70), a promessa, o conceito e o texto da capa (contador até 28), o prompt da imagem em "Avançado" e os títulos das referências em "Exemplos das referências". "Aprovar e escrever o roteiro" SHALL ficar habilitado só com título, promessa, conceito e texto da capa preenchidos; senão, com o motivo.

#### Scenario: Escolher e aprovar (teste automatizado)
- **WHEN** o usuário escolhe a segunda variação e clica em "Aprovar e escrever o roteiro"
- **THEN** a tela salva o título, chama a aprovação, aplica na fila o job devolvido e a seção fica recolhida com o título escolhido

#### Scenario: Aprovação bloqueada (teste automatizado)
- **WHEN** o pacote em rascunho não tem título escolhido
- **THEN** "Aprovar e escrever o roteiro" fica desabilitado com "Escolha um título"

### Requirement: Aviso de roteiro desatualizado
Com `roteiro_desatualizado` verdadeiro, a seção Pacote SHALL mostrar o aviso "O roteiro foi escrito com outro título ou promessa" e "Gerar de novo este episódio".

#### Scenario: Roteiro desatualizado (teste automatizado)
- **WHEN** o pacote vem com `roteiro_desatualizado` verdadeiro
- **THEN** a seção mostra o aviso e "Gerar de novo este episódio"

### Requirement: Capa na seção Pacote
A seção Pacote SHALL mostrar a prévia da capa composta, ou o espaço vazio com "Gerar capa" quando não existe. SHALL oferecer "Outra versão" (imagem nova), "Atualizar texto" (só recompõe, visível com a capa desatualizada) e, no Electron, "Abrir pasta". Com o job de capa em andamento, SHALL mostrar o progresso no lugar da prévia. "Gerar capa" SHALL ficar desabilitado sem prompt ou sem texto da capa, com o motivo.

#### Scenario: Gerar a capa (teste automatizado)
- **WHEN** o usuário clica em "Gerar capa" num pacote com prompt e texto
- **THEN** a tela pede a capa com `modo` `imagem`, aplica o job na fila e, ao fim dele, mostra a prévia

#### Scenario: Só o texto (teste automatizado)
- **WHEN** a capa vem com `desatualizada` verdadeiro e o usuário clica em "Atualizar texto"
- **THEN** a tela pede a capa com `modo` `texto`

### Requirement: Descrição e tags na seção Pacote
Com cenas no episódio e pacote aprovado, a seção Pacote SHALL mostrar o bloco "Descrição e tags": "Gerar descrição e tags" (ou "Gerar de novo"), a descrição editável com o contador até 5.000 caracteres, as tags editáveis com o contador da soma até 500, "Salvar" e os botões "Copiar título", "Copiar descrição" e "Copiar tags". Sem cenas, o bloco SHALL mostrar "Disponível depois do roteiro".

#### Scenario: Copiar as tags (teste automatizado)
- **WHEN** o pacote tem as tags "rio", "mistério" e "história" e o usuário clica em "Copiar tags"
- **THEN** a área de transferência recebe "rio, mistério, história"

#### Scenario: Episódio sem cenas (teste automatizado)
- **WHEN** o episódio tem pacote aprovado e nenhuma cena
- **THEN** o bloco mostra "Disponível depois do roteiro" e não oferece "Gerar descrição e tags"

#### Scenario: Descrição no idioma do canal (verificação na tela)
- **WHEN** o usuário gera a descrição e as tags de um episódio com cenas num canal `pt`
- **THEN** a descrição sai em português do Brasil, começa pela promessa do vídeo, e as tags aparecem editáveis com a soma abaixo de 500
