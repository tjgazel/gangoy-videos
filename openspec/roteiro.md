# Roteiro da reconstrução

Fonte única da ordem das changes do app novo. Toda change nova sai daqui, na ordem. Mudou a ordem, atualize este arquivo no mesmo commit da change que a motivou.

Premissas: reconstrução do zero, sem compatibilidade com o antigo; tudo local (Ollama, ComfyUI, VoxCPM2), API externa só se estritamente necessária; hierarquia Canal → Série (= playlist) → Episódio.

**Regra de ordem:** construir na ordem em que os dados correm no uso do app, para que cada etapa já encontre pronto o que consome:
descobrir nicho e canais → estudar referências → formato → pacote (título e promessa) → referências visuais → cenas → revisão → publicação → treinador.
Exceção só por dependência real (o treinador precisa de vídeos publicados).

| # | Change | Estado | Resumo |
|---|--------|--------|--------|
| 1 | estudio-base, frontend-react, estudar-referencias, resumo-fiel-documento | feito | Base de dados, telas, estudo de referências e resumo fiel do documento |
| 2 | narracao-primeiro | feito | Voz → palavras com tempo (whisper) → cenas; linha do tempo JSON renderizada no Remotion |
| 3 | kits-e-motores | feito | Kits de modelos, Z-Image Turbo, Wan 2.2 14B, ACE-Step, MMAudio, um ComfyUI por placa |
| 4 | descobrir-canais | feito | Entrada: nicho/tema → canais de referência encontrados e avaliados → estudo de referências |
| 5 | modelo-padrao | feito | Um modelo do Ollama só, com visão, escolhido na tela Sistema e usado por todos os jobs de IA; sai a escolha por projeto e as regras de fallback espalhadas, para o Ollama não trocar de modelo na GPU |
| 6 | formatos | feito | Preset da série a partir das referências ou de modelos prontos: molde do roteiro, ritmo, estilo de cena |
| 7 | pacote-publicacao | feito | Título, promessa e capa definidos antes do roteiro; descrição, tags |
| 8 | vozes-ampliadas | planejada, próxima | Mais vozes padrão por gênero e idade (hoje 2 por combinação; personagem fica sem voz quando esgota), conjunto próprio para canal `en` (as atuais são descritas como brasileiras) e reaproveitar a voz menos usada em vez de deixar sem voz |
| 9 | vozes-das-referencias | a planejar | Voz desenhada (nunca clonada) a partir do narrador das referências estudadas: o estudo passa a registrar gênero, idade aparente, tom e sotaque do narrador, e o VoxCPM2 desenha uma voz própria com esse perfil |
| 10 | referencias-visuais | a planejar | Personagens e cenários com imagem de referência aprovada; cena gerada consultando as referências |
| 11 | tipos-de-cena | planejada (ajustar; delta de painel-projeto sem o modelo do Ollama, depois da modelo-padrao) | Gráficos, imagem animada e vídeo IA por cena; música e efeitos. Ajustar ao formato e às referências visuais |
| 12 | checagens-e-revisao | a planejar | Checagens automáticas e painel Aprovar/Reprovar do episódio pronto |
| 13 | esteira-e-publicacao | a planejar | Produção em lote, shorts, publicação agendada no YouTube |
| 14 | treinador | a planejar | Análise dos resultados do próprio canal e recomendações |

## Pendências transversais
- **Site público** (política de privacidade, termos, início): repositório separado em `D:\Projects\gangoy-videos-site-github` (GitHub Pages, `<usuario>.github.io`). Exigido pelo Google para publicar o app OAuth e pela auditoria dos YouTube API Services.
- **Prazo de 30 dias dos dados da API do YouTube:** a política do site promete exclusão em até 30 dias; o app cumpre desde a tarefa 8.1 da descobrir-canais (limpeza ao subir a API e a cada 24 h; referências estudadas ficam).
- **Auditoria dos YouTube API Services:** sem ela, vídeos enviados pela API ficam privados. Pedir quando a publicação estiver pronta.
- **Apagar série pela tela:** a API tem `DELETE /api/projetos/:id`, mas nenhuma tela oferece o botão; sem ele, um canal com séries também não pode ser apagado (achado na verificação da modelo-padrao).
- **Promessa no tempo pedido:** na verificação da pacote-publicacao (formato documental, `promessa_s` 25), o modelo apresentou a promessa entre 26 s e 37 s do episódio 1. O pedido já vai no bloco 1; se repetir, vale uma checagem automática (item 11) ou reforço no prompt.
