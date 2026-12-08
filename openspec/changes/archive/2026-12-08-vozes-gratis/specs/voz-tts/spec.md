## MODIFIED Requirements

### Requirement: Lista de vozes disponíveis
`GET /api/vozes` SHALL devolver o catálogo unificado dos provedores de voz
disponíveis no formato `{ vozes, avisos }`. Cada voz SHALL trazer `id` qualificado
pelo provedor (`kokoro/<id>`, `eleven/<voice_id>` ou `voxcpm/<id>`), `provedor`,
`voice_id`, `nome`, `idioma`, `genero`, `faixa_etaria`, `origem`, `disponivel`,
`custo_creditos_por_caractere` e `modelo_padrao`. Só ids sem prefixo SHALL ser tratados
como Kokoro; um prefixo desconhecido SHALL ser recusado com erro em pt-BR, e não virar
Kokoro. Provedor sem chave ou sem instalação SHALL ser omitido com um aviso em
`avisos`; a resposta SHALL ser 200, nunca 500. Sem nenhum provedor disponível, `vozes`
SHALL ser vazio e `avisos` SHALL orientar a configuração. As vozes derivadas do Kokoro
SHALL continuar entrando só quando todos os componentes estiverem instalados.

#### Scenario: Vozes com motor presente (F3, teste automatizado)
- **WHEN** `GET /api/vozes` é chamado com o Kokoro respondendo
- **THEN** a resposta lista vozes pt-BR com id qualificado, nome, provedor e metadados

#### Scenario: Vozes com motor ausente (F3, teste automatizado)
- **WHEN** `GET /api/vozes` é chamado sem o Kokoro instalado e sem chave do ElevenLabs
- **THEN** a resposta é 200 com `vozes: []` e um aviso em pt-BR

#### Scenario: Catálogo só com componentes presentes (teste automatizado)
- **WHEN** o motor lista `pf_dora` e `if_sara`, e o catálogo tem `pf_dora:60+if_sara:40` e `pf_dora:60+af_heart:40`
- **THEN** a resposta inclui a primeira voz derivada, com o nome do catálogo e `genero: "feminino"`, e não inclui a segunda

#### Scenario: Vozes por idade (teste automatizado)
- **WHEN** o motor lista `pf_dora` e `pm_alex`
- **THEN** a resposta inclui seis vozes com ajuste de tom, todas com `provedor: "kokoro"`: menina e menino de ~6 e ~12 anos com `faixa_etaria: "crianca"`, vovó e vovô com `faixa_etaria: "idoso"`

#### Scenario: Catálogo com os dois provedores (teste automatizado)
- **WHEN** o Kokoro lista `pf_dora` e o ElevenLabs lista `abc123`, e os dois estão disponíveis
- **THEN** a resposta traz `kokoro/pf_dora` e `eleven/abc123`, cada um com provedor, idioma, gênero, faixa, origem e custo por caractere

#### Scenario: Catálogo com o VoxCPM2 (teste automatizado)
- **WHEN** o VoxCPM2 está pronto e há uma voz desenhada salva
- **THEN** a resposta traz `voxcpm/<id>` com `provedor: "voxcpm"`, `origem: "design"`, idioma `pt-BR` e custo zero

#### Scenario: Provedor ausente (teste automatizado)
- **WHEN** a chave do ElevenLabs não está configurada e o Kokoro está instalado
- **THEN** a resposta é 200 só com as vozes Kokoro e um aviso de que o ElevenLabs não está configurado

#### Scenario: Id legado (teste automatizado)
- **WHEN** o catálogo recebe `pf_dora` sem prefixo
- **THEN** a voz é devolvida como `kokoro/pf_dora`, com `provedor: "kokoro"` e `voice_id: "pf_dora"`

#### Scenario: Prefixo desconhecido (teste automatizado)
- **WHEN** uma cena tem a voz `azure/xyz` e o provedor não existe
- **THEN** a síntese falha com erro em pt-BR, sem chamar o Kokoro

### Requirement: Consumo de voz
Cada síntese concluída SHALL registrar provedor (`kokoro`, `eleven` ou `voxcpm`), modelo,
caracteres, créditos e data; as vozes locais registram zero crédito. Cada prévia paga que
chama o provedor SHALL também ser registrada, sem projeto. `GET /api/projetos/:id/voz/custo`
SHALL devolver o previsto (soma dos caracteres do roteiro atual por provedor), o realizado
do projeto no mês, as prévias do mês e a cota da conta (todos os projetos do mês mais as
prévias), com créditos, reais e restante. A interface SHALL avisar em 80% da cota. A
síntese em lote com qualquer cena de voz paga SHALL exigir `confirmar_custo: true`; sem
isso, a resposta SHALL ser 422 com o resumo de custo e nenhum job SHALL ser criado.

#### Scenario: Consumo agregado (teste automatizado)
- **WHEN** o mês tem duas sínteses ElevenLabs de 1.000 e 500 caracteres
- **THEN** o realizado traz 1.500 caracteres, 1.500 créditos e o restante da cota descontado

#### Scenario: Voz local sem crédito (teste automatizado)
- **WHEN** uma cena VoxCPM2 de 800 caracteres é sintetizada
- **THEN** o consumo registra `voxcpm` com 800 caracteres e 0 crédito, e a cota não muda

#### Scenario: Lote sem confirmação (teste automatizado)
- **WHEN** `POST /api/voz/:id` tenta sintetizar um projeto com voz ElevenLabs sem `confirmar_custo`
- **THEN** a resposta é 422 com o resumo de custo e nenhum job é criado

#### Scenario: Lote com confirmação (teste automatizado)
- **WHEN** o mesmo pedido envia `confirmar_custo: true`
- **THEN** a resposta é 202 e os jobs são enfileirados

#### Scenario: Aviso de 80% (teste automatizado)
- **WHEN** o realizado chega a 80% da cota mensal
- **THEN** a resposta de custo traz o indicador de alerta e a interface mostra o aviso
