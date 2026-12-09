## ADDED Requirements

### Requirement: Nova tentativa automática da voz local
Quando a semelhança ficar abaixo do limite, o sistema SHALL sintetizar de novo, até 2 vezes, e ficar com a melhor tentativa. Cada nova tentativa SHALL usar outra semente do VoxCPM2. Se nenhuma tentativa atingir o limite, a cena SHALL ficar "Pronúncia a revisar".

#### Scenario: Segunda tentativa acerta (teste automatizado)
- **WHEN** a primeira transcrição fica em 0,6 e a segunda em 0,95, numa voz VoxCPM2
- **THEN** o áudio gravado é o da segunda tentativa, feita com outra semente, e a cena fica "ok"

#### Scenario: Esgota as tentativas (teste automatizado)
- **WHEN** as três tentativas ficam abaixo do limite
- **THEN** o áudio gravado é o de maior semelhança e a cena fica "Pronúncia a revisar"

## REMOVED Requirements

### Requirement: Nova tentativa automática nas vozes locais
**Reason**: Reescrito sem Kokoro e ElevenLabs.
**Migration**: Ver o requisito "Nova tentativa automática da voz local".
