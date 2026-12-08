# Tasks

> **Regras gerais:**
> - Uma tarefa por vez, com o teste escrito primeiro.
> - Nos testes não entram VoxCPM2, whisper, PowerShell, rede nem banco real: motor, transcritor, ffmpeg e ffprobe são falsos e injetados.
> - Antes de editar, confira o final de linha e mantenha o mesmo:
>   `python -c "d=open(f,'rb').read();print(d.count(b'\r\n'),d.count(b'\n'))"`.
>   Nunca use `sed -i`.
> - `servico_tts.ts` e `frontend/src/api.ts` são CRLF.

## 1. Prova de conceito

- [x] 1.1 Receita de instalação e qualidade (manual, com aprovação do usuário)
  - Cobre: design D1 e D5 (riscos "receita" e "qualidade")
  - Passos:
    - numa pasta de teste, aplicar a receita da D1 (restrições do torch, `--dry-run --report`, `--target` com `--no-deps`);
    - baixar o modelo `openbmb/VoxCPM2`;
    - gerar 3 frases em pt-BR (voz desenhada, voz clonada de um áudio do usuário e uma frase com números) na GPU 1;
    - medir tempo e VRAM e transcrever com o `faster-whisper` `small`.
  - Registrar no `design.md`:
    - a receita final, com os comandos e as versões;
    - os números medidos;
    - a avaliação do usuário (ouvir as 3).
  - O download (cerca de 6 a 8 GB) só começa depois do "pode baixar" do usuário.
  - Feito quando: o usuário aprovar a qualidade e a receita estiver no design; se reprovar, pausar a change.

## 2. Backend

- [x] 2.1 Terceiro provedor no tipo e no consumo
  - Cobre: voz-tts, Lista de vozes ("Prefixo desconhecido"); Consumo de voz ("Voz local sem crédito"); design D4
  - Arquivos:
    - `banco/migrations/035_provedor_voxcpm.sql` (novo);
    - `backend/modulos/voz.ts`;
    - `backend/modulos/consumo_voz.ts`;
    - `testes/voz_provedor_id.test.ts`;
    - `testes/voz_custo.test.ts`.
  - Teste primeiro:
    - `voxcpm/abc` separa provedor e id;
    - `azure/x` dá erro em pt-BR;
    - um consumo `voxcpm` é gravado com 0 crédito e não mexe na cota;
    - os dados antigos sobrevivem à migration.
  - Feito quando: os testes de voz e de custo ficam verdes.

- [x] 2.2 Vozes próprias no banco
  - Depende de: 2.1
  - Cobre: voz-local-voxcpm, Vozes próprias ("Criar voz desenhada"), Autorização e exclusão (os três cenários); design D3
  - Arquivos:
    - `banco/migrations/036_vozes_locais.sql` (novo);
    - `backend/modulos/vozes_locais.ts` (novo);
    - `testes/vozes_locais.test.ts` (novo).
  - Teste primeiro:
    - criar uma voz desenhada;
    - clonar sem autorização é recusado;
    - duração de 2 s ou de 45 s é recusada (ffprobe falso);
    - a referência vira `<workspace>/vozes/<id>.wav` (ffmpeg falso);
    - excluir uma voz em uso é recusado com o projeto citado.
  - Feito quando: o teste fica verde.

- [x] 2.3 Motor residente
  - Depende de: 2.1
  - Cobre: voz-local-voxcpm, Síntese ("Motor residente e GPU"); design D2
  - Arquivos:
    - `ferramentas/tts/voxcpm_motor.py` (novo);
    - `backend/modulos/motor_voxcpm.ts` (novo);
    - `testes/motor_voxcpm.test.ts` (novo).
  - Teste primeiro, com spawn falso:
    - o motor sobe uma vez para 3 sínteses;
    - o env tem `CUDA_VISIBLE_DEVICES` e `GANGOY_VOZ_LOCAL_SITE` (no lugar do `PYTHONPATH`, que o Python embutido ignora por causa do `python311._pth`; o motor faz `sys.path.insert(0, site)` antes de importar o `voxcpm`);
    - trocar de GPU reinicia o motor;
    - o motor é encerrado ao ficar ocioso (relógio falso);
    - cancelar manda `cancelar` e mata o processo depois de 5 s;
    - a falha vira erro em pt-BR.
  - O script Python segue a API da design (Context7) e responde `carregar`/`sintetizar`/`cancelar`; ele não entra nos testes.
  - Feito quando: o teste fica verde.

- [x] 2.4 Provedor no catálogo e roteamento da síntese
  - Depende de: 2.2 e 2.3
  - Cobre: voz-tts, Lista de vozes ("Catálogo com o VoxCPM2"); voz-local-voxcpm, Síntese ("Síntese roteada", "Falha sem trocar de provedor")
  - Arquivos:
    - `backend/modulos/provedor_voxcpm.ts` (novo);
    - `backend/modulos/servico_tts.ts`;
    - `backend/rotas/voz.ts`;
    - `backend/modulos/job_sintetizar_voz.ts` (passa a GPU);
    - `testes/voz_voxcpm_sintese.test.ts` (novo).
  - Teste primeiro:
    - o catálogo traz `voxcpm/<id>` com custo zero;
    - sem o motor pronto, omite o provedor com aviso;
    - a síntese manda descrição, semente ou referência ao motor falso e normaliza para 24 kHz;
    - a falha preserva o `audio.wav` anterior e não chama o Kokoro.
  - Feito quando: o teste e a suíte de voz ficam verdes.

- [x] 2.5 Rotas de vozes próprias
  - Depende de: 2.4
  - Cobre: voz-local-voxcpm, Vozes próprias e Autorização (pela API)
  - Arquivos:
    - `backend/rotas/vozes_locais.ts` (novo);
    - `backend/servidor.ts`;
    - `compartilhado/contratos/vozes_locais.ts` (novo);
    - `testes/rotas_vozes_locais.test.ts` (novo).
  - Rotas:
    - `GET` lista;
    - `POST` desenhada;
    - `POST` clonada (upload do áudio);
    - `POST` prévia de desenho sem salvar (devolve o WAV e a semente);
    - `DELETE`.
  - Teste primeiro: os códigos 201, 400 e 409 e as mensagens em pt-BR.
  - Feito quando: o teste fica verde.

- [x] 2.6 Ferramenta VoxCPM2 e transcritor
  - Depende de: 1.1
  - Cobre: voz-local-voxcpm, VoxCPM2 como ferramenta ("Instalação não altera o torch", "Sonda sem GPU adequada"); design D1
  - Arquivos:
    - `backend/modulos/instalar_voz_local.ts` (novo);
    - `backend/modulos/ferramentas.ts`;
    - `backend/modulos/versoes_ferramentas.ts`;
    - `testes/instalar_voz_local.test.ts` (novo);
    - `testes/ferramentas_voz_local.test.ts` (novo).
  - Teste primeiro, com executor de comandos falso:
    - a receita da 1.1 (`--target`, restrições, `--no-deps`) é seguida;
    - nenhum pip roda no Python compartilhado sem `--target`;
    - a sonda responde "pronto", "não instalado" e "indisponível" (sem NVIDIA ou VRAM abaixo de 8 GB);
    - o transcritor tem sonda própria.
  - Feito quando: os testes ficam verdes.

## 3. Pronúncia

- [x] 3.1 Comparação de pronúncia
  - Cobre: checagem-pronuncia, Checagem de pronúncia da cena ("Áudio fiel", "Palavra trocada"); design D5
  - Arquivos: `backend/modulos/comparar_pronuncia.ts` (novo) e `testes/comparar_pronuncia.test.ts` (novo)
  - Teste primeiro:
    - pontuação e maiúsculas são ignoradas;
    - "12" equivale a "doze" e "1960" a "mil novecentos e sessenta";
    - troca, falta e sobra de palavra;
    - trecho divergente "voou" → "vou";
    - texto vazio.
  - Feito quando: o teste fica verde.

- [x] 3.2 Transcritor
  - Depende de: 2.6
  - Cobre: checagem-pronuncia, Checagem sem transcritor
  - Arquivos:
    - `ferramentas/tts/transcrever.py` (novo);
    - `backend/modulos/transcritor.ts` (novo);
    - `testes/transcritor.test.ts` (novo).
  - Teste primeiro, com spawn falso:
    - envia o caminho do WAV e recebe o texto;
    - sem o transcritor instalado, devolve "ausente" sem lançar erro;
    - o timeout e o abort encerram o processo.
  - Feito quando: o teste fica verde.

- [x] 3.3 Checagem e tentativas no job
  - Depende de: 3.1, 3.2 e 2.4
  - Cobre: checagem-pronuncia, Nova tentativa automática (os três cenários) e "Sem transcritor" (no job)
  - Arquivos:
    - `banco/migrations/037_cena_pronuncia.sql` (novo);
    - `backend/modulos/job_sintetizar_voz.ts`;
    - `backend/modulos/cenas.ts` (ou onde a cena é lida, para expor os campos);
    - `testes/job_sintetizar_voz_pronuncia.test.ts` (novo).
  - Teste primeiro:
    - uma voz VoxCPM2 com 0,6 e depois 0,95 grava a segunda tentativa, com outra semente, e fica "ok";
    - uma voz ElevenLabs com 0,6 chama o provedor uma vez e fica "revisar";
    - três tentativas abaixo do limite gravam a melhor e ficam "revisar";
    - sem transcritor, a cena fica "nao_verificada";
    - o consumo registra uma linha por cena.
  - Feito quando: o teste e a suíte do job ficam verdes.

## 4. Frontend

- [x] 4.1 Provedor VoxCPM2 no seletor e no teste cego
  - Depende de: 2.4
  - Cobre: telas-projeto, Teste cego (os quatro cenários automatizados); design D6
  - Arquivos:
    - `frontend/src/componentes/voz/ordem_vozes.ts`;
    - `frontend/src/componentes/voz/teste_cego_voz.vue`;
    - `frontend/src/api.ts`;
    - `testes/ui/teste_cego_voz.test.ts`;
    - `testes/ui/seletor_voz_provedor.test.ts`.
  - Teste primeiro:
    - o chip "Local (VoxCPM2)" aparece;
    - com os três provedores, o teste cego traz pelo menos um de cada;
    - sem ElevenLabs, os quatro candidatos vêm de Kokoro e VoxCPM2.
  - Feito quando: os testes de UI ficam verdes.

- [x] 4.2 Diálogo "Criar voz"
  - Depende de: 2.5 e 4.1
  - Cobre: voz-local-voxcpm, Vozes próprias ("Desenhar e ouvir", pela parte automatizada)
  - Arquivos:
    - `frontend/src/componentes/voz/criar_voz.vue` (novo);
    - `frontend/src/componentes/voz/voz_config.vue` (botão);
    - `frontend/src/api.ts`;
    - `testes/ui/criar_voz.test.ts` (novo).
  - Teste primeiro:
    - a aba Desenhar faz descrever, ouvir, trocar a semente e salvar com a última semente ouvida;
    - na aba Clonar, enviar sem marcar a autorização fica bloqueado e o erro de duração aparece;
    - depois de salvar, o seletor recarrega.
  - Feito quando: o teste fica verde.

- [x] 4.3 Aviso de pronúncia na cena
  - Depende de: 3.3
  - Cobre: telas-projeto, Aviso de pronúncia na cena ("Cena a revisar", "Filtro de cenas")
  - Arquivos:
    - o componente da cena na tela do episódio (localize com grep por `assinatura_voz` ou `voz_audio` no frontend);
    - a lista de cenas do episódio;
    - `testes/ui/pronuncia_cena.test.ts` (novo).
  - Teste primeiro:
    - a cena com 0,6 mostra "Pronúncia a revisar", 60% e o trecho;
    - o filtro mostra só as cenas a revisar.
  - Feito quando: o teste fica verde.

- [x] 4.4 GPU da voz configurável
  - Pedido do usuário na verificação da 5.1: cada máquina tem uma configuração diferente.
  - Cobre: voz-local-voxcpm, GPU da voz configurável (os três cenários)
  - Arquivos:
    - `backend/modulos/agendador_gpu.ts` (escolher_gpu aceita a GPU da voz);
    - `backend/rotas/recursos.ts` (GET/PUT da chave `gpu_voz`, como `gpu_comfyui`);
    - `backend/servidor.ts` e `backend/modulos/executor_jobs.ts` (passam a GPU da voz ao agendador e às prévias);
    - `frontend/src/telas/sistema.vue` (seção "GPU da voz") e `frontend/src/api.ts`;
    - testes de agendador, rotas de recursos e tela Sistema.
  - Teste primeiro: os três cenários.
  - Feito quando: os testes ficam verdes.

## 5. Verificação

- [x] 5.1 Verificação final
  - Depende de: todas as anteriores
  - Passos:
    - rodar a suíte completa, `typecheck` e `graphify update .`;
    - na tela:
      - instalar o VoxCPM2;
      - criar uma voz desenhada e uma clonada (com áudio do próprio usuário);
      - rodar o teste cego com os três provedores;
      - gerar um episódio curto e conferir os avisos de pronúncia;
      - confirmar que o ComfyUI continua gerando imagem.
  - Cobre: os cenários "(verificação na tela)".
  - Feito quando: a suíte fica verde e o usuário confirma na tela.
