## Purpose
Gráficos programáticos de cena (cartela, número, citação e item de lista), desenhados no vídeo com a identidade visual do canal, sem gerar imagem nem vídeo por IA.

## ADDED Requirements

### Requirement: Modelos de gráfico e seus campos
Uma cena do tipo `grafico` SHALL guardar em `grafico` um objeto com `modelo` e os campos do modelo: `cartela` { `titulo`, `subtitulo`? }, `numero` { `valor`, `rotulo`, `palavra_gatilho`? }, `citacao` { `texto`, `autor`?, `estilo`: `citacao` | `manchete` } e `lista` { `posicao`, `titulo`, `descricao`?, `palavra_gatilho`? }. Os textos SHALL estar no idioma do canal. Modelo desconhecido ou campo obrigatório ausente SHALL tornar o gráfico inválido.

#### Scenario: Gráfico válido (teste automatizado)
- **WHEN** o contrato valida `{ modelo: "numero", valor: "1914", rotulo: "início da guerra" }`
- **THEN** a validação passa; sem `rotulo`, ou com `modelo: "mapa"`, ela falha citando o campo

#### Scenario: Estilo da citação (teste automatizado)
- **WHEN** o contrato valida uma `citacao` com `estilo: "manchete"` e outra com `estilo: "rodape"`
- **THEN** a primeira passa e a segunda falha citando `estilo`

### Requirement: Entrada do gráfico pela palavra falada
Os modelos `numero` e `lista` SHALL entrar no instante em que a `palavra_gatilho` é falada, pelas palavras da voz da cena. Sem `palavra_gatilho`, ou sem essa palavra na fala, e nos modelos `cartela` e `citacao`, o gráfico SHALL entrar no início da cena.

#### Scenario: Número entra na palavra (teste automatizado)
- **WHEN** a cena começa em 10 s, tem `palavra_gatilho` "1914" e a palavra "1914" começa 1,2 s depois do início da fala
- **THEN** o gráfico entra em 11,2 s; com `palavra_gatilho` "1915", ausente da fala, entra em 10 s

### Requirement: Desenho com a marca do canal
O gráfico SHALL ser desenhado com fundo em gradiente da `cor_principal` do canal e uma textura animada leve, destaque na `cor_destaque`, textos na `fonte_titulos` e, quando o canal tem logo, o logo no canto.

#### Scenario: Cores e fonte da marca (teste automatizado)
- **WHEN** um quadro de uma cartela é desenhado para um canal com `cor_principal` `#102040`, `cor_destaque` `#F5B700`, fonte Bebas Neue e sem logo
- **THEN** o fundo usa `#102040`, o título usa Bebas Neue, o destaque usa `#F5B700` e nenhum logo é desenhado

#### Scenario: Gráficos na tela (verificação na tela)
- **WHEN** o usuário assiste a um episódio com uma cartela, um número, uma citação e um item de lista num canal com logo
- **THEN** os quatro aparecem com as cores, a fonte e o logo do canal, e o número surge quando a palavra é falada

### Requirement: Cena de gráfico sem imagem
Uma cena `grafico` SHALL NOT gerar imagem, vídeo por IA nem vídeo de cena, SHALL NOT consultar referências visuais (spec `referencias-visuais`), com `referencias` e `sem_referencia` vazios no estado de render, e SHALL contar como visual pronto sempre que o gráfico é válido. A cena SHALL manter o `prompt_visual`, para poder voltar a `imagem` ou `video_ia` sem chamar o modelo.

#### Scenario: Gerar a mídia de um gráfico (teste automatizado)
- **WHEN** a mídia de um episódio com uma cena `grafico` sem imagem é pedida
- **THEN** a cena recebe só o job de voz (e o de efeito, se tiver), e nenhum job de imagem ou vídeo

#### Scenario: Gráfico não consulta referências (teste automatizado)
- **WHEN** a cena 4 é `grafico`, tem a "Ana" entre os presentes e a Ana tem referência aprovada
- **THEN** o estado de render da cena 4 traz `referencias` e `sem_referencia` vazios; trocada para `imagem`, passa a trazer a referência da Ana
