## MODIFIED Requirements

### Requirement: Visuais do projeto
O sistema SHALL oferecer os visuais `desenho_2d` e `livro_ilustrado` (sem vídeo IA) e `animacao_3d` e `realista` (com vídeo IA), todos gerando a imagem com o FLUX.2 klein 4B e um texto de estilo próprio de cada visual no prompt; `personalizado` SHALL permitir vídeo IA. Cada visual SHALL exigir os kits `imagem` e `base` e, quando permite vídeo IA, também o kit `video_ia`. `GET /api/visuais` SHALL devolver cada um com `id`, `nome`, `descricao` em pt-BR, `video_ia` (booleano), os kits que ele usa, os que faltam instalar e o tamanho total do que falta.

#### Scenario: Lista com o que falta (teste automatizado)
- **WHEN** só os kits `imagem` e `base` estão instalados
- **THEN** `livro_ilustrado` vem com `video_ia: false` e sem faltas, e `realista` vem com `video_ia: true` e traz o kit `video_ia` como faltando, com o tamanho dele

#### Scenario: Base sempre exigido (teste automatizado)
- **WHEN** só o kit `imagem` está instalado
- **THEN** todos os visuais trazem o kit `base` como faltando

#### Scenario: Kit de imagem a completar (teste automatizado)
- **WHEN** o disco tem o `qwen_3_4b` e não tem o FLUX.2 klein nem o `flux2-vae`
- **THEN** todos os visuais trazem o kit `imagem` como faltando, com o tamanho do que falta baixar

#### Scenario: Baixar agora pelo card (verificação na tela)
- **WHEN** o usuário escolhe `animacao_3d` no passo Técnica sem o kit `video_ia` e clica em "Baixar agora"
- **THEN** o kit começa a baixar com progresso no card, e o card deixa de mostrar a falta ao terminar

## ADDED Requirements

### Requirement: Faixa de duração da cena pelo visual
A faixa de `duracao_s` das cenas SHALL vir do visual do projeto: visual sem vídeo IA de 3 a 12 s, pedindo ao modelo de 4 a 12; visual com vídeo IA de 3 a 6 s. `GET /api/projetos/:id` SHALL devolver a faixa (`duracao_min`, `duracao_max`).

#### Scenario: Faixa pelo visual (teste automatizado)
- **WHEN** um projeto está em `livro_ilustrado` e outro em `realista`
- **THEN** o primeiro devolve a faixa 3 a 12 e o segundo, 3 a 6

### Requirement: Visual gravado no projeto
O projeto SHALL guardar `visual` (um dos ids ou `personalizado`), e a leitura do projeto SHALL trazer `video_ia` do visual; o texto de estilo do visual entra no prompt da imagem no render. As imagens e vídeos já gerados SHALL ficar desatualizados pela assinatura, sem nada ser refeito sozinho. Trocar para um visual sem vídeo IA SHALL NOT mudar o `tipo` gravado das cenas; as cenas `video_ia` SHALL ser desenhadas como imagem animada.

#### Scenario: Escolher Animação 3D (teste automatizado)
- **WHEN** o cliente salva o projeto com `visual: "animacao_3d"`
- **THEN** a leitura do projeto traz `visual` `animacao_3d` e `video_ia: true`, sem `modo_video`

#### Scenario: Troca marca para refazer (teste automatizado)
- **WHEN** uma cena tem imagem gerada em `livro_ilustrado` e o visual muda para `desenho_2d`
- **THEN** o estado de render traz a imagem da cena como desatualizada, e nenhum job é criado

## REMOVED Requirements

### Requirement: Aplicar o visual
**Reason**: o visual não grava mais modo nem modelo de movimento, e o ajuste do modo de vídeo em "Avançado" sai (design D9).
**Migration**: ver "Visual gravado no projeto"; `personalizado` continua aceito.

### Requirement: Faixa de duração da cena
**Reason**: a faixa vinha do `modo_video`, que sai do projeto (design D9).
**Migration**: a faixa passa a vir do visual, em "Faixa de duração da cena pelo visual".
