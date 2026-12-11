# Proposal

## Why

Depois de quatro personagens do mesmo idioma, gênero e faixa, a série reaproveita a voz menos usada e dois personagens passam a soar iguais. A curadoria da vozes-ampliadas mostrou que dá para gerar e conferir uma voz desenhada sem escuta humana (transcrição, altura e timbre), mas isso foi feito por script provisório, fora do app.

## What Changes

- **Checagens de voz no app:** idioma e clareza (transcritor), altura (F0 mediana por gênero e faixa) e semelhança de timbre com as vozes já usadas na série. Um resultado único (aprovada, alerta ou não verificada, com motivo por item), com os limites num só lugar.
- **Voz automática do personagem:** quando a atribuição deixa o personagem com voz repetida (ou sem voz, por falta de candidata), um job na fila escreve a descrição da voz a partir da ficha, tenta até 8 variações no VoxCPM2 e salva a primeira aprovada nas checagens. O personagem fica com a voz reaproveitada até o job terminar e só então troca; sem variação aprovada, nada muda.
- **Voz da série:** a voz gerada pertence à série, só aparece nela, tem o idioma do canal e é apagada junto com a série.
- **Cartão do personagem:** botão "Gerar voz" ao lado de "Criar voz" (mesmo job, pedido pelo usuário) e aviso de geração em andamento.
- **"Criar voz":** cada variação A/B/C mostra o resultado das checagens, sem impedir o usuário de salvar.
- **Vozes padrão:** medidas das 52 vozes entram no pacote do app (referência da semelhança); o par `narrador_m` × `adulto_m1` é remedido pelo app e a pendência do roteiro é encerrada.

Fora do escopo:
- Voz a partir do narrador das referências (change `vozes-das-referencias`).
- Medir sotaque (americano ou britânico) e trocar a medida de timbre por modelo de speaker embedding (exige download novo).
- Clonagem automática, promover voz da série a voz geral e regerar o áudio de cenas já sintetizadas.
- Mudar a regra de escolha entre as vozes existentes ("Voz exclusiva e adequada do personagem") e o preenchimento da inicialização.

## Capabilities

### New Capabilities
- `checagem-voz`: conferência automática de uma voz (idioma, clareza, altura, semelhança), o formato do resultado e a exibição no "Criar voz".
- `vozes-automaticas`: geração de voz desenhada para o personagem sem voz livre (disparo, descrição pela ficha, busca, troca, botão "Gerar voz").

### Modified Capabilities
- `voz-local-voxcpm`: "Idioma da voz" passa a cobrir a voz da série (idioma do canal, visível só na série dona).
- `esquema-banco`: migração 006 (vínculo da voz com a série, medidas da voz e marca de tentativa no personagem) e exclusão da série apagando as vozes dela.

## Impact

- **Backend:** `backend/voz/` (checagem, medidor, descrição, job, disparo, rotas), `backend/fila/` (job novo na placa da voz), `backend/roteiro/job_enredo.ts` e `backend/nucleo/servidor.ts` (disparo e ligações), `banco/migrations/006_*.sql`.
- **Python:** `ferramentas/tts/medir_voz.py` (librosa e numpy, já instalados com o VoxCPM2; nenhum download novo).
- **Compartilhado e frontend:** contrato da checagem; cartão do personagem; diálogo "Criar voz"; seletor de voz filtrando as vozes da série.
- **Pacote do app:** `banco/vozes_padrao/medidas.json`.
- **Custo:** cada tentativa leva de 25 a 35 s (VoxCPM2 na GPU e whisper na CPU); até 8 por personagem, em prioridade batch.
