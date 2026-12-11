## ADDED Requirements

### Requirement: Pacote aprovado nos prompts do episódio
O prompt de cada bloco de cenas SHALL trazer o título e a promessa do pacote aprovado do episódio, num trecho de até 400 caracteres. No primeiro bloco, SHALL pedir que a promessa seja apresentada dentro do tempo da promessa do formato da série, sem entregar a resposta; nos blocos do meio, que as cenas não se desviem dela; no último, que o episódio entregue o que foi prometido.

#### Scenario: Primeiro bloco (teste automatizado)
- **WHEN** o prompt do bloco 1 de 3 é montado com o título "O dia em que o rio sumiu", a promessa "Você vai entender por que um rio inteiro desapareceu em uma noite" e formato com `promessa_s` 25
- **THEN** o prompt contém o título, a promessa e o pedido de apresentá-la até 25 s, e não contém o pedido de entrega do último bloco

#### Scenario: Último bloco (teste automatizado)
- **WHEN** o prompt do bloco 3 de 3 é montado com o mesmo pacote
- **THEN** o prompt contém o título, a promessa e o pedido de entregar o que foi prometido

#### Scenario: Episódio de um bloco só (teste automatizado)
- **WHEN** o prompt do único bloco de um episódio é montado
- **THEN** o prompt contém o pedido de apresentar a promessa e o de entregá-la

### Requirement: Bloco de cenas só com pacote aprovado
A escrita de um bloco de cenas de um episódio sem pacote aprovado SHALL terminar em erro com mensagem e sugestão em pt-BR, sem chamar o Ollama e sem gravar cena.

#### Scenario: Bloco sem pacote aprovado (teste automatizado)
- **WHEN** o job de cenas roda para um episódio com pacote em rascunho
- **THEN** o job termina em erro em pt-BR citando o pacote, e o Ollama simulado não recebe pedido
