## MODIFIED Requirements

### Requirement: Aba Configurações
A aba SHALL reunir, num formulário com "Salvar", à vista: o título, a ideia, o visual (cards), o modo de voz, a voz do narrador (`seletor_voz`) e a seção Formato. Em "Avançado", recolhido: o modo de vídeo ("Ken Burns" ou "Wan 2.2 14B") e, com o Wan 2.2 14B, a opção "Usar Ken Burns se faltar memória de vídeo". A aba SHALL NOT ter campo de modelo do Ollama. O documento e as páginas SHALL aparecer só para leitura. Uma ideia diferente SHALL pedir confirmação de que o plano e as cenas serão gerados de novo e, confirmada, gerar o enredo.

#### Scenario: Salvar o modo de vídeo (teste automatizado)
- **WHEN** o usuário abre "Avançado", troca o modo de vídeo para "Wan 2.2 14B" e salva
- **THEN** o projeto é gravado com `modo_video` `movimento` e `visual` `personalizado`

#### Scenario: Ideia nova (teste automatizado)
- **WHEN** o usuário muda a ideia, salva e confirma o aviso
- **THEN** o projeto é gravado com a ideia nova e a geração do enredo é chamada

#### Scenario: Avançado recolhido (teste automatizado)
- **WHEN** o usuário abre a aba
- **THEN** vê os cards de visual e a seção Formato e não vê o modo de vídeo até abrir "Avançado"; aberto o "Avançado", não há campo de modelo do Ollama

### Requirement: Duração do episódio editável
A duração do episódio SHALL ser o campo de minutos (3 a 10) da forma, no editor da seção Formato. Com documento, salvar um valor diferente SHALL pedir confirmação de que a divisão do documento em episódios muda e que o plano e as cenas serão gerados de novo; confirmado, SHALL gravar e gerar o enredo. Sem documento, SHALL gravar e avisar que vale para os episódios ainda não gerados.

#### Scenario: Sem documento (teste automatizado)
- **WHEN** o usuário muda a duração de 5 para 8 na seção Formato de um projeto sem documento e salva
- **THEN** o projeto é gravado com `duracao_min` 8 no formato, sem gerar o enredo, e aparece o aviso dos episódios ainda não gerados

#### Scenario: Com documento (teste automatizado)
- **WHEN** o usuário muda a duração num projeto com documento, salva e confirma
- **THEN** o projeto é gravado com a duração nova e a geração do enredo é chamada; cancelar não grava nada

## ADDED Requirements

### Requirement: Seção Formato na aba Configurações
A seção Formato SHALL mostrar a cópia do formato da série no mesmo editor da tela Formatos (seções, selo de origem em cada campo), com o nome do formato de origem ou "origem apagada". "Recarregar de um formato" SHALL listar os prontos e os da biblioteca e, depois de uma confirmação de que a cópia atual será substituída, gravar com `recarregar_formato_id`.

#### Scenario: Editar a cópia (teste automatizado)
- **WHEN** o usuário muda o tom na seção Formato e salva
- **THEN** o PUT leva o formato com o tom novo, e o selo do tom passa a "você"

#### Scenario: Recarregar com confirmação (teste automatizado)
- **WHEN** o usuário escolhe "Recarregar de um formato" › Lista/Top N e confirma, e depois repete e cancela
- **THEN** o primeiro grava com `recarregar_formato_id` `pronto:lista` e o editor mostra os dados de Lista; o cancelado não grava nada

#### Scenario: Seção Formato na tela (verificação na tela)
- **WHEN** o usuário abre Configurações de uma série criada com Documental narrado
- **THEN** vê a seção Formato com "Documental narrado" como origem, os selos "pronto" nos campos e o botão "Recarregar de um formato"
