## REMOVED Requirements

### Requirement: Seletor de modo de vídeo com o Wan 2.2 14B e vídeos pendentes
**Reason**: o modo de vídeo do projeto e a opção "Usar Ken Burns se faltar memória de vídeo" saem; o tipo passa a ser escolhido por cena (design D1, D6 e D9).
**Migration**: se a série permite vídeo IA vem do visual (spec `visual-projeto`); a regra de "Gerar vídeos" desabilitado sem cena `video_ia` pendente ou sem o kit `video_ia` está em "Cabeçalho do episódio" na spec `tela-episodio`.
