## MODIFIED Requirements

### Requirement: Veredito "é dark?" pela visão local
A triagem SHALL baixar até 6 thumbnails dos últimos vídeos do canal, guardá-las na pasta do tema, mostrá-las ao modelo de IA do sistema e gravar, em pt-BR, o veredito (`sim`, `nao` ou `incerto`), se aparece rosto de apresentador, o estilo visual e o motivo. Sem modelo de IA escolhido, SHALL terminar com o erro de modelo não escolhido, o candidato SHALL ficar "não avaliado" e o resto do radar SHALL continuar funcionando.

#### Scenario: Veredito gravado (teste automatizado)
- **WHEN** a triagem roda com o download e o Ollama simulados devolvendo `sim`
- **THEN** o candidato passa a ter veredito `sim`, estilo e motivo em texto, e as thumbnails existem na pasta do tema

#### Scenario: Sem modelo de visão (teste automatizado)
- **WHEN** nenhum modelo de IA do sistema está gravado
- **THEN** o job termina em erro com a sugestão "Escolha o modelo de IA em Sistema.", o candidato fica "não avaliado" e o ranking continua disponível

#### Scenario: Triagem em canais reais (verificação na tela)
- **WHEN** o usuário busca um tema real e olha a triagem de 5 canais que conhece, entre dark e com apresentador
- **THEN** o veredito e o motivo batem com as thumbnails mostradas em pelo menos 4 deles
