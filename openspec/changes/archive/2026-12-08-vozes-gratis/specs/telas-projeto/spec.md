## MODIFIED Requirements

### Requirement: Teste cego de vozes
A configuração de voz SHALL ter o botão "Testar vozes", que abre um modal com papel,
frase de até 300 caracteres, quatro candidatos e o custo das prévias pagas. Os
candidatos SHALL incluir pelo menos uma voz de cada provedor disponível (Kokoro,
VoxCPM2, ElevenLabs), completando quatro com os provedores locais. Os players SHALL ser
anônimos (A–D) até "Revelar", e a escolha SHALL ser salva pelas rotas existentes. Fechar
sem salvar SHALL NOT alterar nada. Com um provedor indisponível, o modal SHALL avisar e
completar os quatro com os provedores disponíveis.

#### Scenario: Quatro candidatos anônimos (teste automatizado)
- **WHEN** o modal abre com os três provedores disponíveis, gênero `feminino` e voz `adulto`
- **THEN** mostra quatro players A/B/C/D, com pelo menos um Kokoro, um VoxCPM2 e um ElevenLabs, sem revelar nome ou provedor

#### Scenario: Revelar e salvar (teste automatizado)
- **WHEN** o usuário ouve os quatro, clica em "Revelar" e escolhe o candidato B para a Lurdes
- **THEN** o modal mostra quem é B e salva a voz da Lurdes pela rota de personagem

#### Scenario: Custo antes das prévias (teste automatizado)
- **WHEN** os quatro candidatos incluem uma voz ElevenLabs e a frase tem 120 caracteres
- **THEN** o modal mostra o custo estimado antes de gerar e não gera áudio pago sem confirmação

#### Scenario: Provedor ausente (teste automatizado)
- **WHEN** a chave do ElevenLabs não está configurada e o VoxCPM2 está pronto
- **THEN** o modal avisa e oferece quatro candidatos entre Kokoro e VoxCPM2, sem players ElevenLabs

#### Scenario: Teste na tela (verificação na tela)
- **WHEN** o usuário roda o teste com o VoxCPM2 instalado e ouve os quatro candidatos
- **THEN** consegue revelar, escolher e salvar a voz sem sair da tela

## ADDED Requirements

### Requirement: Aviso de pronúncia na cena
A cena com áudio SHALL mostrar o estado da checagem de pronúncia: "ok", "Pronúncia a revisar" (com a semelhança e o trecho divergente) ou "não verificada". Na lista de cenas do episódio, as cenas a revisar SHALL ter um indicador e um filtro "Só pronúncia a revisar".

#### Scenario: Cena a revisar (teste automatizado)
- **WHEN** a cena tem semelhança 0,6 e o trecho "voou" → "vou"
- **THEN** a cena mostra "Pronúncia a revisar", 60% e o trecho divergente

#### Scenario: Filtro de cenas (teste automatizado)
- **WHEN** o episódio tem 10 cenas e 2 estão a revisar, e o filtro é ligado
- **THEN** a lista mostra só as 2 cenas

#### Scenario: Ouvir e regerar (verificação na tela)
- **WHEN** o usuário abre uma cena marcada, ouve o áudio e manda gerar de novo
- **THEN** o novo áudio passa pela checagem e o aviso some se a semelhança atingir o limite
