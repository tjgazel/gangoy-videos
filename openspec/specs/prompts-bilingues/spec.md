# prompts-bilingues Specification

## Purpose
Prompts de imagem e de vídeo em dois campos, português (para o usuário) e inglês (para o ComfyUI), sincronizados pelo Ollama sob pedido, com a garantia de que só o inglês chega ao ComfyUI.

## Requirements

### Requirement: Pares de campos português e inglês
Cada texto visual SHALL ter um par editável português/inglês: ficha (`descricao_visual`, `descricao_visual_en`), imagem da cena (`prompt_visual_pt`, `prompt_visual`) e movimento (`prompt_movimento_pt`, `prompt_movimento`). Cada par SHALL guardar o hash dos dois lados na última sincronização ou geração. As listagens SHALL trazer `traducao_desatualizada: true` quando só um lado está preenchido ou o hash atual difere do guardado.

#### Scenario: Editar um lado desatualiza o par (teste automatizado)
- **WHEN** a ficha da Lia foi sincronizada e o cliente muda só a `descricao_visual`
- **THEN** a listagem de personagens traz a Lia com `traducao_desatualizada: true`

#### Scenario: Par gerado em dia (teste automatizado)
- **WHEN** o enredo grava uma cena com os dois lados do `prompt_visual`
- **THEN** a listagem de cenas traz a cena com `traducao_desatualizada: false`

### Requirement: Sincronização sob pedido
`POST /api/projetos/:id/traduzir` com `alvo` (`personagem` | `cena`), `chave` (id ou ordem), `campo` (`visual` | `movimento`) e `direcao` (`pt_en` | `en_pt`) SHALL enfileirar o job Ollama interativo `traduzir_campo` e responder 202; origem vazia SHALL dar 400. O job SHALL traduzir o lado de origem gravado pelo modelo de IA do sistema, mantendo os nomes próprios, e gravar o lado de destino e o hash do par.

#### Scenario: Português para inglês (teste automatizado)
- **WHEN** a cena 3 tem `prompt_visual_pt` "menina correndo na praia" e o cliente pede `pt_en`, e o Ollama fake devolve "girl running on the beach"
- **THEN** o `prompt_visual` da cena 3 é "girl running on the beach", o `prompt_visual_pt` não muda e o par fica em dia

#### Scenario: Inglês para português (teste automatizado)
- **WHEN** o cliente pede `en_pt` na ficha da Lia
- **THEN** só a `descricao_visual` muda

#### Scenario: Sincronizar na tela (verificação na tela)
- **WHEN** o usuário edita o campo em português de uma ficha, salva e clica em "Traduzir →"
- **THEN** o campo em inglês mostra a tradução depois do job, e o aviso "Tradução desatualizada" some

### Requirement: Detecção de português
Uma função pura `parece_portugues(texto, nomes)` SHALL dizer se um texto está em português: verdadeiro com pelo menos dois marcadores entre letras acentuadas do português (`ã õ ç á é í ó ú â ê ô à`) e palavras típicas (`que`, `com`, `uma`, `não`, `para`, `da`, `das`, `dos`, `ela`, `ele`, `seu`, `sua`, `cabelo`, `olhos`, `pele`, `roupa`). Os nomes dos personagens passados em `nomes` SHALL ser ignorados antes da contagem.

#### Scenario: Texto em inglês com nome acentuado (teste automatizado)
- **WHEN** o texto é "João, young man with short black hair, blue jacket" e `nomes` contém "João"
- **THEN** o resultado é falso

#### Scenario: Ficha em português (teste automatizado)
- **WHEN** o texto é "menina com cabelo ruivo e casaco verde"
- **THEN** o resultado é verdadeiro

### Requirement: Garantia do inglês na geração
Uma função `garantir_ingles(chat, modelo, texto, nomes)` SHALL devolver o texto sem chamar o Ollama quando ele não parece português e, quando parece, SHALL pedir a tradução ao modelo do projeto. Se a tradução ainda parecer português depois de duas tentativas, SHALL lançar `ErroOperacional`.

#### Scenario: Inglês não chama o Ollama (teste automatizado)
- **WHEN** o texto já está em inglês
- **THEN** o Ollama fake não recebe nenhum pedido e o texto volta igual

#### Scenario: Português traduzido (teste automatizado)
- **WHEN** o texto está em português e o Ollama fake devolve a tradução em inglês
- **THEN** a função devolve a tradução

### Requirement: Barreira no envio ao ComfyUI
`enviar_prompt` SHALL varrer o `inputs.text` dos nós de texto dos workflows de imagem e de vídeo e, se algum positivo parecer português, SHALL recusar o envio com `ErroOperacional` ("O prompt da cena está em português.") sem chamar o ComfyUI. O render de imagem e de vídeo de uma cena SHALL responder 409 com "Preencha o prompt em inglês" quando o `prompt_visual` da cena ou a `descricao_visual_en` de um presente com ficha estiver vazio ou parecer português.

#### Scenario: Prompt em português não sai (teste automatizado)
- **WHEN** um job de imagem chega a `enviar_prompt` com o positivo "menina com cabelo ruivo"
- **THEN** o job falha com a mensagem e o ComfyUI fake não recebe nenhum POST

#### Scenario: Nenhum português nos testes de render (teste automatizado)
- **WHEN** os testes de render de imagem e de movimento rodam com cenas e fichas em inglês
- **THEN** todos os POST recebidos pelo ComfyUI fake passam por `parece_portugues` com resultado falso

#### Scenario: Render bloqueado sem o inglês (teste automatizado)
- **WHEN** o cliente pede o render de uma cena cuja personagem presente só tem a ficha em português
- **THEN** a resposta é 409 com "Preencha o prompt em inglês" e nenhum job de imagem é criado

### Requirement: Tradução dos projetos existentes
`POST /api/projetos/:id/traduzir-prompts` SHALL enfileirar o job Ollama `traduzir_prompts` (referência `traducao:<id>`), que completa o lado vazio de cada par do projeto: a `descricao_visual_en` a partir da ficha, o `prompt_visual_pt` e o `prompt_movimento_pt` a partir do inglês, e o `prompt_visual` das cenas que não têm um, a partir da descrição. O job SHALL não mudar nenhum lado já preenchido.

#### Scenario: Projeto antigo completado (teste automatizado)
- **WHEN** o projeto tem uma ficha só em português e uma cena sem `prompt_visual`, e o job roda com o Ollama fake
- **THEN** a ficha ganha a `descricao_visual_en`, a cena ganha o `prompt_visual` e os lados já preenchidos não mudam

#### Scenario: Botão de completar (verificação na tela)
- **WHEN** o render de um projeto antigo responde 409 de prompt em inglês
- **THEN** a tela mostra "Completar as traduções", e depois do job o render é aceito
