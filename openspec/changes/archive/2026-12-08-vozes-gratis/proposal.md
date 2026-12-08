# Proposal

## Why

A narração natural hoje depende do ElevenLabs. O plano grátis dele é pequeno (10 mil
créditos por mês) e provavelmente não permite uso comercial. O Kokoro é grátis, mas
soa mais artificial. O VoxCPM2 roda no PC do usuário com qualidade próxima da nuvem:
é Apache-2.0 (uso comercial), fala português, cria voz por descrição ou por clonagem
de um áudio curto e usa cerca de 8 GB de VRAM. O usuário tem duas GPUs de 16 GB.

Uma voz sintética às vezes troca ou engole palavras. Ninguém percebe até assistir ao
vídeo. Uma checagem automática que ouve o áudio e o compara com o texto pega esses
erros antes.

## What Changes

- **Provedor local VoxCPM2:** um terceiro provedor no catálogo (`voxcpm/<id>`), sem
  custo por uso, ao lado do Kokoro e do ElevenLabs.
- **Instalação pela tela Sistema:** a ferramenta "VoxCPM2" instala o pacote num
  ambiente separado, que reaproveita o torch já instalado sem alterá-lo, e baixa o
  modelo. Ela tem sonda e reparo, como as demais.
- **Vozes próprias:**
  - **Voz desenhada:** o usuário descreve a voz ("mulher madura, voz calma e grave"),
    ouve, ajusta e salva com uma semente fixa, para soar igual em todas as cenas.
  - **Voz clonada:** o usuário envia um áudio curto (10 a 30 s), com a transcrição
    opcional, e precisa confirmar que tem autorização para usar aquela voz.
- **Execução na GPU certa:** o motor fica residente enquanto houver uso e roda na GPU
  escolhida pelo agendador, para não disputar com o ComfyUI.
- **Checagem de pronúncia:** depois de sintetizar uma cena, o whisper local transcreve
  o áudio e o compara com o texto.
  - Abaixo do limite de semelhança, as vozes locais refazem a cena com outra semente,
    até 2 vezes. O ElevenLabs só marca a cena, sem gastar créditos.
  - A cena que continuar abaixo do limite fica com o aviso "Pronúncia a revisar" e o
    trecho divergente.
- **Teste cego** passa a incluir vozes VoxCPM2 entre os candidatos.

## Capabilities

### New Capabilities
- `voz-local-voxcpm`: instalação, catálogo, vozes desenhadas e clonadas, síntese
  residente na GPU.
- `checagem-pronuncia`: transcrição do áudio sintetizado, comparação com o texto,
  repetição automática e aviso na cena.

### Modified Capabilities
- `voz-tts`: o catálogo e o roteamento aceitam o terceiro provedor; o consumo o
  registra com zero crédito.
- `telas-projeto`: o teste cego passa a incluir vozes VoxCPM2 entre os candidatos, e
  a cena mostra o aviso de pronúncia.

## Impact

- **Backend:**
  - provedor e motor residente do VoxCPM2 e um novo script Python;
  - tabela de vozes próprias e coluna de pronúncia nas cenas;
  - recriação das tabelas de consumo (cujos CHECKs aceitam só `kokoro` e `eleven`);
  - sonda e instalação na lista de ferramentas;
  - roteamento em `servico_tts.ts` e o job de síntese.
- **Frontend:**
  - rótulo e chip do provedor, diálogo "Criar voz" (desenhar ou clonar);
  - aviso de pronúncia na cena;
  - VoxCPM2 no teste cego e no painel de ferramentas.
- **Disco e GPU:**
  - cerca de 6 a 8 GB de download (modelo e dependências);
  - cerca de 8 GB de VRAM enquanto o motor está ativo.

## Fora do escopo

- Azure e Google: retirados do roteiro em 08/12/2026, depois que a prova de conceito
  aprovou a qualidade do VoxCPM2 local.
- Clonar a voz a partir de um vídeo do YouTube ou de outra fonte externa.
- Treinar ou ajustar o modelo (fine-tuning).
- Checagem de pronúncia da prévia do seletor (só as cenas).
- Mac, Linux e máquina sem GPU NVIDIA: o VoxCPM2 aparece como indisponível, com o
  motivo.
