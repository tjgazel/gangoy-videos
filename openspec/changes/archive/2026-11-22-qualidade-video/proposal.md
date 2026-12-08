# Proposal

## Why

O vídeo final ainda perde qualidade por quatro motivos:
- o Ken Burns treme nos zooms lentos;
- o LTX roda em 832x480, com um prompt de movimento genérico e o prompt negativo do SDXL;
- fichas e prompts em português chegam ao ComfyUI (a ficha proposta pela IA vem em português, e a cena sem `prompt_visual` usa a descrição em português);
- a seção "Vozes deste episódio" mostra, no modo narrado, seletores de personagem que não mudam o áudio.

## What Changes

- **Ken Burns:** a ampliação antes do `zoompan` passa de 2x para 4x (lanczos), para tirar o tremor dos movimentos lentos.
- **LTX:**
  - resolução configurável (padrão 960x544);
  - prompt negativo próprio para vídeo;
  - prompt de movimento em inglês por cena (`prompt_movimento`), gerado pelo enredo e editável no card, no lugar do sufixo fixo.
- **Prompts nos dois idiomas, como num tradutor:**
  - a ficha do personagem, o prompt da imagem e o prompt de movimento da cena ganham dois campos lado a lado, "Português" e "Inglês (vai para a IA)", os dois editáveis;
  - o enredo e a reescrita geram os dois lados;
  - os botões "Traduzir →" e "← Traduzir" sincronizam o par pelo Ollama, com o aviso "Tradução desatualizada" quando um lado muda sem o outro;
  - o `prompt_visual` em inglês passa a ser obrigatório, e a montagem do prompt deixa de usar a descrição em português;
  - uma barreira no envio recusa português no ComfyUI;
  - um botão completa as traduções dos projetos existentes.
- **Vozes no modo narrado:** a seção "Vozes deste episódio" mostra só o narrador.

## Capabilities

### New Capabilities
- `prompts-bilingues`: pares de campos português e inglês, sincronização pelo Ollama, detecção de português e barreira no envio ao ComfyUI.

### Modified Capabilities
- `video-por-cena`: ampliação 4x antes do `zoompan`.
- `movimento-ia`: grafo LTX com resolução configurável, negativo de vídeo e prompt de movimento por cena.
- `render-comfyui`: prompt montado só a partir do `prompt_visual` em inglês.
- `enredo-cenas`: geração dos pares, com o `prompt_visual` em inglês obrigatório.
- `edicao-cena`: campos duplos no card, pares no PATCH da cena e reescrita nos dois idiomas.
- `personagens`: `descricao_visual_en` no PATCH do personagem.
- `telas-projeto`: seletores de voz do episódio conforme o modo.

## Impact

- **Backend:** `ken_burns.ts`, `workflow_movimento.ts`, `enfileirar_video.ts`, `prompt_cena.ts`, `servico_comfyui.ts`, `enredo.ts`, `esquema_enredo.ts`, `reescrever_cena.ts`, `rotas/cenas.ts`, rotas de personagens e um módulo novo `ingles.ts`. A migration 026 cria `cenas.prompt_visual_pt`, `prompt_movimento`, `prompt_movimento_pt` e os hashes dos pares, e `personagens.descricao_visual_en` com o hash da ficha.
- **Frontend:** `card_cena_edicao.vue`, um componente novo `campo_bilingue.vue`, `editar_episodio.vue`, `card_personagem.vue` e configuração do movimento.
- **Fora do escopo:**
  - trocar o modelo de vídeo, de imagem ou de voz;
  - upscale com IA;
  - interpolação de quadros;
  - mudar o Wan, além do prompt de movimento e do negativo;
  - mudar a voz no modo personagens;
  - tradução em tempo real enquanto se digita;
  - encoder de texto em outra GPU (o nó ComfyUI-MultiGPU foi testado e derruba o ComfyUI no Windows).
