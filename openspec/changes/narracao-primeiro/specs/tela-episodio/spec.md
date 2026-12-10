# Spec Delta

## MODIFIED Requirements

### Requirement: Assistir episódio
"Assistir episódio" SHALL tocar o episódio no player do Estúdio a partir da linha do tempo, com as cenas, a narração e a legenda palavra a palavra exatamente como no render final. Cena com visual `espera` SHALL aparecer como uma tela de espera com "Cena N ainda não gerada", pelo tempo da cena. O player SHALL ter play, pausa, cena anterior e seguinte, e mostrar "Cena N de M" pela cena sob a agulha.

#### Scenario: Sequência com cena faltando (teste automatizado)
- **WHEN** a linha do tempo tem 3 cenas e a 2 tem visual `espera`
- **THEN** o player mostra a espera "Cena 2 ainda não gerada" no intervalo da cena 2 e "Cena 3 de 3" depois dele

#### Scenario: Assistir antes de exportar (verificação na tela)
- **WHEN** o usuário clica em "Assistir episódio" no episódio 1 de uma série com linha do tempo montada
- **THEN** as cenas tocam em sequência, cortando na fala, com voz e legenda queimada, sem ele ter exportado nada

### Requirement: Vídeo final do episódio
O Estúdio SHALL ter "Exportar episódio" com o progresso, a lista do que falta quando a exportação é recusada, o player do vídeo final com o aviso de desatualizado, os arquivos `.srt`, `.vtt` e `.m4a`, a loudness medida e "Abrir pasta" no Electron.

#### Scenario: Exportar com falta (teste automatizado)
- **WHEN** a exportação do episódio é recusada porque a linha do tempo está desatualizada
- **THEN** a seção lista a falta e oferece "Remontar linha do tempo"

#### Scenario: Final com volume medido (teste automatizado)
- **WHEN** o estado da montagem traz o final do episódio com `lufs: -14.1`
- **THEN** a seção mostra o player do final e "-14,1 LUFS"

#### Scenario: Página na tela larga (verificação na tela)
- **WHEN** o usuário abre o episódio 1 de uma série numa tela de 1920 px
- **THEN** a seção do vídeo final fica no Estúdio, abaixo da linha do tempo, com o player do final e os arquivos ao lado
