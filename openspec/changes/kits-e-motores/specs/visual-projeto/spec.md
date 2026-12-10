## MODIFIED Requirements

### Requirement: Visuais do projeto
O sistema SHALL oferecer os visuais `desenho_2d` (movimento suave), `animacao_3d` (movimento por IA), `realista` (movimento por IA) e `livro_ilustrado` (movimento suave), todos gerando a imagem com o Z-Image Turbo e um texto de estilo próprio de cada visual no prompt. Cada visual SHALL exigir o kit `imagem` e, quando usa movimento por IA, também o kit `video_ia`. `GET /api/visuais` SHALL devolver cada um com `id`, `nome`, `descricao` em pt-BR, os kits que ele usa, os que faltam instalar e o tamanho total do que falta.

#### Scenario: Lista com o que falta (teste automatizado)
- **WHEN** só o kit `imagem` está instalado
- **THEN** `livro_ilustrado` vem sem faltas, e `realista` traz o kit `video_ia` como faltando, com o tamanho dele

#### Scenario: Baixar agora pelo card (verificação na tela)
- **WHEN** o usuário escolhe `animacao_3d` no passo Técnica sem o kit `video_ia` e clica em "Baixar agora"
- **THEN** o kit começa a baixar com progresso no card, e o card deixa de mostrar a falta ao terminar
