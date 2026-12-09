## ADDED Requirements

### Requirement: Voz automática do personagem pelo VoxCPM2
Todo personagem criado ou completado pelo enredo sem voz SHALL receber uma voz do VoxCPM2 pela regra "Rodízio de vozes por gênero e faixa". Com o banco de vozes vazio, SHALL ficar sem voz. O banco SHALL ser o das vozes do VoxCPM2 do workspace, mesmo com o motor desligado no momento. O campo `provedor_elenco` SHALL deixar de existir no contrato do projeto.

#### Scenario: Personagem novo com voz do gênero (teste automatizado)
- **WHEN** o enredo cria o personagem masculino adulto "Rui" e o workspace tem as vozes padrão
- **THEN** "Rui" é criado com `voz: "voxcpm/padrao-adulto_m1"`. Com o banco vazio, é criado sem voz

#### Scenario: Criança do enredo com voz infantil (teste automatizado)
- **WHEN** o enredo cria o personagem masculino "Léo" com `faixa_etaria: "crianca"` e o workspace tem as vozes padrão
- **THEN** "Léo" é criado com uma voz `voxcpm/padrao-crianca_m*`

#### Scenario: Voz criada pelo usuário entra no rodízio (teste automatizado)
- **WHEN** o workspace tem só uma voz desenhada pelo usuário, feminina e idosa, e o enredo cria a avó "Dita"
- **THEN** "Dita" recebe essa voz

#### Scenario: Banco vazio (teste automatizado)
- **WHEN** o workspace não tem nenhuma voz do VoxCPM2
- **THEN** o personagem é criado sem voz

## REMOVED Requirements

### Requirement: Voz automática do personagem do enredo
**Reason**: Reescrito sem Kokoro e ElevenLabs.
**Migration**: Ver o requisito "Voz automática do personagem pelo VoxCPM2".
