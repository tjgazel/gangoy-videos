## MODIFIED Requirements

### Requirement: Jobs de IA usam o modelo do sistema
Todo pedido de chat ao Ollama feito pelo app (enredo, plano, cenas, memória do episódio, reescrita de cena, tradução, fatos do documento, estudo de vídeo, ficha do canal, termos, triagem e parecer do radar, geração de formato, geração do pacote do episódio, geração da descrição e das tags, tradução da descrição na prévia de voz) SHALL usar o modelo de IA do sistema, lido no começo de cada job. O app SHALL NOT escolher outro modelo por série, por tipo de job nem por regra de reserva.

#### Scenario: Enredo com o modelo do sistema (teste automatizado)
- **WHEN** o modelo do sistema é `modelo-a` e o job de enredo de uma série roda com o Ollama simulado
- **THEN** todos os pedidos de chat do job levam `model` igual a `modelo-a`

#### Scenario: Texto e visão com o mesmo modelo (teste automatizado)
- **WHEN** o job `estudar_video` roda com o modelo do sistema `modelo-a` e o Ollama simulado
- **THEN** o pedido com imagens e o pedido só de texto levam `model` igual a `modelo-a`

#### Scenario: Troca vale no job seguinte (teste automatizado)
- **WHEN** o modelo do sistema muda de `modelo-a` para `modelo-b` entre dois jobs de tradução
- **THEN** o primeiro pede `modelo-a` e o segundo pede `modelo-b`

#### Scenario: Formato com o modelo do sistema (teste automatizado)
- **WHEN** o job `gerar_formato` roda com o modelo do sistema `modelo-a` e, depois, sem modelo gravado
- **THEN** no primeiro caso o pedido e a nova tentativa levam `model` igual a `modelo-a`; no segundo o job termina em erro com "Nenhum modelo de IA foi escolhido.", sem pedido ao Ollama e sem gravar formato

#### Scenario: Pacote com o modelo do sistema (teste automatizado)
- **WHEN** os jobs `gerar_pacote` e `gerar_descricao` rodam com o modelo do sistema `modelo-a` e, depois, sem modelo gravado
- **THEN** no primeiro caso todos os pedidos levam `model` igual a `modelo-a`; no segundo cada job termina em erro com "Nenhum modelo de IA foi escolhido.", sem pedido ao Ollama e sem alterar o pacote
