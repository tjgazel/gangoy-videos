## ADDED Requirements

### Requirement: Alerta de personagem sem voz
No modo "personagens", a tela do episódio SHALL mostrar um alerta enquanto algum personagem do projeto estiver sem voz, com os nomes e um botão que leva à escolha das vozes. O cartão do personagem sem voz SHALL mostrar o chip "Sem voz" e o botão "Criar voz", que abre o "Criar voz" já com o gênero e a faixa do personagem; a voz salva ali SHALL ser atribuída ao personagem.

#### Scenario: Alerta no episódio (teste automatizado)
- **WHEN** o projeto no modo "personagens" tem "Rui" sem voz
- **THEN** o episódio mostra o alerta citando "Rui"; com todos com voz, ou no modo "narrado", o alerta some

#### Scenario: Criar voz pelo cartão (teste automatizado)
- **WHEN** o editor clica em "Criar voz" no cartão de "Rui" (masculino, idoso) e salva uma voz
- **THEN** o modal abre com gênero masculino e faixa idoso, e "Rui" passa a usar a voz salva

### Requirement: Áudio e vídeo bloqueados sem voz
Enquanto houver personagem sem voz no modo "personagens", os botões de gerar áudio, gerar vídeo, gerar o episódio inteiro, gerar a mídia da cena e exportar SHALL ficar desativados, com o motivo "Falta voz para: <nomes>". Os botões de imagem SHALL continuar ativos.

#### Scenario: Botões desativados (teste automatizado)
- **WHEN** o episódio de um projeto com "Rui" sem voz é aberto
- **THEN** os botões de áudio, vídeo, episódio inteiro e exportar estão desativados com o motivo, e o de imagens está ativo

#### Scenario: Verificação na tela
- **WHEN** o editor cria a voz de "Rui" pelo cartão e volta ao episódio
- **THEN** o alerta some e os botões de áudio e vídeo voltam a funcionar

### Requirement: Voz em uso indisponível no seletor
O seletor de voz de um personagem SHALL mostrar as vozes que outro personagem ou o narrador do mesmo projeto já usa como indisponíveis, com o nome do dono, sem permitir escolhê-las.

#### Scenario: Voz de outro personagem (teste automatizado)
- **WHEN** "Ana" usa `voxcpm/padrao-adulto_f1` e o editor abre o seletor de "Bia"
- **THEN** essa voz aparece desativada com "em uso por Ana"
