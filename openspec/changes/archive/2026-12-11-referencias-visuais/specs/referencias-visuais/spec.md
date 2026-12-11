# referencias-visuais Specification

## Purpose
Imagem de referência aprovada por ficha (personagem, objeto ou cenário) e a escolha das referências que cada cena consulta ao gerar a imagem, para manter a mesma aparência entre as cenas da série.

## ADDED Requirements

### Requirement: Candidatas de referência da ficha
`POST /api/personagens/:id/referencia/candidatas` SHALL enfileirar uma rodada de 4 jobs `render_referencia` (prioridade interativa, referência `ref_visual:<ficha_id>:<indice>`, índice de 1 a 4) e responder 202 com os jobs. Cada job SHALL gerar a imagem pelo grafo de imagem do app, sem referências, e gravá-la em `projetos/<alias>/fichas/<ficha_id>/candidata_<indice>.png`. Uma rodada nova SHALL substituir as candidatas anteriores, sem tocar na referência aprovada.

#### Scenario: Rodada de candidatas (teste automatizado)
- **WHEN** as candidatas da personagem "Ana", com ficha em inglês, são pedidas e os 4 jobs concluem com o ComfyUI falso
- **THEN** a resposta é 202 com 4 jobs, existem `candidata_1.png` a `candidata_4.png` na pasta da ficha e a ficha lista 4 candidatas

#### Scenario: Outra rodada mantém a aprovada (teste automatizado)
- **WHEN** a "Ana" tem a candidata 2 aprovada e uma rodada nova é pedida e concluída
- **THEN** as 4 candidatas são novas, com seeds diferentes dos da rodada anterior, e `referencia.png` continua a mesma

### Requirement: Recusas ao pedir candidatas
O pedido de candidatas SHALL responder 404 para ficha inexistente, 409 quando a ficha não tem a descrição visual em inglês, 409 quando já há job de candidata pendente ou em execução para a ficha, e 422 sem o kit `imagem`, sempre com mensagem e `sugestao` em pt-BR e sem enfileirar nenhum job.

#### Scenario: Ficha sem inglês (teste automatizado)
- **WHEN** as candidatas são pedidas para uma ficha com `descricao_visual_en` vazia
- **THEN** a resposta é 409 com a sugestão de traduzir a ficha, e nenhum job é criado

#### Scenario: Rodada já em andamento (teste automatizado)
- **WHEN** as candidatas são pedidas duas vezes seguidas para a mesma ficha, com os jobs da primeira ainda pendentes
- **THEN** a segunda resposta é 409 e a fila continua com 4 jobs

#### Scenario: Kit de imagem ausente (teste automatizado)
- **WHEN** as candidatas são pedidas sem o kit `imagem` instalado
- **THEN** a resposta é 422 citando o kit "Imagem"

### Requirement: Imagem de referência pelo tipo da ficha
O prompt da candidata SHALL ser montado só em inglês, da `descricao_visual_en` da ficha, de um texto fixo do tipo e do texto de estilo do visual da série. Personagem SHALL sair de corpo inteiro, sozinho, em fundo neutro, em 832x1216; objeto, isolado em fundo neutro, em 1024x1024; cenário, sem pessoas, em 1280x720. O seed SHALL ser determinístico pela ficha, pela rodada e pelo índice.

#### Scenario: Prompt e tamanho por tipo (teste automatizado)
- **WHEN** os prompts de candidata do personagem "Léo", do objeto "Ovo" e do cenário "Cabana" são montados numa série `desenho_2d`
- **THEN** cada um contém a ficha em inglês e o texto de estilo de `desenho_2d`, os tamanhos são 832x1216, 1024x1024 e 1280x720, e nenhum contém a ficha em português

#### Scenario: Seeds da rodada (teste automatizado)
- **WHEN** os seeds das 4 candidatas da mesma ficha são calculados duas vezes para a rodada 1 e uma vez para a rodada 2
- **THEN** os da rodada 1 se repetem, são 4 valores diferentes entre si e diferentes dos da rodada 2

### Requirement: Aprovar a referência
`POST /api/personagens/:id/referencia/aprovar` com `{ indice }` SHALL copiar a candidata para `projetos/<alias>/fichas/<ficha_id>/referencia.png`, gravar a assinatura e a data da aprovação na ficha e devolver `{ personagem }`. Aprovar outra candidata SHALL trocar a referência. Ficha inexistente SHALL responder 404; índice fora de 1 a 4 ou corpo com chave desconhecida, 400; candidata ainda não gerada, 409.

#### Scenario: Aprovar a candidata 2 (teste automatizado)
- **WHEN** a candidata 2 da "Ana" é aprovada
- **THEN** `referencia.png` tem os bytes de `candidata_2.png` e a ficha vem com a referência aprovada, o índice 2 e a URL da imagem

#### Scenario: Candidata inexistente (teste automatizado)
- **WHEN** a aprovação pede o índice 3 e só as candidatas 1 e 2 foram geradas
- **THEN** a resposta é 409 e a referência não muda

### Requirement: Remover a referência
`DELETE /api/personagens/:id/referencia` SHALL apagar `referencia.png`, limpar a aprovação da ficha e devolver `{ personagem }`, mantendo as candidatas. Remover uma referência que não existe SHALL responder 200 sem mudar nada.

#### Scenario: Remover e voltar ao texto (teste automatizado)
- **WHEN** a referência aprovada da "Ana" é removida
- **THEN** a ficha vem sem referência aprovada, as candidatas continuam listadas e `referencia.png` não existe mais

### Requirement: Referência desatualizada
A ficha SHALL trazer a referência como desatualizada quando há uma aprovada e o prompt de candidata de hoje (ficha em inglês, tipo e estilo do visual) difere do que gerou a imagem aprovada. A referência desatualizada SHALL continuar valendo nas cenas até o usuário aprovar outra ou removê-la.

#### Scenario: Ficha editada depois da aprovação (teste automatizado)
- **WHEN** a "Ana" tem referência aprovada e a `descricao_visual_en` dela é editada
- **THEN** a ficha vem com a referência aprovada e desatualizada, e a cena em que a Ana está continua usando essa referência

#### Scenario: Troca de visual (teste automatizado)
- **WHEN** a série passa de `desenho_2d` para `realista`
- **THEN** todas as referências aprovadas da série vêm como desatualizadas

### Requirement: Gerar as referências que faltam
`POST /api/projetos/:id/referencias/candidatas` SHALL pedir uma rodada de candidatas para cada ficha da série sem referência aprovada, sem candidatas e sem job de candidata ativo, e responder 202 com os jobs e a lista das fichas puladas com o motivo (por exemplo, sem a ficha em inglês). Sem o kit `imagem`, SHALL responder 422 sem enfileirar nada.

#### Scenario: Só as que faltam (teste automatizado)
- **WHEN** a série tem a "Ana" com referência aprovada, o "Léo" sem nada e a "Cabana" sem a ficha em inglês
- **THEN** a resposta traz 4 jobs do "Léo" e a "Cabana" em `puladas`, e nenhum job da "Ana"

### Requirement: Referências que a cena consulta
A imagem da cena SHALL consultar as referências aprovadas das fichas presentes e do cenário da cena, até 4, nesta ordem: o personagem que fala, os outros personagens presentes pela ordem de criação, o cenário e os objetos. Ficha sem referência aprovada SHALL entrar só pelo texto. Passando de 4, as últimas da ordem SHALL ficar de fora das imagens e continuar no texto.

#### Scenario: Ordem e limite (teste automatizado)
- **WHEN** a cena tem presentes "Ana" (falante), "Léo", "Bia" e o objeto "Ovo", o cenário "Cabana", e todas as fichas têm referência aprovada
- **THEN** as referências usadas são Ana, Léo, Bia e Cabana, nessa ordem, e o Ovo fica só no texto

#### Scenario: Ficha sem referência (teste automatizado)
- **WHEN** a cena tem "Ana" com referência aprovada e "Léo" sem
- **THEN** só a referência da Ana é usada, e a ficha em inglês do Léo continua no prompt

### Requirement: Geração da cena não espera as referências
A geração de imagem do episódio ou da cena SHALL NOT ser recusada por faltar referência aprovada: a cena sem referência SHALL ser gerada só pelo texto. O estado de render da cena SHALL trazer as referências que a cena consulta (nome, tipo e URL) e as fichas presentes sem referência aprovada.

#### Scenario: Episódio sem nenhuma referência (teste automatizado)
- **WHEN** o pendente de um episódio é gerado numa série sem referência aprovada
- **THEN** a resposta não é recusa, os jobs de imagem são enfileirados sem referências, e o estado de cada cena lista as fichas presentes como sem referência

#### Scenario: Mesmo personagem em cenas diferentes (verificação na tela)
- **WHEN** o usuário aprova a referência de um personagem e gera três cenas em que ele aparece, em lugares diferentes
- **THEN** o rosto, o cabelo e a roupa do personagem são os da referência nas três imagens
