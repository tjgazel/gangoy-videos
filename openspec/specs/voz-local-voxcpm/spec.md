# voz-local-voxcpm Specification

## Purpose
Oferecer voz natural em português sem custo, gerada localmente pelo VoxCPM2 na GPU: instalação isolada do torch compartilhado, vozes próprias desenhadas por descrição ou clonadas com autorização, motor residente na GPU escolhida e falhas que nunca trocam de provedor.

## Requirements

### Requirement: VoxCPM2 como ferramenta instalável
O painel de ferramentas SHALL ter a ferramenta "VoxCPM2", com sonda, instalação e reparo. A instalação SHALL criar um ambiente separado que enxerga o torch já instalado sem atualizá-lo nem trocá-lo, instalar o pacote do VoxCPM2 e o transcritor da checagem de pronúncia nesse ambiente e baixar o modelo para a pasta de ferramentas. A sonda SHALL informar "pronto", "não instalado" ou "indisponível" com o motivo (sem GPU NVIDIA, VRAM abaixo de 8 GB, torch sem CUDA).

#### Scenario: Instalação não altera o torch (teste automatizado)
- **WHEN** a instalação é executada com o executor de comandos simulado
- **THEN** os comandos usam o ambiente separado, fixam a versão do torch instalada e nenhum comando roda pip no Python compartilhado

#### Scenario: Sonda sem GPU adequada (teste automatizado)
- **WHEN** a sonda roda numa máquina simulada sem GPU NVIDIA ou com menos de 8 GB de VRAM
- **THEN** o estado é "indisponível" com o motivo em pt-BR, e o catálogo omite o provedor com um aviso

#### Scenario: Instalação real (verificação na tela)
- **WHEN** o usuário clica em Instalar no VoxCPM2 na tela Sistema
- **THEN** o progresso aparece, a sonda termina em "pronto" e o ComfyUI continua funcionando

### Requirement: Vozes próprias do VoxCPM2
O usuário SHALL poder criar vozes VoxCPM2 de dois tipos, salvas no banco e listadas no catálogo como `voxcpm/<id>`, com nome, gênero, faixa etária e idioma `pt-BR`:
- **desenhada:** descrição em texto e semente fixa;
- **clonada:** áudio de referência de 5 a 30 segundos, com transcrição opcional, copiado para a pasta de vozes do workspace.

#### Scenario: Criar voz desenhada (teste automatizado)
- **WHEN** `POST` de voz desenhada é chamado com nome, descrição e semente
- **THEN** a voz aparece no catálogo como `voxcpm/<id>`, com `origem: "design"` e custo zero

### Requirement: Autorização e exclusão de vozes próprias
A voz clonada SHALL exigir a confirmação "Tenho autorização para usar esta voz". Excluir uma voz em uso SHALL ser recusado, com a lista de onde ela é usada.

#### Scenario: Clonar sem autorização (teste automatizado)
- **WHEN** a voz clonada é enviada sem a confirmação de autorização
- **THEN** a resposta é 400 em pt-BR e nada é salvo

#### Scenario: Áudio de referência fora do limite (teste automatizado)
- **WHEN** o áudio enviado tem 2 ou 45 segundos
- **THEN** a resposta é 400 dizendo o limite de 5 a 30 segundos

#### Scenario: Excluir voz em uso (teste automatizado)
- **WHEN** a voz é a do narrador de um projeto
- **THEN** a exclusão é recusada e a resposta cita o projeto

#### Scenario: Desenhar e ouvir (verificação na tela)
- **WHEN** o usuário descreve uma voz no diálogo "Criar voz", ouve a prévia, troca a semente e salva
- **THEN** a voz salva soa igual à última prévia ouvida e passa a aparecer no seletor

### Requirement: Síntese pelo VoxCPM2
A síntese de uma voz `voxcpm/<id>` SHALL usar a descrição ou o áudio de referência e a semente salvos e SHALL gravar o WAV mono de 24 kHz, como os demais provedores. O motor SHALL ficar residente enquanto houver uso, SHALL ser encerrado depois de 10 minutos ocioso e SHALL rodar só na GPU escolhida pelo agendador de jobs de voz. Falha do motor SHALL virar erro em pt-BR, e o job SHALL NOT cair em outro provedor.

#### Scenario: Síntese roteada ao VoxCPM2 (teste automatizado)
- **WHEN** uma cena com voz `voxcpm/abc` é sintetizada com o motor simulado
- **THEN** o motor recebe o texto, a descrição ou a referência e a semente, e o `audio.wav` normalizado é gravado

#### Scenario: Motor residente e GPU (teste automatizado)
- **WHEN** três cenas são sintetizadas em sequência na GPU 1
- **THEN** o motor é iniciado uma vez, com a GPU 1 como a única visível, e é encerrado depois do tempo ocioso

#### Scenario: Falha sem trocar de provedor (teste automatizado)
- **WHEN** o motor simulado falha
- **THEN** o job termina com erro em pt-BR, o `audio.wav` anterior é preservado e o Kokoro não é chamado

### Requirement: Cancelamento da síntese local
Cancelar um job de voz VoxCPM2 SHALL interromper a cena atual em até 5 segundos; se a geração não puder ser interrompida, o motor SHALL ser encerrado e recarregado na síntese seguinte.

#### Scenario: Cancelar durante a geração (teste automatizado)
- **WHEN** o job é cancelado e o motor simulado não confirma em 5 segundos
- **THEN** o processo do motor é encerrado, e a síntese seguinte o inicia de novo

### Requirement: GPU da voz configurável
A tela Sistema SHALL ter a seção "GPU da voz", com "Automática" e uma opção por GPU detectada. Na automática, os jobs de voz e as prévias SHALL usar a GPU diferente da 0 com mais VRAM livre, como antes; com uma GPU escolhida, SHALL usar sempre essa. Um índice que não existe mais na máquina SHALL voltar para a automática. Quando a GPU escolhida for a mesma do ComfyUI, a tela SHALL avisar que as duas tarefas vão dividir a placa.

#### Scenario: GPU escolhida (teste automatizado)
- **WHEN** a GPU da voz está configurada como "0" numa máquina com duas GPUs
- **THEN** o job de voz e a prévia do VoxCPM2 rodam na GPU 0

#### Scenario: Automática (teste automatizado)
- **WHEN** a GPU da voz está em "Automática" numa máquina com duas GPUs
- **THEN** o job de voz roda na GPU 1

#### Scenario: Mesma GPU do ComfyUI (teste automatizado)
- **WHEN** o usuário escolhe para a voz a mesma GPU do ComfyUI
- **THEN** a seção mostra o aviso de que a placa será dividida
