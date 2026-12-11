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
O usuário SHALL poder criar vozes VoxCPM2 de dois tipos, salvas no banco e listadas no catálogo como `voxcpm/<id>`, com nome, gênero e faixa etária, e sem idioma (valem para canais `pt` e `en`):
- **desenhada:** descrição em texto e semente fixa;
- **clonada:** áudio de referência de 5 a 30 segundos, com transcrição opcional, copiado para a pasta de vozes do workspace.

#### Scenario: Criar voz desenhada (teste automatizado)
- **WHEN** `POST` de voz desenhada é chamado com nome, descrição e semente
- **THEN** a voz aparece no catálogo como `voxcpm/<id>`, com `origem: "design"`, `idioma` nulo e custo zero

### Requirement: Autorização e exclusão de vozes próprias
A voz clonada SHALL exigir a confirmação "Tenho autorização para usar esta voz". Uma voz SHALL ser apagada só por `DELETE /api/vozes-locais/:id`, e nenhuma outra operação (apagar série ou canal) SHALL apagar voz. Excluir uma voz usada em alguma série (narrador ou personagem) SHALL ser recusado com 409 em pt-BR, citando o canal e a série de cada uso e pedindo para trocar a voz nessas séries antes; a resposta SHALL trazer `usos` com `canal`, `serie` e `onde`. A lista `GET /api/vozes-locais` SHALL trazer os mesmos `usos` em cada voz (vazio quando não há uso). Voz sem uso SHALL ser apagada, com o arquivo de referência.

#### Scenario: Clonar sem autorização (teste automatizado)
- **WHEN** a voz clonada é enviada sem a confirmação de autorização
- **THEN** a resposta é 400 em pt-BR e nada é salvo

#### Scenario: Áudio de referência fora do limite (teste automatizado)
- **WHEN** o áudio enviado tem 2 ou 45 segundos
- **THEN** a resposta é 400 dizendo o limite de 5 a 30 segundos

#### Scenario: Excluir voz em uso (teste automatizado)
- **WHEN** a voz é a do narrador da série "Mistérios" do canal "Contos" e recebe `DELETE`
- **THEN** a resposta é 409, a mensagem cita "Contos" e "Mistérios" e pede para trocar a voz antes, `usos` traz `{ canal: "Contos", serie: "Mistérios", onde: "narrador" }`, e a voz continua

#### Scenario: Lista com os usos (teste automatizado)
- **WHEN** as vozes são listadas com uma voz usada pelo personagem Ana de uma série e outra sem uso
- **THEN** a primeira traz o uso com canal, série e "personagem Ana", e a segunda traz `usos` vazio

#### Scenario: Excluir voz sem uso (teste automatizado)
- **WHEN** uma voz desenhada sem uso recebe `DELETE`
- **THEN** a resposta é 204 e a voz sai do banco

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

### Requirement: Qualidade da voz desenhada
O sistema SHALL sintetizar com o VoxCPM2 usando 25 passos de inferência, igualar o volume de toda fala gerada e enviar ao modelo a descrição da voz em inglês.

#### Scenario: Passos de inferência
- **WHEN** o motor do VoxCPM2 sintetiza uma fala, de prévia ou de cena
- **THEN** usa 25 passos de inferência e `cfg_value` 2.0

#### Scenario: Volume igualado
- **WHEN** o áudio bruto do VoxCPM2 é convertido para WAV mono de 24 kHz
- **THEN** a conversão aplica a normalização de volume `loudnorm`, para as falas saírem com o mesmo volume

#### Scenario: Descrição em português
- **WHEN** a prévia de uma voz desenhada recebe uma descrição que parece português
- **THEN** o sistema a traduz para o inglês com o Ollama local, sintetiza com a tradução e a devolve como `descricao_modelo`
- **AND** a voz salva a partir da prévia guarda a descrição em inglês

#### Scenario: Descrição já em inglês
- **WHEN** a descrição não parece português
- **THEN** o sistema a usa como veio, sem chamar o Ollama

#### Scenario: Tradução falha
- **WHEN** o Ollama não consegue traduzir a descrição
- **THEN** a prévia responde com erro e sugere escrever a descrição em inglês

### Requirement: Vozes padrão
O app SHALL trazer uma lista versionada de 52 vozes padrão, em dois conjuntos de 26, um por idioma (`pt` e `en`). Cada conjunto SHALL ter 4 vozes por gênero em cada faixa (criança, adulto, idoso) e 2 de narrador, uma de cada gênero, na faixa adulto. Cada voz SHALL ter o id fixo `padrao-<chave>`; as chaves do conjunto `en` começam com `en_`. As 14 vozes anteriores SHALL continuar no conjunto `pt` com a mesma chave; a descrição e a semente SHALL mudar só quando a voz falhar na checagem de idioma, clareza, altura ou semelhança, e a troca SHALL ficar registrada no design.
- Na inicialização, o backend SHALL cadastrar no workspace cada chave da lista que ainda não foi semeada nesse workspace, sem gerar áudio, e SHALL guardar as chaves semeadas.
- Uma voz padrão apagada SHALL NOT voltar sozinha.
- "Restaurar vozes padrão" SHALL recriar, com o mesmo id e os mesmos dados da lista, só as vozes padrão que faltam.
- O catálogo SHALL marcar a voz padrão com `padrao: true` e com o idioma do conjunto.
- Quando a semeadura cadastra alguma voz, o aviso de vozes padrão SHALL ficar pendente, mesmo que já tenha sido fechado antes.

#### Scenario: Composição da lista (teste automatizado)
- **WHEN** o teste conta as vozes da lista por idioma, papel, gênero e faixa
- **THEN** cada idioma tem 4 vozes de personagem por gênero e faixa e 1 narrador por gênero, nenhuma chave se repete e toda voz de criança ou de idoso é desenhada

#### Scenario: Primeira inicialização (teste automatizado)
- **WHEN** o backend inicia num workspace sem vozes padrão semeadas e com o VoxCPM2 pronto
- **THEN** o catálogo traz as 52 vozes `voxcpm/padrao-<chave>` com `padrao: true`, idioma, gênero e faixa etária, e o aviso de vozes padrão fica pendente

#### Scenario: Workspace que já tinha as 14 (teste automatizado)
- **WHEN** o backend inicia num workspace que já semeou as 14 vozes anteriores, apagou `padrao-idoso_m2` e fechou o aviso
- **THEN** só as 38 vozes novas são cadastradas, `padrao-idoso_m2` continua apagada, as outras 13 não mudam e o aviso volta a ficar pendente

#### Scenario: Chave nova numa versão futura (teste automatizado)
- **WHEN** a lista ganha uma 53ª chave e o backend reinicia num workspace que já semeou as 52
- **THEN** só a voz nova é cadastrada

#### Scenario: Apagada não volta sozinha (teste automatizado)
- **WHEN** o usuário apaga `voxcpm/padrao-en_adulto_f1` e o backend reinicia
- **THEN** a voz continua apagada, e as outras seguem iguais, sem duplicar

#### Scenario: Restaurar (teste automatizado)
- **WHEN** o usuário restaura as vozes padrão com uma desenhada e uma clonada apagadas
- **THEN** as 2 voltam com o mesmo id e os mesmos dados, a clonada com o áudio de referência de volta no workspace, e nenhuma é duplicada

#### Scenario: Aviso único (teste automatizado)
- **WHEN** o usuário fecha o aviso de vozes padrão e o backend reinicia sem voz nova para semear
- **THEN** o aviso não aparece de novo

#### Scenario: Ouvir as vozes padrão (verificação na tela)
- **WHEN** o usuário abre "Gerenciar vozes" num workspace novo e ouve a prévia das 38 vozes novas
- **THEN** cada uma soa com o gênero e a faixa da etiqueta, as do conjunto `en` falam inglês sem sotaque brasileiro, e duas vozes da mesma combinação não se confundem

### Requirement: Renomear voz própria
O usuário SHALL poder renomear qualquer voz VoxCPM2 do catálogo (padrão, desenhada ou clonada) pelo painel "Gerenciar vozes". A troca SHALL mudar só o nome: o id `voxcpm/<id>`, o tipo, a descrição, a semente, o gênero, a faixa e as referências de personagens e narradores SHALL ficar iguais. Nome vazio SHALL ser recusado com 400 e a mesma mensagem da criação, e voz inexistente com 404.

#### Scenario: Renomear voz desenhada (teste automatizado)
- **WHEN** `PATCH /api/vozes-locais/:id` é chamado com `{ nome: "  Bruxa da floresta  " }` numa voz desenhada usada por um personagem
- **THEN** a resposta traz a voz com o nome "Bruxa da floresta", o mesmo id, descrição e semente, e o personagem continua com `voxcpm/<id>`

#### Scenario: Nome vazio (teste automatizado)
- **WHEN** o PATCH é chamado com `{ nome: "   " }`
- **THEN** a resposta é 400 com "Informe o nome da voz." e o nome antigo fica

#### Scenario: Voz inexistente (teste automatizado)
- **WHEN** o PATCH é chamado com um id que não existe
- **THEN** a resposta é 404

#### Scenario: Voz padrão renomeada continua renomeada (teste automatizado)
- **WHEN** a voz `padrao-adulto_m1` é renomeada para "Pastor" e depois rodam a semeadura das padrão e "Restaurar vozes padrão"
- **THEN** a voz continua com o nome "Pastor" e nenhuma voz é duplicada

#### Scenario: Renomear no painel (teste automatizado)
- **WHEN** o usuário clica no lápis de uma voz em "Gerenciar vozes", troca o nome e salva
- **THEN** a API de renomear é chamada com o id sem `voxcpm/` e o nome novo, a lista é recarregada e o painel emite `vozes-alteradas`; com erro, a mensagem aparece e o campo continua aberto

#### Scenario: Nome novo nas telas (verificação na tela)
- **WHEN** o usuário renomeia uma voz em uso e fecha o painel
- **THEN** o seletor de vozes e o cartão do personagem mostram o nome novo, e a voz soa igual

### Requirement: Nome único de voz
Duas vozes VoxCPM2 SHALL NOT ter o mesmo nome, comparado sem diferenciar maiúsculas e sem os espaços das pontas. Criar uma voz desenhada ou clonada, ou renomear uma voz, com o nome de outra SHALL ser recusado com 409 "Já existe uma voz chamada <nome>." e nada é gravado. Renomear uma voz para o próprio nome SHALL ser aceito. Ao recriar uma voz padrão cujo nome já está em uso por outra voz, o sistema SHALL usar "<nome> (padrão)".

#### Scenario: Criar com nome repetido (teste automatizado)
- **WHEN** já existe a voz "Bruxa má" e o usuário cria uma voz desenhada chamada " bruxa MÁ "
- **THEN** a resposta é 409 com "Já existe uma voz chamada bruxa MÁ." e o catálogo continua com uma só "Bruxa má"

#### Scenario: Clonar com nome repetido (teste automatizado)
- **WHEN** a voz clonada é enviada com o nome de uma voz existente
- **THEN** a resposta é 409 e nenhum arquivo de referência fica na pasta de vozes

#### Scenario: Renomear para nome de outra voz (teste automatizado)
- **WHEN** a voz "Lara" é renomeada para "Narradora"
- **THEN** a resposta é 409 e "Lara" mantém o nome

#### Scenario: Renomear para o próprio nome (teste automatizado)
- **WHEN** a voz "Lara" é renomeada para "LARA"
- **THEN** a resposta é 200 e o nome passa a ser "LARA"

#### Scenario: Restaurar padrão com nome ocupado (teste automatizado)
- **WHEN** a voz padrão "Narrador" foi excluída, o usuário criou outra voz chamada "Narrador" e roda "Restaurar vozes padrão"
- **THEN** a padrão volta com o id original e o nome "Narrador (padrão)"

### Requirement: Vozes padrão clonadas de amostras livres
O pacote do app SHALL trazer, para cada voz padrão clonada, um áudio de referência sintético (WAV mono de 24 kHz, de 5 a 30 segundos) e uma ficha com fonte, licença, link, voz de origem, transcrição e o hash do áudio. A única fonte aceita SHALL ser o Kokoro-82M, com licença `Apache-2.0`. Voz de criança e voz de idoso SHALL NOT ser clonadas.

#### Scenario: Pacote conferido (teste automatizado)
- **WHEN** o teste lê a lista de vozes padrão, as fichas e os áudios do pacote
- **THEN** toda voz clonada tem áudio de 5 a 30 segundos com o hash da ficha, fonte "Kokoro-82M" e licença "Apache-2.0"; não há ficha nem áudio sem voz na lista; e duas vozes não usam a mesma voz de origem

### Requirement: Semeadura das vozes padrão clonadas
Ao semear ou restaurar uma voz padrão clonada, o backend SHALL copiar o áudio do pacote para a pasta de vozes do workspace e cadastrar a voz como clonada, com a transcrição, a fonte, a licença e o link da ficha. Se o áudio não estiver no pacote, o backend SHALL deixar essa voz sem cadastrar e sem marcar como semeada, registrar o aviso e seguir com as outras.

#### Scenario: Semear voz clonada (teste automatizado)
- **WHEN** o backend semeia uma voz padrão clonada num workspace novo
- **THEN** o áudio de referência existe na pasta de vozes do workspace, e a voz aparece como clonada, com `padrao: true`, transcrição, fonte, licença e link

#### Scenario: Áudio ausente no pacote (teste automatizado)
- **WHEN** o áudio de uma voz clonada não existe no pacote e o backend inicia
- **THEN** as outras vozes são cadastradas, essa não, e na inicialização seguinte, com o áudio presente, ela é cadastrada

#### Scenario: Síntese com voz padrão clonada (teste automatizado)
- **WHEN** uma cena usa uma voz padrão clonada
- **THEN** o motor recebe o áudio de referência do workspace e a transcrição, como em qualquer voz clonada

### Requirement: Idioma da voz
Cada voz SHALL ter um idioma `pt`, `en` ou nenhum. Voz padrão SHALL ter o idioma do seu conjunto; voz criada pelo usuário SHALL ficar sem idioma; voz gerada para uma série SHALL ter o idioma do canal dela. Uma voz SHALL servir a uma série quando o idioma dela é o do canal da série ou quando ela não tem idioma; série sem canal conta como `pt`. A voz de uma série SHALL servir só à série dona: SHALL NOT entrar na escolha automática nem aparecer no seletor de voz de outra série, e a escolha manual dela em outra série SHALL ser recusada. Quando a série dona é apagada, a voz SHALL ficar sem série e passar a servir, como as demais vozes sem série, às séries do idioma dela.

#### Scenario: Conjunto do canal em inglês (teste automatizado)
- **WHEN** as vozes disponíveis para uma série de canal `en` são pedidas num workspace com as 52 vozes padrão e uma voz do usuário
- **THEN** a lista traz as 26 vozes `padrao-en_*` e a voz do usuário, e nenhuma voz do conjunto `pt`

#### Scenario: Voz da série fora das outras séries (teste automatizado)
- **WHEN** a série A tem uma voz gerada e as vozes disponíveis para a série B, do mesmo canal, são pedidas
- **THEN** a lista de B não traz a voz de A, e a lista de A traz

#### Scenario: Escolha manual em outra série recusada (teste automatizado)
- **WHEN** o usuário tenta salvar a voz da série A num personagem da série B
- **THEN** a resposta é um erro em pt-BR e o personagem não muda

#### Scenario: Catálogo informa a série dona (teste automatizado)
- **WHEN** o catálogo de vozes é listado
- **THEN** a voz gerada traz a série dona, e as vozes padrão e do usuário vêm sem série

#### Scenario: Voz da série apagada serve ao idioma (teste automatizado)
- **WHEN** a série A, de canal `pt`, é apagada e as vozes disponíveis para a série B, de canal `pt`, são pedidas
- **THEN** a lista de B traz a voz que era de A, e a lista de uma série de canal `en` não traz
