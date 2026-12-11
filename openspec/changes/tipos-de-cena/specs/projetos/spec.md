## REMOVED Requirements

### Requirement: Modo de vídeo do projeto
**Reason**: o tratamento visual passa a ser por cena (`tipo`), e o vídeo IA sem kit ou sem memória cai sempre para imagem animada; `modo_video`, `modelo_movimento` e `fallback_ken_burns` saem do projeto (design D1, D6 e D9).
**Migration**: a migração nova tira as colunas preservando as séries (spec `esquema-banco`, "Tipos de cena e música no banco"), e o contrato deixa de aceitá-las. Se a série permite vídeo IA vem do visual (spec `visual-projeto`); o tipo de cada cena, de `enredo-cenas` e `edicao-cena`.
