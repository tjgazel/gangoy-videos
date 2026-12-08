# Proposal

## Why

Usar o app é frustrante:
- **Escolhas técnicas:** para definir a aparência do vídeo é preciso entender checkpoint, LoRA, modo de vídeo e pesos, e as escolhas podem se contradizer (estilo de desenho num checkpoint realista).
- **Card de cena confuso:** tem cinco botões e vários campos à vista.
- **Play incompleto:** o play mostra o vídeo sem a voz e sem a legenda, então não dá para saber se a cena está pronta sem exportar.
- **Duração presa:** a cena tem de 3 a 6 s, um limite do vídeo por IA, mesmo quando o movimento é só de câmera.

## What Changes

- **Visual do projeto:** o usuário escolhe por cards, no wizard e na aba Configurações, entre Desenho animado 2D, Animação 3D, Realista e Livro ilustrado. Cada visual define o checkpoint, o estilo e o movimento. Os modelos que faltam aparecem com o tamanho e o botão "Baixar agora". Trocar o visual marca as imagens e os vídeos para refazer.
- **Configurações simples:** à vista, título, ideia, visual, vozes e duração. O resto (modelo do Ollama, checkpoint, estilo, modo de vídeo e pesos) fica em "Avançado"; mexer ali grava o visual como "personalizado".
- **Card de cena simples:**
  - um selo de estado, o player, a fala e quem fala;
  - os botões "Salvar", "Gerar cena" e "Pedir à IA";
  - em "Avançado", os prompts em português e inglês, a duração e os botões por tipo.
- **Prévia de verdade:** o play da cena toca o vídeo com a voz e a legenda por cima, no tempo certo, pela mesma regra da exportação.
- **"Gerar cena":** faz só o que falta ou o que ficou desatualizado. Com tudo em dia, vira "Gerar de novo", com confirmação.
- **Episódio:** "Assistir episódio" toca as cenas em sequência, com voz e legenda, sem exportar. "Gerar episódio inteiro" é a ação principal, e os botões por tipo ficam em "Avançado".
- **Duração da cena pela forma de movimento:** com movimento suave (Ken Burns), de 3 a 12 s, e o enredo pede de 4 a 12 s; com movimento por IA, de 3 a 6 s, como hoje.
- **Catálogo:** entra a LoRA Cute Cartoon (desenho animado 2D).
- **Backend:**
  - campo `visual` no projeto (migration 027);
  - `GET /api/visuais`;
  - rota para gerar uma cena;
  - rota de prévia do episódio com legendas;
  - faixa de duração por modo de vídeo.

## Capabilities

### New Capabilities
- `visual-projeto`: os visuais prontos, a aplicação no projeto, os modelos que faltam e a faixa de duração.

### Modified Capabilities
- `tela-episodio`: cabeçalho com "Assistir episódio" e "Gerar episódio inteiro"; o card completo dá lugar ao card simples com prévia e "Gerar cena".
- `painel-projeto`: a aba Configurações mostra o visual e esconde o técnico em "Avançado".
- `telas-projeto`: o seletor de modo de vídeo vai para "Avançado".
- `edicao-cena`: a duração segue a faixa do projeto, e entram as rotas de gerar a cena e de prévia.
- `enredo-cenas`: a duração das cenas segue a faixa do projeto.
- `video-por-cena`: o clipe segue a faixa do projeto.

## Impact

- **Backend:**
  - migration 027 (`projetos.visual`) e `backend/modulos/visuais.ts` (novo);
  - `catalogo_modelos.ts` (Cute Cartoon);
  - `projetos.ts` e o esquema do projeto;
  - `enredo.ts` e `esquema_enredo.ts` (faixa);
  - `esquema_cena_edicao.ts`;
  - o clipe do Ken Burns;
  - `rotas/cenas.ts` (gerar a cena e prévia), reaproveitando `legenda.ts`.
- **Frontend:**
  - cards de visual (wizard e Configurações) e o "Avançado";
  - `card_cena_edicao.vue` e `midia_cena.vue` (player com voz e legenda);
  - `cabecalho_episodio.vue`;
  - um player novo do episódio.
- **Fora do escopo:**
  - cenas longas com movimento por IA (juntar clipes);
  - controle da força do estilo;
  - visuais além dos quatro;
  - mudar a voz ou o enredo.
