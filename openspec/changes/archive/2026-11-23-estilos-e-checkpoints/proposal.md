# Proposal

## Why

Na aba Configurações, "Estilo" só tem "Sem estilo" e "Checkpoint" só tem o Stable Diffusion XL Base 1.0:
- o catálogo do app tem um único checkpoint de imagem e nenhuma LoRA;
- a tela não explica o que cada opção muda;
- a duração média do episódio aparece só para leitura, embora o backend já aceite alterá-la.

## What Changes

- **Catálogo de modelos:**
  - novos checkpoints de imagem: RealVisXL V5 (realista), Juggernaut XL v9 (fotográfico e cinematográfico) e Animagine XL 4.0 (anime);
  - novas LoRAs de estilo para SDXL: render 3D, aquarela, pixel art, recorte de papel e giz de cera;
  - cada item ganha uma descrição em português do efeito, a licença e, nas LoRAs, a palavra-gatilho.
  - Tudo vem do Hugging Face, com licença aberta (openrail, apache-2.0). Nada é baixado sem o clique do usuário em Sistema › Modelos.
- **Gatilho do estilo:** com um estilo do catálogo escolhido, a palavra-gatilho da LoRA entra no prompt positivo da imagem.
- **Descrição na Configurações:** abaixo do checkpoint e do estilo escolhidos, um texto curto com o efeito. Uma LoRA que o usuário pôs na pasta por conta própria aparece como "LoRA adicionada por você".
- **Sistema › Modelos:** os itens ficam agrupados (Checkpoints de imagem e Estilos), com a descrição de cada um; os pesos de vídeo continuam na seção de pesos de movimento.
- **Duração média do episódio editável na Configurações** (3 a 10 minutos):
  - com documento, alterar pede confirmação, porque a divisão em episódios muda e o plano e as cenas são gerados de novo;
  - sem documento, a duração nova vale para os episódios ainda não gerados.

## Capabilities

### New Capabilities

(nenhuma)

### Modified Capabilities
- `modelos-peso`: o catálogo aceita o tipo `lora` e os campos `descricao`, `licenca` e `gatilho`; a seção Modelos agrupa por tipo e mostra a descrição.
- `render-comfyui`: o gatilho do estilo entra no prompt positivo.
- `painel-projeto`: a aba Configurações ganha a descrição do checkpoint e do estilo e a duração editável. Esta capability vem da change `navegacao-por-episodio`, que precisa ser arquivada antes desta.

## Impact

- **Backend:** `backend/modulos/catalogo_modelos.ts` (tipo `lora`, itens e campos novos) e `backend/modulos/prompt_cena.ts` (gatilho).
- **Frontend:** a seção Modelos da tela Sistema e `aba_configuracoes.vue`.
- **Disco:** cada checkpoint novo ocupa cerca de 7 GB, e cada LoRA de 12 a 340 MB, só se o usuário instalar.
- **Fora do escopo:**
  - imagens de exemplo de cada estilo;
  - ajustar passos e cfg por checkpoint (o workflow continua com 25 passos, cfg 6,5 e `dpmpp_2m`);
  - LoRAs ou checkpoints de outras fontes (Civitai exige conta e chave);
  - modelos de vídeo novos.
