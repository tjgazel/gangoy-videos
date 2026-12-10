## REMOVED Requirements

### Requirement: Modo de vídeo do projeto
**Reason**: o tratamento visual passa a ser por cena (`tipo`), e o vídeo IA sem kit ou sem memória cai sempre para imagem animada; `modo_video`, `modelo_movimento` e `fallback_ken_burns` saem do projeto (design D1, D6 e D9).
**Migration**: sem compatibilidade: as colunas saem do esquema e do contrato, e o banco de teste é recriado. Se o projeto permite vídeo IA vem do visual (spec `visual-projeto`); o tipo de cada cena, de `enredo-cenas` e `edicao-cena`.
