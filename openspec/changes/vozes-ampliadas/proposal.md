## Why

Hoje há 2 vozes padrão por gênero e faixa etária: o terceiro homem adulto de uma história fica sem voz e trava o áudio e o vídeo do episódio. As 14 vozes são descritas como brasileiras, e o canal `en` não tem conjunto próprio. Além disso, voz desenhada só por descrição varia pouco dentro da mesma combinação; amostras de licença livre, clonadas, dão timbres mais distintos.

## What Changes

- Vozes padrão passam de 14 para 52: por idioma (`pt` e `en`), 4 por gênero e faixa (criança, adulto, idoso) e 2 de narrador. As 14 atuais ficam como estão, no conjunto `pt`.
- Parte das vozes novas de adulto e os narradores `en` são **clonados de amostras sintéticas de licença livre** (Kokoro-82M, Apache-2.0: áudio gerado, sem pessoa real), distribuídas com o app. Crianças e idosos continuam desenhados (descrição e semente): nenhuma amostra de menor é clonada, e nenhuma fonte tem idade confiável para idoso. O resto de cada combinação é completado com vozes desenhadas.
- Cada voz clonada padrão registra fonte, licença e link, e a tela de vozes mostra a origem e a licença. Nenhuma voz exige crédito no vídeo: as únicas fontes são o Kokoro-82M e as vozes desenhadas no VoxCPM2. Gravação de pessoa real e licenças com atribuição (CC BY), NC, ND ou SA ficam fora.
- A voz ganha idioma. O idioma do canal escolhe o conjunto: elenco automático, narrador de série nova e lista do seletor. Voz criada pelo usuário não tem idioma e vale para os dois.
- Sem voz livre do gênero e da faixa, o personagem **reaproveita a voz menos usada** no projeto, em vez de ficar sem voz. O cartão mostra "Voz repetida" com o botão "Criar voz".
- Na inicialização, o ajuste que tirava a voz repetida vira só "dar voz a quem está sem voz" nas séries existentes.
- **BREAKING**: sai a troca das vozes antigas (ids Kokoro e ElevenLabs) na inicialização; o banco novo não tem esses ids.
- **BREAKING**: o campo `idioma` do catálogo passa a ser `pt`, `en` ou nulo (era sempre `pt-BR`).

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `voz-local-voxcpm`: lista de vozes padrão por idioma, vozes padrão clonadas de amostras livres, idioma da voz.
- `voz-tts`: escolha automática com reaproveitamento e idioma, ajuste das séries existentes, narrador padrão por idioma, catálogo com idioma e licença, fim da troca das vozes antigas.
- `personagens`: voz automática do personagem com o conjunto do idioma do canal e reaproveitamento.
- `telas-projeto`: seletor por idioma do canal, origem e licença em "Gerenciar vozes", aviso das vozes novas, chip "Voz repetida".
- `esquema-banco`: idioma, fonte, licença e link na tabela de vozes.

## Impact

- Código: `compartilhado/contratos/vozes_padrao.ts`, `backend/voz/` (lista, semeadura, escolha, catálogo; saem `migrar_vozes_antigas.ts` e `ajustar_vozes_exclusivas.ts`), `backend/roteiro/enredo.ts`, `backend/projetos/`, `frontend/src/componentes/voz/` e o cartão do personagem.
- Dados: migration 005 (colunas novas em `vozes_locais`; as vozes `padrao-*` existentes recebem `pt`). Séries existentes mantêm as vozes; quem estava sem voz ganha uma.
- Pacote do app: pasta `banco/vozes_padrao/` (amostras WAV e ficha de licença), levada por `extraResources`. Estimativa: 10 amostras de 8 a 15 s, cerca de 5 MB.
- Workspaces que já têm as 14 vozes recebem só as 38 novas; voz padrão apagada não volta sozinha.

## Fora do escopo

- Escolher idioma ao criar ou clonar uma voz do usuário.
- Trocar vozes sozinho quando o idioma do canal muda ou a série muda de canal.
- Regerar ou alterar as 14 vozes atuais (descrição e semente ficam).
- Baixar amostras da internet pelo app: elas vêm no pacote.
- Crédito de voz na descrição do vídeo: nenhuma fonte aceita exige atribuição.
- Desenhar uma voz inspirada numa referência estudada (design D13): a ficha da referência ainda não descreve a voz do narrador; fica para uma change própria.
- Clonar a voz de canais de referência ou de qualquer locutor real.
- Instalar o Kokoro no app: as amostras são geradas uma vez, fora do app, e versionadas.

## Perguntas em aberto

1. **Composição das vozes clonadas** (a fonte está decidida: só Kokoro-82M; quais vozes entram é escolha do usuário na escuta). Recomendação: Kokoro-82M (Apache-2.0, `https://huggingface.co/hexgrad/Kokoro-82M`), com a composição do design D2: 3 adultos `pt` (`pf_dora`, `pm_alex`, `pm_santa`), 5 adultos `en` (`af_bella`, `bf_emma`, `af_nicole`, `am_michael`, `am_fenrir`) e os 2 narradores `en` (`af_heart`, `bm_george`). Combinação sem amostra aprovada na escuta fica com voz desenhada, e a change fecha do mesmo jeito.
2. **Voz inspirada numa referência estudada** (design D13): a direção está decidida (desenhar, nunca clonar), mas a ficha da referência hoje só mede as palavras por minuto; gênero, idade aparente, tom e sotaque do narrador não existem nela. Recomendação: change própria depois desta, que acrescenta esses campos ao estudo e o botão no "Criar voz"; pôr no `openspec/roteiro.md` quando esta for aprovada.
3. **Escolha manual de voz repetida**: o seletor continua impedindo escolher a voz de outro personagem; só a escolha automática reaproveita. Recomendação: manter, para a repetição ser a última saída e ficar visível no cartão.
4. **Sotaque do conjunto `en`**: as vozes desenhadas `en` são descritas como americanas; entre as clonadas, `bf_emma` e `bm_george` são britânicas. Recomendação: aceitar a mistura (a escuta decide se alguma sai).
