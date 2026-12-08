-- imagem-real-por-cena · D3 · Checkpoint do projeto: arquivo do checkpoint SDXL (em
-- models/checkpoints do ComfyUI) usado ao renderizar as imagens. NULL = ainda não escolhido;
-- o servidor grava o primeiro checkpoint instalado na criação e resolve o nulo no envio.
ALTER TABLE projetos ADD COLUMN checkpoint TEXT;
