## ADDED Requirements

### Requirement: Referência visual no card da ficha
O card de cada ficha (personagem, objeto ou cenário) SHALL mostrar a área "Referência visual": sem referência, o botão "Gerar referência"; durante a geração, as 4 posições com o progresso de cada job; com candidatas, a grade das 4 imagens, em que clicar numa a seleciona e "Aprovar" a torna a referência; com referência aprovada, a imagem em destaque (no card de personagem, também no lugar do avatar com a inicial), "Gerar outras" e "Remover referência". Erro da API SHALL aparecer no card.

#### Scenario: Gerar e aprovar (teste automatizado)
- **WHEN** o usuário clica em "Gerar referência", os 4 jobs concluem, ele clica na terceira imagem e em "Aprovar"
- **THEN** o pedido de candidatas e a aprovação com `indice: 3` são enviados, e o card mostra a terceira imagem como referência

#### Scenario: Trocar e remover (teste automatizado)
- **WHEN** o card tem referência aprovada e o usuário clica em "Gerar outras" e, depois, em "Remover referência"
- **THEN** uma rodada nova é pedida mantendo a imagem aprovada à vista, e a remoção volta o card ao estado sem referência, com as candidatas ainda na grade

#### Scenario: Referência desatualizada (teste automatizado)
- **WHEN** a ficha vem com a referência aprovada e desatualizada
- **THEN** o card mostra o aviso "A ficha mudou depois da aprovação" ao lado da imagem, com "Gerar outras"

#### Scenario: Escolher a referência de um personagem (verificação na tela)
- **WHEN** o usuário gera as candidatas de um personagem com o ComfyUI real e aprova uma
- **THEN** as 4 imagens aparecem de corpo inteiro em fundo neutro, no visual da série, e a aprovada passa a ser o avatar do card

### Requirement: Ações de referência na etapa Personagens
A etapa Personagens SHALL ter o botão "Gerar as que faltam", que pede candidatas para todas as fichas sem referência e mostra quantas fichas foram puladas e por quê. Sem o kit `imagem` instalado, o erro da API (422, citando o kit "Imagem") SHALL aparecer na etapa.

#### Scenario: Gerar as que faltam (teste automatizado)
- **WHEN** o usuário clica em "Gerar as que faltam" e a API devolve jobs de 2 fichas e 1 ficha pulada por falta do inglês
- **THEN** os cards das 2 fichas mostram a geração em andamento, e a etapa mostra o aviso da ficha pulada com o motivo

#### Scenario: Kit de imagem ausente (teste automatizado)
- **WHEN** o usuário clica em "Gerar as que faltam" e a API responde 422 citando o kit "Imagem"
- **THEN** a etapa mostra a mensagem e a sugestão da API, e nenhum card entra em geração
