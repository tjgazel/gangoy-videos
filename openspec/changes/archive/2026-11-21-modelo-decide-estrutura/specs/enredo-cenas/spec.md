# Spec Delta

## Purpose
Estende o enredo com o nível de episódio, o cast descrito pelo modelo, a duração por
cena e o uso de um documento como base da segmentação.

## MODIFIED Requirements

### Requirement: Geração de enredo via Ollama
O módulo de enredo SHALL montar o prompt em pt-BR, chamar o Ollama (injetável) e validar
a resposta com o contrato antes de gravar. O `falante` de cada cena SHALL ser uma string
não vazia ("narrador" ou o nome de um personagem — existentes ou criados pelo modelo).
Em resposta válida SHALL salvar o `enredo`, criar as cenas (substituindo as anteriores)
e sincronizar o cast. Em resposta inválida SHALL registrar o job como `erro` com
`mensagem` e `sugestao` em pt-BR.

#### Scenario: Falante novo vira personagem (F5, teste automatizado)
- **WHEN** um Ollama fake devolve cena com `falante` que ainda não existe no projeto
- **THEN** o job conclui e um personagem com esse nome é criado, sem `erro` de "falante inexistente"

## ADDED Requirements

### Requirement: Episódios do enredo
O enredo SHALL distribuir a história em episódios, cada um com um conjunto de cenas cuja
soma das durações não exceda `max_min_episodio` minutos. O número de episódios SHALL ser
decidido pelo modelo; cada cena gravada SHALL pertencer a um episódio.

#### Scenario: Divisão respeita o teto (F5, teste automatizado)
- **WHEN** um Ollama fake devolve episódios com cenas dentro do teto
- **THEN** cada cena gravada tem o `episodio` correto e nenhum episódio soma mais que `max_min_episodio` minutos

### Requirement: Cenas por episódio
O número de cenas por episódio e no total SHALL ser decidido pelo modelo a partir da
história; `num_cenas` do projeto SHALL ser o total de cenas dos episódios.

#### Scenario: Número de cenas variável (F5, teste automatizado)
- **WHEN** um Ollama fake devolve 2 episódios com 3 e 5 cenas
- **THEN** o projeto registra 8 cenas e `num_cenas` reflete esse total

### Requirement: Duração por cena
Cada cena SHALL carregar `duracao_s` (inteiro 3-6, default 5) decidida pelo modelo, e a
renderização SHALL usar a duração da cena, não a do projeto.

#### Scenario: Duração respeitada na renderização (F5, teste automatizado)
- **WHEN** um Ollama fake devolve cena com `duracao_s: 4`
- **THEN** a cena gravada tem `duracao_s: 4` e o render usa 4 s

### Requirement: Cast do enredo
O JSON do enredo SHALL descrever todos os personagens que falam (nome, `descricao_visual`
e gênero); o sync pós-geração SHALL adicionar apenas os novos e jamais sobrescrever os
existentes.

#### Scenario: Re-geração não sobrescreve (F5, teste automatizado)
- **WHEN** o enredo é gerado de novo e o modelo devolve um personagem já existente com visual diferente
- **THEN** o visual existente (já editado) é mantido e o personagem novo é o único criado

### Requirement: Documento como base
Quando o projeto tem `documento_historia`, o prompt SHALL instruir o modelo a segmentar a
história do documento em episódios sem alterar personagens nem enredo; com descrição
vazia, o modelo usa o documento inteiro.

#### Scenario: Documento segmentado (F5, teste automatizado)
- **WHEN** um projeto tem `documento_historia` e o enredo é gerado
- **THEN** os episódios são derivados do texto do documento e os personagens vêm dele
