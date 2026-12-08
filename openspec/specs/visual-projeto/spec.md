# visual-projeto Specification

## Purpose
Visual pronto do projeto: o usuário escolhe "Desenho animado 2D", "Animação 3D", "Realista" ou "Livro ilustrado", e o app ajusta checkpoint, estilo, movimento do vídeo e duração das cenas, sem expor esses termos técnicos.

## Requirements

### Requirement: Visuais do projeto
O sistema SHALL oferecer os visuais `desenho_2d` (SDXL Base + LoRA Cute Cartoon, movimento suave), `animacao_3d` (SDXL Base + LoRA Render 3D, movimento por IA LTX), `realista` (RealVisXL, sem LoRA, movimento por IA LTX) e `livro_ilustrado` (SDXL Base + LoRA Aquarela, movimento suave). `GET /api/visuais` SHALL devolver cada um com `id`, `nome`, `descricao` em pt-BR, os ids do catálogo que ele usa e os que faltam instalar, com o tamanho total do que falta.

#### Scenario: Lista com o que falta (teste automatizado)
- **WHEN** só o SDXL Base e a Aquarela estão instalados
- **THEN** `livro_ilustrado` vem sem faltas, e `realista` traz o RealVisXL como faltando, com o tamanho dele

### Requirement: Aplicar o visual
O projeto SHALL guardar `visual` (um dos ids ou `personalizado`). Criar ou salvar o projeto com um `visual` SHALL gravar junto o checkpoint, o estilo, o modo e o modelo de movimento do visual. Mudar checkpoint, estilo ou modo de vídeo em "Avançado" SHALL gravar `visual` como `personalizado`. As imagens e vídeos já gerados SHALL ficar desatualizados pela assinatura, sem nada ser refeito sozinho.

#### Scenario: Escolher Animação 3D (teste automatizado)
- **WHEN** o cliente salva o projeto com `visual: "animacao_3d"`
- **THEN** o projeto fica com o checkpoint do SDXL Base, o estilo `3d_render_style_xl.safetensors`, `modo_video` `movimento` e `modelo_movimento` `ltx`

#### Scenario: Ajuste no Avançado (teste automatizado)
- **WHEN** o projeto em `livro_ilustrado` é salvo com outro estilo
- **THEN** o `visual` passa a `personalizado`, e o estilo novo é gravado

#### Scenario: Troca marca para refazer (teste automatizado)
- **WHEN** uma cena tem imagem gerada em `livro_ilustrado` e o visual muda para `desenho_2d`
- **THEN** o estado de render traz a imagem da cena como desatualizada, e nenhum job é criado

### Requirement: Faixa de duração da cena
A faixa de `duracao_s` das cenas SHALL vir do modo de vídeo do projeto: movimento suave (`ken_burns`) de 3 a 12 s, pedindo ao modelo de 4 a 12; movimento por IA (`movimento`) de 3 a 6 s. `GET /api/projetos/:id` SHALL devolver a faixa (`duracao_min`, `duracao_max`).

#### Scenario: Faixa pelo modo (teste automatizado)
- **WHEN** um projeto está em `ken_burns` e outro em `movimento`
- **THEN** o primeiro devolve a faixa 3 a 12 e o segundo, 3 a 6

### Requirement: Visual na tela
O passo Técnica do wizard e a aba Configurações SHALL mostrar os visuais como cards com nome e descrição, o escolhido em destaque. Um visual com modelos faltando SHALL mostrar "Precisa baixar N MB/GB" e o botão "Baixar agora", que instala os itens que faltam com o progresso. Salvar SHALL ser permitido mesmo com faltas; a geração de imagem SHALL continuar recusando sem o checkpoint, como hoje.

#### Scenario: Visual com download (teste automatizado)
- **WHEN** o usuário escolhe "Realista" sem o RealVisXL instalado
- **THEN** o card mostra "Precisa baixar 6,5 GB" e "Baixar agora", que chama a instalação do RealVisXL

#### Scenario: Escolher pelo card (verificação na tela)
- **WHEN** o usuário escolhe "Livro ilustrado" na aba Configurações, salva e gera a imagem de uma cena
- **THEN** a imagem sai em aquarela, sem ele ter escolhido checkpoint nem estilo
