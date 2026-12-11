# Proposal: referencias-visuais

## Why
Hoje a aparência de um personagem, objeto ou cenário só se mantém entre as cenas pelo texto da ficha e pelo seed: o Z-Image Turbo recebe só texto, então o rosto, a roupa e o lugar mudam de uma cena para outra. O roteiro pede, antes dos tipos de cena, que cada ficha tenha uma imagem de referência aprovada e que a cena seja gerada consultando essas imagens. O usuário decidiu (2026-12-11) usar um motor único de imagem que aceita referências, em vez de manter dois motores.

## What Changes
- **BREAKING · Motor único de imagem:** toda imagem do app (candidatas de referência, cenas com ou sem referência e o fundo da capa) passa a sair do FLUX.2 klein 4B fp8 (Apache-2.0), num grafo só. As imagens de cena já geradas ficam desatualizadas (nada é refeito sozinho).
- **BREAKING · O Z-Image sai do app:** o grafo, os itens do catálogo, os textos de tela e os testes que o citam são removidos. O kit `imagem` continua sendo o kit exigido por todo visual, agora com o FLUX.2 klein 4B fp8, o VAE do FLUX.2 e o mesmo codificador `qwen_3_4b` (cerca de 4,4 GB a baixar para quem já tem o kit).
- **Referência visual por ficha:** cada ficha (personagem, objeto ou cenário) pode ter uma imagem de referência aprovada. O usuário pede as candidatas (4 por rodada), escolhe uma e aprova; pode pedir outra rodada ("Gerar outras"), trocar a aprovada ou remover a referência.
- **Cena gerada com as referências:** a imagem da cena recebe as referências aprovadas das fichas presentes e do cenário (até 4). Cena sem referência sai só pelo texto, no mesmo motor, sem bloquear a geração: a tela só avisa quais fichas estão sem referência.
- **Estado desatualizado:** aprovar, trocar ou remover uma referência deixa desatualizadas as imagens das cenas que a usam; editar a ficha depois da aprovação marca a referência como desatualizada.
- **Telas:** o card da ficha, na etapa Personagens, ganha a área da referência; a etapa ganha "Gerar as que faltam"; o card da cena mostra as referências que ela consulta.

Fora do escopo: enviar imagem própria como referência; mais de uma imagem por ficha (rosto e corpo, vários ângulos); conferência automática da semelhança pelo modelo de visão (change `checagens-e-revisao`); referências na capa do pacote; treino de LoRA por personagem; comparação de qualidade com o Z-Image; tipo por cena, gráficos, música e efeitos (change `tipos-de-cena`); mudança no vídeo IA, que continua partindo da imagem da cena.

## Capabilities

### New Capabilities
- `referencias-visuais`: imagem de referência por ficha (candidatas, aprovação, troca, remoção, estado desatualizado) e a escolha das referências que entram em cada cena.

### Modified Capabilities
- `kits-modelos`: o kit `imagem` passa a ser o do FLUX.2 klein.
- `render-comfyui`: grafo de imagem único do FLUX.2 klein, com 0 a 4 referências, e legenda das referências no prompt.
- `visual-projeto`: os visuais geram a imagem com o FLUX.2 klein.
- `edicao-cena`: o motor e as referências usadas entram na assinatura da imagem da cena.
- `personagens`: a API da ficha devolve a referência, que acompanha a ficha ao renomear.
- `instancias-comfyui`: o job das candidatas entra no grupo do ComfyUI.
- `telas-projeto`: área da referência no card da ficha e ação da etapa Personagens.
- `tela-episodio`: referências no card da cena.
- `esquema-banco`: colunas da referência em `personagens` e tabela das candidatas.

## Impact
- Banco: migração nova em `banco/migrations/` (hoje seria a `008_`), só acrescentando colunas e uma tabela.
- Backend: `backend/modelos` (catálogo e kit), `backend/comfyui/workflow_comfyui.ts` (grafo trocado), `backend/personagens`, `backend/midia` (`prompt_cena.ts`, `enfileirar_midia.ts`, `job_render_imagem.ts`, `assinatura_cena.ts`, job novo das candidatas), `backend/fila`, `backend/projetos/servico_estado_projeto.ts`. Sem pasta nova.
- Contratos: `compartilhado/contratos/personagem.ts`, `modelos.ts` e o estado de render da cena.
- Frontend: tela Modelos, etapa Personagens, card da cena e o texto do passo Técnica.
- **Disco:** baixa cerca de 4,4 GB (FLUX.2 klein 4B fp8 e VAE) e libera cerca de 12,6 GB (Z-Image Turbo e o VAE dele); o `qwen_3_4b` fica.
- Séries existentes: todas as imagens de cena aparecem como desatualizadas depois da atualização.
- A change `tipos-de-cena` (planejada) depende desta para as tarefas de mídia da cena; os pontos de contato estão no design (D11).
