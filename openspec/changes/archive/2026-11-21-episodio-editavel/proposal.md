## Why

Depois de gerar um episódio, hoje não dá para corrigir nada dele: as cenas são só leitura, uma fala errada exige regerar o episódio inteiro, e não se sabe quais áudios e imagens ficaram velhos depois de uma mudança. O vídeo final também sai sem legenda, embora a legenda separada (como o YouTube aceita e traduz) seja um requisito do produto desde o começo. E a voz de um personagem pode ser trocada sem aviso no meio da história, quebrando a continuidade.

## What Changes

- **Editor do episódio:** clicar no card de um episódio no Roteiro abre a tela do episódio, com as cenas em cards editáveis: fala (legenda), falante, prompt visual e duração.
- **Por cena:** gerar a voz, a imagem e o vídeo daquela cena, ou pedir à IA uma fala nova ou uma imagem melhor a partir de uma instrução. Na imagem, a IA pode propor uma correção na ficha do personagem, que só é gravada se o usuário aceitar.
- **Desatualizado:** cada voz, imagem e vídeo guarda a assinatura do que o gerou; mudar a fala, a voz, o prompt ou a ficha de um personagem marca o que ficou velho. Um botão gera, em fila, tudo o que está pendente ou desatualizado no episódio.
- **Legenda e áudio separados:** a exportação grava, ao lado do vídeo, a legenda `.srt` e `.vtt` sincronizada com as falas, uma faixa de legenda embutida no MP4 e o áudio do episódio em `.m4a`.
- **Continuidade da voz:** o seletor de voz mostra de quem é cada voz e avisa, sem bloquear, quando a voz de um personagem ou do narrador já foi usada em episódios anteriores.
- **Lore editável:** a ideia do projeto pode ser editada no Roteiro; salvar uma mudança gera o plano de novo, depois de um aviso.

## Capabilities

### New Capabilities
- `edicao-cena`: edição de cena pela API, reescrita de fala e de imagem pela IA, assinaturas e estado "desatualizado", uso das vozes e geração do desatualizado do episódio.

### Modified Capabilities
- `export-video`: legenda `.srt`/`.vtt`, faixa de legenda embutida e áudio separado na exportação.
- `telas-projeto`: tela de edição do episódio, marcador e alerta de continuidade da voz, lore editável no Roteiro e arquivos da montagem.

## Fora do escopo

- Marcar o episódio como concluído, a memória da história e o replanejamento: change `episodio-concluido-e-continuacao`.
- Prompts obrigatoriamente em inglês, zoom sem tremor e duas GPUs: change `qualidade-video`.
- Ajuste manual do tempo da legenda (só se a sincronização automática falhar, numa change futura) e voz diferente por cena.
- Dublagem em outros idiomas: a legenda separada já permite a tradução automática do YouTube.

## Impact

- Banco: migration 023 (assinaturas nas cenas e tabela `sugestoes_cena`).
- Backend: rotas de cena, reescrita (job Ollama), uso das vozes e mídia do episódio; jobs de voz, imagem, vídeo e exportação.
- Frontend: tela nova do episódio, componentes de cena e de voz, etapas Roteiro, Voz e Montagem.
