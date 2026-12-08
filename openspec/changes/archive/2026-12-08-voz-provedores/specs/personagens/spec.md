# Spec Delta

## MODIFIED Requirements

### Requirement: Voz automática do personagem do enredo
Todo personagem criado ou completado pelo enredo que esteja sem voz SHALL receber uma
voz pela regra de voz por gênero e faixa etária; com o banco de vozes vazio, SHALL ficar
sem voz. Por padrão, o elenco automático SHALL escolher apenas vozes Kokoro. Com
`provedor_elenco = "nuvem"` no projeto, o elenco SHALL poder escolher uma voz
ElevenLabs; nesse caso, o projeto SHALL ficar com custo pendente e a síntese em lote
SHALL exigir confirmação explícita antes de gerar áudio pago.

#### Scenario: Personagem novo com voz do gênero (teste automatizado)
- **WHEN** o enredo cria o personagem masculino "Rui" e o banco tem `kokoro/pf_dora` e `kokoro/pm_alex`
- **THEN** "Rui" é criado com `voz: "kokoro/pm_alex"`; com o banco vazio, é criado sem voz

#### Scenario: Elenco local por padrão (teste automatizado)
- **WHEN** o enredo cria o personagem masculino "Rui" e o catálogo tem `kokoro/pm_alex` e `eleven/abc123`, com o projeto em `provedor_elenco = "local"`
- **THEN** "Rui" recebe uma voz Kokoro, nunca a voz ElevenLabs

#### Scenario: Elenco na nuvem com opt-in (teste automatizado)
- **WHEN** o projeto está em `provedor_elenco = "nuvem"` e o catálogo tem as duas opções
- **THEN** o elenco pode escolher uma voz ElevenLabs e o projeto fica com custo pendente de confirmação

#### Scenario: Criança do enredo com voz infantil (teste automatizado)
- **WHEN** o enredo cria o personagem masculino "Léo" com `faixa_etaria: "crianca"` e o catálogo tem `kokoro/pm_alex` e `kokoro/pm_alex@tom+3`
- **THEN** "Léo" é criado com a voz infantil `kokoro/pm_alex@tom+3`

#### Scenario: Banco vazio (teste automatizado)
- **WHEN** o catálogo não tem nenhuma voz
- **THEN** o personagem é criado sem voz
