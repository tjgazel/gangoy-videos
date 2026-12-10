# Proposal

## Why

Com um documento (por exemplo, a bíblia nas páginas x a y) e `seguir_documento` ligado, o app hoje narra o recorte inteiro. O recorte é dividido em episódios pelo tamanho (`max_min_episodio × 600` caracteres), e a conferência "Narração completa do trecho" pede de novo quando alguma frase não virou fala. Ou seja, ela pune o resumo. O modo desligado (inspiração) resume, mas autoriza inventar cenas e falas. O usuário quer um meio-termo: contar **só os fatos relevantes, com outras palavras, sem inventar nada**.

## What Changes

- **O `seguir_documento` vira `modo_documento`**, com três valores:
  - `integral`: o comportamento atual com `seguir_documento` ligado;
  - `resumo`: o modo novo, **padrão** dos projetos novos com documento;
  - `inspiracao`: o comportamento atual com `seguir_documento` desligado.

  Os projetos existentes mantêm o comportamento que tinham.
- **Extração de fatos (modo resumo):** um job `extrair_fatos` lê o recorte em lotes e grava a lista de fatos. Cada fato tem o texto, a página de origem, a importância (`essencial`, `relevante` ou `detalhe`) e os personagens.
- **Nível de resumo:** `essencial`, `equilibrado` (padrão) ou `detalhado` pré-marca os fatos que entram. Trocar o nível remarca a lista sem chamar a IA de novo.
- **Revisão na aba Plano:** a lista de fatos aparece com a estimativa "N fatos ≈ M episódios" (cerca de 25 s por fato e `max_min_episodio` por episódio). O usuário pode tirar, juntar e reordenar fatos e depois clica em "Gerar episódios".
- **Episódios a partir dos fatos:** os fatos marcados são divididos em episódios e blocos. A IA dá título e resumo a cada episódio, e a fase 2 narra os fatos de cada bloco com outras palavras, usando o trecho das páginas como fonte.
- **Conferência invertida:** no modo resumo, os nomes próprios e os números da narração precisam existir no recorte. Se não existirem, o app pede de novo uma vez. Se ainda faltar, o episódio mostra quantos termos ficaram sem fonte.
- **Mudança depois de gerar:** os fatos que já pertencem a episódios com cenas ficam travados. Editar a lista só redistribui os fatos que vêm depois do último episódio gerado.

## Capabilities

### New Capabilities
- `resumo-fiel-documento`: extração de fatos, nível de resumo, revisão da lista, divisão em episódios pelos fatos e conferência invertida.

### Modified Capabilities
- `projetos`: o `seguir_documento` dá lugar a `modo_documento` e `nivel_resumo`.
- `documento-historia`: a divisão por tamanho, os prompts fiéis e a conferência de frases passam a valer só nos modos `integral` e `inspiracao`.

## Impact

- **Banco:** uma migration com `projetos.modo_documento` e `projetos.nivel_resumo`, a tabela `fatos_documento` e `episodios.termos_sem_fonte`.
- **Backend:** `enredo.ts` (o caminho do modo resumo no `gerar_plano` e na fase 2), um módulo novo de fatos, o job `extrair_fatos` e as rotas de fatos; os contratos e o esquema de projeto.
- **Frontend:** o seletor de modo no wizard e em Configurações, e a lista de fatos na aba Plano.

## Fora do escopo

- Editar o texto de um fato à mão. Ele só pode ser tirado, juntado com outro ou reordenado, porque editar o texto permitiria inventar fatos.
- Os formatos e o molde do roteiro (gancho, promessa, fechamento), que ficam para a change `formatos-de-video`.
- Calibrar automaticamente os 25 s por fato. O número fica fixo no design e só será ajustado depois do teste real.
- Mudar os modos `integral` e `inspiracao`, além de renomear o campo.
