# tela-episodio Specification

## Purpose
Tela de edição de um episódio, numa página única: as cenas em cards completos e editáveis, a geração em lote, os dados do episódio e o vídeo final.

## Requirements

### Requirement: Cabeçalho do episódio
`/projetos/:id/episodios/:n` SHALL mostrar "Episódio N · título", as setas para o episódio anterior e o seguinte, o resumo de passos deste episódio (cenas, voz, imagem e vídeo prontos sobre o total, e o vídeo final), "Assistir episódio" e "Gerar episódio inteiro" (o que falta em todas as cenas). As ações por tipo ("Gerar vozes", "Gerar imagens", "Gerar vídeos") SHALL ficar em "Avançado". O 409 de prompt sem inglês SHALL mostrar o aviso com "Completar as traduções".

#### Scenario: Próximo episódio (teste automatizado)
- **WHEN** o usuário está no episódio 1 e clica na seta para a direita
- **THEN** a rota vira `/projetos/:id/episodios/2`

#### Scenario: Gerar só as vozes (teste automatizado)
- **WHEN** o usuário abre "Avançado" e clica em "Gerar vozes"
- **THEN** a tela chama a mídia do episódio com `tipos: ["voz"]` e aplica os jobs devolvidos na fila

#### Scenario: Gerar episódio inteiro (teste automatizado)
- **WHEN** o usuário clica em "Gerar episódio inteiro"
- **THEN** a tela chama a mídia do episódio sem `tipos`, e os botões por tipo não aparecem fora de "Avançado"

### Requirement: Episódio sem cenas
Um episódio sem cenas SHALL mostrar o resumo, os momentos ou o trecho do documento e "Gerar este episódio", habilitado só com o pacote do episódio aprovado e o anterior concluído (senão, o motivo: "Aprove o pacote antes" ou "Conclua o episódio N antes"). Com a escrita das cenas em andamento, SHALL mostrar o progresso; com erro, a mensagem e "Gerar de novo este episódio".

#### Scenario: Anterior não concluído (teste automatizado)
- **WHEN** o usuário abre o episódio 2 e o 1 não está concluído
- **THEN** "Gerar este episódio" fica desabilitado com "Conclua o episódio 1 antes"

#### Scenario: Pacote não aprovado (teste automatizado)
- **WHEN** o usuário abre o episódio 1 sem cenas e com o pacote em rascunho
- **THEN** "Gerar este episódio" fica desabilitado com "Aprove o pacote antes"

### Requirement: Dados do episódio
Abaixo das cenas, a tela SHALL mostrar o resumo do episódio, a seção "Vozes deste episódio" (conforme o modo de voz), a memória (recolhível e editável) e "Marcar como concluído" ou "Reabrir", com as mesmas regras de hoje: concluir só com o vídeo final existente e em dia; reabrir só sem cenas no episódio seguinte.

#### Scenario: Concluir bloqueado (teste automatizado)
- **WHEN** o episódio não tem vídeo final
- **THEN** "Marcar como concluído" fica desabilitado com "Exporte o vídeo final do episódio"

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

### Requirement: Card de cena simples
As cenas SHALL aparecer numa grade fluida (largura mínima de 440 px). Cada card SHALL mostrar a duração, um selo único de estado ("Pronta", "Falta gerar", "Desatualizada", "Gerando" com progresso ou "Erro" com a mensagem), o player da cena, a fala (legenda) e quem fala, editáveis, com "Salvar", "Gerar cena" e "Pedir à IA". Em "Avançado", recolhido, SHALL ficar o resto: os pares Imagem e Movimento em português e inglês com a tradução, a duração e "Gerar voz", "Gerar imagem" e "Gerar vídeo".

#### Scenario: Card recolhido (teste automatizado)
- **WHEN** a tela mostra uma cena com tudo gerado
- **THEN** o card mostra o player, a fala, o falante, "Gerar cena" e "Pedir à IA", e os pares de prompt só aparecem ao abrir "Avançado"

#### Scenario: Selo único (teste automatizado)
- **WHEN** a cena tem voz pronta e imagem desatualizada
- **THEN** o card mostra só o selo "Desatualizada"

### Requirement: Prévia da cena com voz e legenda
O play do card SHALL tocar o vídeo da cena (ou a imagem, sem vídeo) junto com o áudio da voz e mostrar por cima a legenda da prévia do episódio, trocando de legenda no tempo certo. Sem áudio, SHALL tocar só o vídeo e mostrar a fala inteira.

#### Scenario: Legenda no tempo (teste automatizado)
- **WHEN** a cena tem duas legendas (0 a 4,5 s e 4,5 a 9 s) e o player está em 5 s
- **THEN** a legenda mostrada é a segunda

#### Scenario: Ouvir e ver juntos (verificação na tela)
- **WHEN** o usuário dá play numa cena com vídeo e voz
- **THEN** ouve a voz, vê o vídeo e lê a legenda, que acompanha a fala

### Requirement: Gerar cena no card
"Gerar cena" SHALL chamar a rota de gerar a cena, que faz só o que falta ou está desatualizado. Com tudo em dia, o botão SHALL virar "Gerar de novo" e pedir confirmação antes de refazer tudo. Com edição não salva, SHALL ficar desabilitado com "Salve para gerar".

#### Scenario: Gerar o que falta (teste automatizado)
- **WHEN** a cena tem a imagem desatualizada e o usuário clica em "Gerar cena"
- **THEN** a tela chama a rota de gerar a cena sem `refazer` e aplica os jobs na fila

#### Scenario: Gerar de novo com confirmação (teste automatizado)
- **WHEN** a cena está em dia, o usuário clica em "Gerar de novo" e confirma
- **THEN** a tela chama a rota com `refazer: true`; cancelar não chama nada

### Requirement: Assistir episódio
"Assistir episódio" SHALL tocar o episódio no player do Estúdio a partir da linha do tempo, com as cenas, a narração e a legenda palavra a palavra exatamente como no render final. Cena com visual `espera` SHALL aparecer como uma tela de espera com "Cena N ainda não gerada", pelo tempo da cena. O player SHALL ter play, pausa, cena anterior e seguinte, e mostrar "Cena N de M" pela cena sob a agulha.

#### Scenario: Sequência com cena faltando (teste automatizado)
- **WHEN** a linha do tempo tem 3 cenas e a 2 tem visual `espera`
- **THEN** o player mostra a espera "Cena 2 ainda não gerada" no intervalo da cena 2 e "Cena 3 de 3" depois dele

#### Scenario: Assistir antes de exportar (verificação na tela)
- **WHEN** o usuário clica em "Assistir episódio" no episódio 1 de uma série com linha do tempo montada
- **THEN** as cenas tocam em sequência, cortando na fala, com voz e legenda queimada, sem ele ter exportado nada

### Requirement: Seção Pacote do episódio
A tela do episódio SHALL ter, acima das cenas, a seção "Pacote". Sem pacote, SHALL mostrar "Gerar pacote" com um campo opcional de instrução; com o job de pacote em andamento, o progresso; com erro, a mensagem e "Gerar de novo". Aprovado, o pacote SHALL ficar recolhido num resumo com o título, a promessa e a miniatura da capa, com "Editar" e "Gerar de novo" (com confirmação de que a aprovação será desfeita).

#### Scenario: Sem pacote (teste automatizado)
- **WHEN** o pacote vem com `estado` `sem` e o usuário escreve uma instrução e clica em "Gerar pacote"
- **THEN** a tela pede a geração com a instrução e mostra o progresso do job

#### Scenario: Gerar de novo com confirmação (teste automatizado)
- **WHEN** o pacote está aprovado e o usuário clica em "Gerar de novo"
- **THEN** a tela pede confirmação dizendo que a aprovação será desfeita, e só chama a geração depois de confirmar

#### Scenario: Pacote antes do roteiro (verificação na tela)
- **WHEN** o usuário aprova o plano de uma série e abre o episódio 1
- **THEN** a seção Pacote mostra a geração em andamento e depois os 5 títulos, a promessa e a capa, e as cenas só começam a ser escritas depois de "Aprovar e escrever o roteiro"

### Requirement: Rascunho do pacote na tela
Em rascunho, a seção Pacote SHALL mostrar as variações de título para escolher uma, o campo para escrever o título com o contador de caracteres (limite 100, aviso acima de 70), a promessa, o conceito e o texto da capa (contador até 28), o prompt da imagem em "Avançado" e os títulos das referências em "Exemplos das referências". "Aprovar e escrever o roteiro" SHALL ficar habilitado só com título, promessa, conceito e texto da capa preenchidos; senão, com o motivo.

#### Scenario: Escolher e aprovar (teste automatizado)
- **WHEN** o usuário escolhe a segunda variação e clica em "Aprovar e escrever o roteiro"
- **THEN** a tela salva o título, chama a aprovação, aplica na fila o job devolvido e a seção fica recolhida com o título escolhido

#### Scenario: Aprovação bloqueada (teste automatizado)
- **WHEN** o pacote em rascunho não tem título escolhido
- **THEN** "Aprovar e escrever o roteiro" fica desabilitado com "Escolha um título"

### Requirement: Aviso de roteiro desatualizado
Com `roteiro_desatualizado` verdadeiro, a seção Pacote SHALL mostrar o aviso "O roteiro foi escrito com outro título ou promessa" e "Gerar de novo este episódio".

#### Scenario: Roteiro desatualizado (teste automatizado)
- **WHEN** o pacote vem com `roteiro_desatualizado` verdadeiro
- **THEN** a seção mostra o aviso e "Gerar de novo este episódio"

### Requirement: Capa na seção Pacote
A seção Pacote SHALL mostrar a prévia da capa composta, ou o espaço vazio com "Gerar capa" quando não existe. SHALL oferecer "Outra versão" (imagem nova), "Atualizar texto" (só recompõe, visível com a capa desatualizada) e, no Electron, "Abrir pasta". Com o job de capa em andamento, SHALL mostrar o progresso no lugar da prévia. "Gerar capa" SHALL ficar desabilitado sem prompt ou sem texto da capa, com o motivo.

#### Scenario: Gerar a capa (teste automatizado)
- **WHEN** o usuário clica em "Gerar capa" num pacote com prompt e texto
- **THEN** a tela pede a capa com `modo` `imagem`, aplica o job na fila e, ao fim dele, mostra a prévia

#### Scenario: Só o texto (teste automatizado)
- **WHEN** a capa vem com `desatualizada` verdadeiro e o usuário clica em "Atualizar texto"
- **THEN** a tela pede a capa com `modo` `texto`

### Requirement: Descrição e tags na seção Pacote
Com cenas no episódio e pacote aprovado, a seção Pacote SHALL mostrar o bloco "Descrição e tags": "Gerar descrição e tags" (ou "Gerar de novo"), a descrição editável com o contador até 5.000 caracteres, as tags editáveis com o contador da soma até 500, "Salvar" e os botões "Copiar título", "Copiar descrição" e "Copiar tags". Sem cenas, o bloco SHALL mostrar "Disponível depois do roteiro".

#### Scenario: Copiar as tags (teste automatizado)
- **WHEN** o pacote tem as tags "rio", "mistério" e "história" e o usuário clica em "Copiar tags"
- **THEN** a área de transferência recebe "rio, mistério, história"

#### Scenario: Episódio sem cenas (teste automatizado)
- **WHEN** o episódio tem pacote aprovado e nenhuma cena
- **THEN** o bloco mostra "Disponível depois do roteiro" e não oferece "Gerar descrição e tags"

#### Scenario: Descrição no idioma do canal (verificação na tela)
- **WHEN** o usuário gera a descrição e as tags de um episódio com cenas num canal `pt`
- **THEN** a descrição sai em português do Brasil, começa pela promessa do vídeo, e as tags aparecem editáveis com a soma abaixo de 500

### Requirement: Referências no card da cena
O card da cena SHALL mostrar, junto do player, as miniaturas das referências que a cena consulta, com o nome de cada ficha, e a lista das fichas presentes sem referência aprovada, só como aviso: a geração da cena SHALL continuar disponível. Cena sem fichas presentes SHALL não mostrar essa área.

#### Scenario: Miniaturas e faltas (teste automatizado)
- **WHEN** o estado da cena traz as referências da "Ana" e da "Cabana" e o "Léo" sem referência
- **THEN** o card mostra as duas miniaturas com os nomes e o texto "Sem referência: Léo", e o botão de gerar a cena continua habilitado

#### Scenario: Cena sem fichas (teste automatizado)
- **WHEN** o estado da cena vem sem referências e sem fichas presentes
- **THEN** o card não mostra a área de referências
