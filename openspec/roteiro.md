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
| 7 | pacote-publicacao | a planejar | Título, promessa e capa definidos antes do roteiro; descrição, tags |
| 8 | referencias-visuais | a planejar | Personagens e cenários com imagem de referência aprovada; cena gerada consultando as referências |
| 9 | tipos-de-cena | planejada (ajustar; delta de painel-projeto sem o modelo do Ollama, depois da modelo-padrao) | Gráficos, imagem animada e vídeo IA por cena; música e efeitos. Ajustar ao formato e às referências visuais |
| 10 | checagens-e-revisao | a planejar | Checagens automáticas e painel Aprovar/Reprovar do episódio pronto |
| 11 | esteira-e-publicacao | a planejar | Produção em lote, shorts, publicação agendada no YouTube |
| 12 | treinador | a planejar | Análise dos resultados do próprio canal e recomendações |

## Pendências transversais
- **Site público** (política de privacidade, termos, início): repositório separado em `D:\Projects\gangoy-videos-site-github` (GitHub Pages, `<usuario>.github.io`). Exigido pelo Google para publicar o app OAuth e pela auditoria dos YouTube API Services.
- **Prazo de 30 dias dos dados da API do YouTube:** a política do site promete exclusão em até 30 dias; o app cumpre desde a tarefa 8.1 da descobrir-canais (limpeza ao subir a API e a cada 24 h; referências estudadas ficam).
- **Auditoria dos YouTube API Services:** sem ela, vídeos enviados pela API ficam privados. Pedir quando a publicação estiver pronta.
- **Apagar série pela tela:** a API tem `DELETE /api/projetos/:id`, mas nenhuma tela oferece o botão; sem ele, um canal com séries também não pode ser apagado (achado na verificação da modelo-padrao).
- **Nova tentativa no plano (fase 1):** a resposta do plano às vezes vem com um personagem ou cenário sem `nome` válido e o job termina em erro, sem nova tentativa (a fase 2 já tem). Visto 3 vezes na verificação da formatos; gerar de novo resolve.
- **Duração da cena na spec `episodios`:** a spec diz 3 a 6 s, mas o código usa a faixa do modo de vídeo (Ken Burns até 12 s). Ajustar a spec (achado na tarefa 3.3 da formatos).
- **"Narrador" como personagem no plano:** com formato só narrador, o plano às vezes cria um personagem "Narrador" no elenco (as falas já são corrigidas para `narrador`).
