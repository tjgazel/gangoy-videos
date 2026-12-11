## MODIFIED Requirements

### Requirement: Estilo de cena guardado
`estilo_cena` SHALL ter `proporcao_grafico` (0 a 0,5), `proporcao_video_ia` (0 a 0,3), `graficos` (subconjunto de `cartela`, `numero`, `citacao` e `lista`), `clima_musica` (até 160) e `efeitos` (`nenhum`, `poucos` ou `frequentes`). Ele SHALL ser gravado e editável e, na cópia do formato da série, SHALL guiar a escrita das cenas: os tipos e os tetos de gráfico e de vídeo IA, os modelos de gráfico, o clima da música e a quantidade de efeitos (specs `enredo-cenas` e `trilha-sonora`).

#### Scenario: Estilo gravado (teste automatizado)
- **WHEN** um formato é gravado com `graficos` ["cartela", "numero"] e `efeitos` `poucos`
- **THEN** a leitura devolve os mesmos valores; com `graficos` ["mapa"], a resposta é 400

#### Scenario: Estilo da série no prompt (teste automatizado)
- **WHEN** o prompt do bloco é montado numa série cuja cópia do formato tem `graficos` ["cartela", "lista"], `proporcao_video_ia` 0 e `clima_musica` "Trilha animada"
- **THEN** o prompt oferece os gráficos `cartela` e `lista`, não oferece `video_ia` e traz "Trilha animada" como clima geral

#### Scenario: Estilo do formato no episódio (verificação na tela)
- **WHEN** o usuário cria uma série com o formato Lista/Top N num visual `realista` e gera o episódio 1
- **THEN** o episódio tem cartelas e itens de lista com a marca do canal, poucas cenas de vídeo IA e poucos efeitos, e a música segue o clima animado
