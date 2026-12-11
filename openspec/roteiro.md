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
| 8 | vozes-ampliadas | feito | 52 vozes padrão (26 `pt`, 26 `en`), 10 clonadas do Kokoro-82M sem exigência de crédito; série usa o conjunto do idioma do canal; sem voz livre, reaproveita a menos usada com o aviso "Voz repetida"; vozes conferidas por transcrição, altura e semelhança |
| 9 | vozes-automaticas | feito | Quando falta voz livre para o personagem, gerar uma voz desenhada a partir da ficha dele (gênero, idade, jeito) em job na fila, validada pelo transcritor (idioma e clareza), pela altura (gênero e idade) e pela diferença de timbre das vozes já usadas na série; sem variação aprovada em 8 tentativas, o personagem fica com a voz que tinha. Leva as checagens para o app, servindo também ao "Criar voz"; apagar a série deixa as vozes dela sem dono (apagar voz só pelo "Gerenciar vozes", e nunca em uso) |
| 10 | apagar-serie | feito | Apagar série pela tela, com confirmação do que some e cancelamento dos jobs dela; as vozes ficam (sem dono) e só se apagam pelo "Gerenciar vozes", nunca em uso; apagar canal liberado depois que as séries saem |
| 11 | vozes-das-referencias | feito | Voz desenhada (nunca clonada) a partir do narrador das referências estudadas: o estudo passa a registrar gênero, idade aparente, tom e sotaque do narrador, e o VoxCPM2 desenha uma voz própria com esse perfil |
| 12 | referencias-visuais | feito | FLUX.2 klein 4B como motor único de imagem (Z-Image removido); fichas com referência aprovada entre 4 candidatas; cada cena consulta até 4 referências |
| 13 | tipos-de-cena | planejada, próxima (antes do apply: alinhar à referencias-visuais — delta de `visual-projeto` ainda cita o Z-Image, número da migração depois da 008, cena `grafico` sem referência, assinatura com motor e referências) | Gráficos, imagem animada e vídeo IA por cena; música e efeitos. Ajustar ao formato e às referências visuais |
| 14 | checagens-e-revisao | a planejar | Checagens automáticas e painel Aprovar/Reprovar do episódio pronto |
| 15 | esteira-e-publicacao | a planejar | Produção em lote, shorts, publicação agendada no YouTube |
| 16 | treinador | a planejar | Análise dos resultados do próprio canal e recomendações |

## Pendências transversais
- **Site público** (política de privacidade, termos, início): repositório separado em `D:\Projects\gangoy-videos-site-github` (GitHub Pages, `<usuario>.github.io`). Exigido pelo Google para publicar o app OAuth e pela auditoria dos YouTube API Services.
- **Prazo de 30 dias dos dados da API do YouTube:** a política do site promete exclusão em até 30 dias; o app cumpre desde a tarefa 8.1 da descobrir-canais (limpeza ao subir a API e a cada 24 h; referências estudadas ficam).
- **Auditoria dos YouTube API Services:** sem ela, vídeos enviados pela API ficam privados. Pedir quando a publicação estiver pronta.
- **Sotaque das vozes `en`:** as checagens do app (vozes-automaticas) medem idioma, clareza, altura e timbre, mas não o sotaque (americano ou britânico); a descrição pede "American" e o risco segue sem medida. A vozes-das-referencias confirmou que o faster-whisper instalado só identifica o idioma; medir o sotaque pede um classificador local (download a aprovar), em change própria se for preciso.
- **Calibração do narrador em `en`:** a vozes-das-referencias calibrou só com um canal `pt` (decisão do usuário). Falta estudar um canal `en`, gerar a voz do narrador e conferir de ouvido os sotaques `americano`/`britanico` e o `europeu` (pt); ajustar `LIMITES_NARRADOR` se preciso.
- **Conteúdo sintético e inautêntico no YouTube:** a Data API tem `status.containsSyntheticMedia` (gravável no upload); a declaração é obrigatória para conteúdo realista que mostre pessoa real, evento real ou cena realista que não aconteceu, e a ajuda do YouTube não cita narração por voz sintética de narrador fictício. Desde 15/07/2025 a regra de "conteúdo inautêntico" tira a monetização de vídeo feito em massa com molde genérico. Tratar na esteira-e-publicacao (campo no upload) e na checagens-e-revisao (variedade entre episódios).
- **Promessa no tempo pedido:** na verificação da pacote-publicacao (formato documental, `promessa_s` 25), o modelo apresentou a promessa entre 26 s e 37 s do episódio 1. O pedido já vai no bloco 1; se repetir, vale uma checagem automática (checagens-e-revisao) ou reforço no prompt.
