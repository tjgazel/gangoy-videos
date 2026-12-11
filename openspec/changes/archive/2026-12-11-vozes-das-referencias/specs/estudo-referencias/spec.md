# Spec Delta

## ADDED Requirements

### Requirement: Perfil do narrador na ficha do vídeo
O estudo de um vídeo com fala SHALL gravar na ficha o perfil do narrador: gênero, idade aparente, altura da voz (Hz), variação da entonação, ritmo de fala (palavras por minuto contando só o tempo de fala), tom (texto em pt-BR escrito pelo modelo), sotaque e as medidas do timbre. Vídeo sem fala transcrita SHALL ficar sem perfil. Sem o medidor de voz, o perfil SHALL trazer só ritmo, tom e sotaque, e o resto da ficha SHALL ser gravado.

#### Scenario: Perfil gravado (teste automatizado)
- **WHEN** o job estuda um vídeo com transcritor, medidor e Ollama simulados, com trechos de fala medindo 118 Hz
- **THEN** a ficha traz o narrador com gênero `masculino`, altura 118, ritmo de fala, tom e as medidas do timbre

#### Scenario: Vídeo sem fala (teste automatizado)
- **WHEN** o vídeo não tem fala transcrita
- **THEN** a ficha é gravada com o narrador nulo

#### Scenario: Medidor ausente (teste automatizado)
- **WHEN** o medidor de voz não está instalado
- **THEN** a ficha é gravada, com o narrador sem gênero, sem altura e sem timbre, e com ritmo de fala e tom

### Requirement: Gênero, idade e sotaque do narrador
O gênero SHALL vir da altura medida: `masculino` abaixo de 155 Hz, `feminino` de 175 a 280 Hz e indefinido fora disso. Quando os trechos medidos divergem demais entre si (mais de uma voz, ou música alta), a altura e o gênero SHALL ficar indefinidos. A idade aparente SHALL ser gravada como `adulto`, marcada como presumida. O sotaque SHALL ser presumido pelo idioma da fala: `brasileiro` em `pt`, `americano` em `en` e nenhum nos demais idiomas.

#### Scenario: Limiares do gênero (teste automatizado)
- **WHEN** a altura medida é 120 Hz, 165 Hz e 210 Hz
- **THEN** o gênero fica `masculino`, indefinido e `feminino`

#### Scenario: Duas vozes no vídeo (teste automatizado)
- **WHEN** os trechos medem 110 Hz, 115 Hz e 220 Hz
- **THEN** a altura e o gênero ficam indefinidos

#### Scenario: Sotaque presumido (teste automatizado)
- **WHEN** a fala é detectada em `en`, em `pt` e em `es`
- **THEN** o sotaque fica `americano`, `brasileiro` e nulo

### Requirement: Medição só de trechos de fala, sem guardar áudio
A voz do narrador SHALL ser medida em até 5 trechos de 10 s tirados dos segmentos de fala e espalhados pelo vídeo. Os áudios dos trechos SHALL ficar só na pasta temporária do estudo e SHALL ser apagados com ela. Da voz do narrador SHALL ficar gravado apenas texto e números.

#### Scenario: Trechos escolhidos (teste automatizado)
- **WHEN** a transcrição tem 40 segmentos de fala ao longo de 10 minutos
- **THEN** são escolhidos 5 trechos de 10 s dentro de segmentos de fala, em pontos diferentes do vídeo

#### Scenario: Nenhum áudio fica (teste automatizado)
- **WHEN** o job de estudo termina com sucesso ou com erro
- **THEN** a pasta temporária fica vazia, sem os trechos de áudio

### Requirement: Perfil do narrador na ficha do canal
A ficha do canal SHALL trazer o perfil resumido do narrador, calculado sem IA a partir das fichas dos vídeos: o gênero da maioria (empate fica indefinido), a mediana da altura dos vídeos desse gênero, as médias da variação e do ritmo de fala, o tom e o sotaque mais frequentes e o número de vídeos considerados. Sem nenhum vídeo com perfil, o perfil do canal SHALL ficar nulo.

#### Scenario: Maioria masculina (teste automatizado)
- **WHEN** três fichas trazem narrador masculino com 110, 120 e 124 Hz e uma traz narradora com 205 Hz
- **THEN** o perfil do canal fica `masculino`, com altura 120 e 3 vídeos considerados

#### Scenario: Canal sem narrador (teste automatizado)
- **WHEN** nenhuma ficha de vídeo tem perfil do narrador
- **THEN** o perfil do narrador do canal fica nulo

### Requirement: Estudar de novo
`POST /api/referencias/:id/estudar` SHALL aceitar `refazer: true`. Nesse caso SHALL enfileirar o estudo de todos os vídeos selecionados, com ou sem ficha, e a ficha nova SHALL substituir a anterior. A linha da referência estudada na Biblioteca SHALL ter o botão "Estudar de novo".

#### Scenario: Refazer pela API (teste automatizado)
- **WHEN** uma referência com 3 vídeos selecionados e já estudados recebe o pedido com `refazer: true`
- **THEN** 3 jobs `estudar_video` são enfileirados; sem `refazer`, nenhum

#### Scenario: Botão na Biblioteca (teste automatizado)
- **WHEN** o usuário clica em "Estudar de novo" numa referência estudada
- **THEN** a API de estudo é chamada com `refazer: true` e a linha mostra o progresso

### Requirement: Narrador nas fichas da Biblioteca
A ficha do vídeo e a ficha do canal na Biblioteca SHALL mostrar o narrador: gênero, idade aparente com a marca "presumida", altura em Hz, ritmo de fala, tom e sotaque com a marca "presumido". Valor indefinido SHALL aparecer como "não medido". Ficha sem perfil SHALL mostrar "Narrador não medido".

#### Scenario: Ficha com narrador (teste automatizado)
- **WHEN** a ficha do canal traz narrador `masculino`, 120 Hz, 152 palavras por minuto e sotaque `brasileiro`
- **THEN** a tela mostra "Masculino", "Adulto (presumida)", "120 Hz", "152 palavras por minuto" e "Brasileiro (presumido)"

#### Scenario: Ficha antiga (teste automatizado)
- **WHEN** a ficha não tem perfil do narrador
- **THEN** a tela mostra "Narrador não medido"

#### Scenario: Perfil plausível na tela (verificação na tela)
- **WHEN** o usuário clica em "Estudar de novo" num canal de narrador masculino e noutro de narradora
- **THEN** as fichas mostram o gênero certo de cada um e altura, ritmo e tom plausíveis
