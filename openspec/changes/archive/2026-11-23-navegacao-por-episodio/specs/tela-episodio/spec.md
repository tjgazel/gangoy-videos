# Spec Delta

## Purpose
Tela de edição de um episódio, numa página única: as cenas em cards completos e editáveis, a geração em lote, os dados do episódio e o vídeo final.

## ADDED Requirements

### Requirement: Cabeçalho do episódio
`/projetos/:id/episodios/:n` SHALL mostrar "Episódio N · título", as setas para o episódio anterior e o seguinte, o resumo de passos deste episódio (cenas, voz, imagem e vídeo prontos sobre o total, e o vídeo final) e as ações em lote: "Gerar o que falta", "Gerar vozes", "Gerar imagens" e "Gerar vídeos". O 409 de prompt sem inglês SHALL mostrar o aviso com "Completar as traduções".

#### Scenario: Próximo episódio (teste automatizado)
- **WHEN** o usuário está no episódio 1 e clica na seta para a direita
- **THEN** a rota vira `/projetos/:id/episodios/2`

#### Scenario: Gerar só as vozes (teste automatizado)
- **WHEN** o usuário clica em "Gerar vozes"
- **THEN** a tela chama a mídia do episódio com `tipos: ["voz"]` e aplica os jobs devolvidos na fila

### Requirement: Episódio sem cenas
Um episódio sem cenas SHALL mostrar o resumo, os momentos ou o trecho do documento e "Gerar este episódio", habilitado só com o anterior concluído (senão, o motivo). Com a escrita das cenas em andamento, SHALL mostrar o progresso; com erro, a mensagem e "Gerar de novo este episódio".

#### Scenario: Anterior não concluído (teste automatizado)
- **WHEN** o usuário abre o episódio 2 e o 1 não está concluído
- **THEN** "Gerar este episódio" fica desabilitado com "Conclua o episódio 1 antes"

### Requirement: Cenas em cards completos
As cenas SHALL aparecer numa grade que ocupa a largura toda, com colunas de largura mínima de 440 px. Cada card SHALL trazer:
- a duração e um selo com o que está desatualizado, gerando ou com erro;
- o vídeo da cena com play (sem vídeo, a imagem; sem imagem, um espaço vazio);
- o player da voz com o nome da voz usada;
- o falante e a fala (legenda), editáveis;
- os pares Imagem e Movimento em português e inglês (`campo_bilingue`).

#### Scenario: Card com tudo (teste automatizado)
- **WHEN** a cena 3 tem vídeo, áudio e os quatro prompts
- **THEN** o card mostra o player do vídeo, o player da voz, o falante, a fala e os pares Imagem e Movimento

#### Scenario: Sem vídeo (teste automatizado)
- **WHEN** a cena tem imagem e não tem vídeo
- **THEN** o card mostra a imagem no lugar do vídeo

### Requirement: Ações no card da cena
O card SHALL ter "Salvar", "Gerar voz", "Gerar imagem", "Gerar vídeo" e "Pedir à IA". Os botões de gerar SHALL ficar desabilitados com edição não salva no card. Os pares SHALL manter "Traduzir →", "← Traduzir" e "Tradução desatualizada". Enquanto um job da cena roda, o card SHALL mostrar o progresso e, ao terminar, recarregar a mídia da cena.

#### Scenario: Edição não salva (teste automatizado)
- **WHEN** o usuário muda a fala sem salvar
- **THEN** "Gerar voz", "Gerar imagem" e "Gerar vídeo" ficam desabilitados até salvar

#### Scenario: Tradução no card (teste automatizado)
- **WHEN** o usuário salva o prompt da imagem em português e clica em "Traduzir →"
- **THEN** a tela chama a tradução da cena com `pt_en` e mostra "Traduzindo…" até o job terminar

### Requirement: Dados do episódio
Abaixo das cenas, a tela SHALL mostrar o resumo do episódio, a seção "Vozes deste episódio" (conforme o modo de voz), a memória (recolhível e editável) e "Marcar como concluído" ou "Reabrir", com as mesmas regras de hoje: concluir só com o vídeo final existente e em dia; reabrir só sem cenas no episódio seguinte.

#### Scenario: Concluir bloqueado (teste automatizado)
- **WHEN** o episódio não tem vídeo final
- **THEN** "Marcar como concluído" fica desabilitado com "Exporte o vídeo final do episódio"

### Requirement: Vídeo final do episódio
No fim da página, a tela SHALL ter a linha do tempo das cenas do episódio (miniatura, duração, indicador de áudio), "Exportar episódio" com o progresso, a lista do que falta quando a exportação é recusada, o player do vídeo final com o aviso de desatualizado, os arquivos `.srt`, `.vtt` e `.m4a` e "Abrir pasta" no Electron.

#### Scenario: Exportar com falta (teste automatizado)
- **WHEN** a exportação do episódio é recusada porque a cena 4 não tem vídeo
- **THEN** a seção lista a cena 4 e o que falta nela

#### Scenario: Página na tela larga (verificação na tela)
- **WHEN** o usuário abre o episódio 1 do Gênesis numa tela de 1920 px
- **THEN** as cenas aparecem em 4 ou 5 colunas, e o vídeo final fica no fim da página
