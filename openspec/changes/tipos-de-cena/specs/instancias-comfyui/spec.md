## MODIFIED Requirements

### Requirement: Grupo de jobs do ComfyUI
`render_imagem`, `render_referencia` (requisito "Job de candidata no grupo do ComfyUI"), `render_capa`, `render_movimento`, `gerar_musica` e `gerar_efeito` SHALL entrar na fila sem placa fixa, no grupo do ComfyUI. Uma placa livre do grupo SHALL pegar o próximo pendente (interativo antes de batch, depois o mais antigo), salvo quando outra placa ocupada terminaria esse job antes pelo tempo estimado; aí ela SHALL esperar. Ao começar, o job SHALL gravar a placa em `gpu` e usar só a instância dessa placa.

#### Scenario: Duas placas em paralelo (teste automatizado)
- **WHEN** há duas placas no grupo, sem histórico de tempo, e chegam dois `render_imagem`
- **THEN** cada placa executa um, ao mesmo tempo, e cada job grava a sua placa e usa a URL da porta dela

#### Scenario: Placa lenta espera (teste automatizado)
- **WHEN** a placa `0` leva em média 75 s por `render_movimento` e está a 10 s de terminar, a placa `1` leva em média 139 s e está livre, e resta um `render_movimento` pendente
- **THEN** a placa `1` não pega o job, e a placa `0` o executa ao terminar o atual

#### Scenario: Uma placa só (teste automatizado)
- **WHEN** a lista efetiva é `["1"]` e chegam um `render_imagem` e um `render_movimento`
- **THEN** os dois executam na placa `1`, em série

#### Scenario: Música e efeito no grupo (teste automatizado)
- **WHEN** a lista efetiva é `["1"]` e chegam um `gerar_musica` e um `gerar_efeito`
- **THEN** os dois executam na placa `1`, em série, e cada um grava `gpu` `1`
