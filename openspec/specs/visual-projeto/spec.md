# visual-projeto Specification

## Purpose
Visual pronto do projeto: o usuário escolhe "Desenho animado 2D", "Animação 3D", "Realista" ou "Livro ilustrado", e o app ajusta o texto de estilo da imagem, o movimento do vídeo, a duração das cenas e os kits necessários, sem expor esses termos técnicos.

## Requirements

### Requirement: Visuais do projeto
O sistema SHALL oferecer os visuais `desenho_2d` (movimento suave), `animacao_3d` (movimento por IA), `realista` (movimento por IA) e `livro_ilustrado` (movimento suave), todos gerando a imagem com o FLUX.2 klein 4B e um texto de estilo próprio de cada visual no prompt. Cada visual SHALL exigir o kit `imagem` e, quando usa movimento por IA, também o kit `video_ia`. `GET /api/visuais` SHALL devolver cada um com `id`, `nome`, `descricao` em pt-BR, os kits que ele usa, os que faltam instalar e o tamanho total do que falta.

#### Scenario: Lista com o que falta (teste automatizado)
- **WHEN** só o kit `imagem` está instalado
- **THEN** `livro_ilustrado` vem sem faltas, e `realista` traz o kit `video_ia` como faltando, com o tamanho dele

#### Scenario: Kit de imagem a completar (teste automatizado)
- **WHEN** o disco tem o `qwen_3_4b` e não tem o FLUX.2 klein nem o `flux2-vae`
- **THEN** todos os visuais trazem o kit `imagem` como faltando, com o tamanho do que falta baixar

#### Scenario: Baixar agora pelo card (verificação na tela)
- **WHEN** o usuário escolhe `animacao_3d` no passo Técnica sem o kit `video_ia` e clica em "Baixar agora"
- **THEN** o kit começa a baixar com progresso no card, e o card deixa de mostrar a falta ao terminar

### Requirement: Aplicar o visual
O projeto SHALL guardar `visual` (um dos ids ou `personalizado`). Criar ou salvar o projeto com um `visual` SHALL gravar junto o modo e o modelo de movimento do visual; o texto de estilo do visual entra no prompt da imagem no render. Mudar o modo de vídeo em "Avançado" SHALL gravar `visual` como `personalizado`. As imagens e vídeos já gerados SHALL ficar desatualizados pela assinatura, sem nada ser refeito sozinho.

#### Scenario: Escolher Animação 3D (teste automatizado)
- **WHEN** o cliente salva o projeto com `visual: "animacao_3d"`
- **THEN** o projeto fica com `modo_video` `movimento` e `modelo_movimento` `wan`

#### Scenario: Ajuste no Avançado (teste automatizado)
- **WHEN** o projeto em `livro_ilustrado` é salvo com `modo_video` `movimento`
- **THEN** o `visual` passa a `personalizado`, e o modo novo é gravado

#### Scenario: Troca marca para refazer (teste automatizado)
- **WHEN** uma cena tem imagem gerada em `livro_ilustrado` e o visual muda para `desenho_2d`
- **THEN** o estado de render traz a imagem da cena como desatualizada, e nenhum job é criado

### Requirement: Faixa de duração da cena
A faixa de `duracao_s` das cenas SHALL vir do modo de vídeo do projeto: movimento suave (`ken_burns`) de 3 a 12 s, pedindo ao modelo de 4 a 12; movimento por IA (`movimento`) de 3 a 6 s. `GET /api/projetos/:id` SHALL devolver a faixa (`duracao_min`, `duracao_max`).

#### Scenario: Faixa pelo modo (teste automatizado)
- **WHEN** um projeto está em `ken_burns` e outro em `movimento`
- **THEN** o primeiro devolve a faixa 3 a 12 e o segundo, 3 a 6

### Requirement: Visual na tela
O passo Técnica do wizard e a aba Configurações SHALL mostrar os visuais como cards com nome e descrição, o escolhido em destaque. Um visual com kits faltando SHALL mostrar "Precisa baixar N MB/GB" com os nomes dos kits e o botão "Baixar agora", que instala os kits que faltam com o progresso. Salvar SHALL ser permitido mesmo com faltas; a geração de imagem SHALL recusar sem o kit `imagem`.

#### Scenario: Visual com download (teste automatizado)
- **WHEN** o usuário escolhe "Realista" sem o kit `video_ia` instalado
- **THEN** o card mostra "Precisa baixar" com o tamanho e o nome do kit "Vídeo por IA", e "Baixar agora" chama a instalação do kit `video_ia`

#### Scenario: Escolher pelo card (verificação na tela)
- **WHEN** o usuário escolhe "Livro ilustrado" na aba Configurações, salva e gera a imagem de uma cena
- **THEN** a imagem sai em aquarela, sem ele ter escolhido modelo nem estilo
