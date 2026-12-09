## Context

O mapa do código (sessão de 08/12) achou o Kokoro e o ElevenLabs em 139 arquivos. Os pontos centrais:

- `servico_tts.ts`: só o ramo `voxcpm` sobrevive.
- `voz.ts`:
  - `separar_provedor` transforma um id sem `/` em `kokoro`;
  - `escolher_voz` e `genero_da_voz` leem o gênero pelo id Kokoro;
  - `faixa_da_voz` vem de `vozes_derivadas.ts`.
- `enredo.ts:468` (`ler_ids_vozes`): lista só vozes Kokoro, e por isso hoje o elenco automático nunca escolhe uma voz VoxCPM2.
- `assinatura_cena.ts`: usa `id_para_assinatura`.
- Os 99 testes que citam os termos.

## Goals / Non-Goals

**Goals:**
- um único provedor de voz (`voxcpm`);
- 14 vozes prontas em todo workspace;
- projetos antigos continuam abrindo e sintetizando sem ação manual.

**Non-Goals:**
- apagar arquivos do Kokoro do disco;
- reconstruir a tabela `projetos`;
- uma voz de reserva para máquinas sem NVIDIA.

## Decisions

1. **Id fixo `padrao-<chave>` em vez de uma coluna `padrao`.**
   - A restauração recria a voz com o mesmo id, então os projetos que a usavam voltam a funcionar sem remapear nada.
   - O catálogo calcula `padrao` pelo prefixo do id, e a migration 038 não precisa mexer em `vozes_locais`.
   - Descartado: um UUID novo mais a coluna `padrao`, porque a restauração deixaria órfãos os projetos que usavam a voz apagada.
2. **A lista fica em `compartilhado/vozes_padrao.ts`** (chave, nome, descrição, semente, gênero e faixa). O front usa a mesma lista para a ordem do seletor. As sementes saem da página de candidatas (A=11, B=42, C=777), conforme a escolha do usuário.
3. **Semear na inicialização do backend, e não quando a sonda fica pronta.**
   - A voz desenhada é só uma linha no banco, então não depende do motor.
   - Semear no boot garante que a troca das vozes antigas e o narrador padrão sempre tenham uma voz de destino.
   - Para o usuário, nada muda: o catálogo só mostra as vozes do VoxCPM2 quando o motor está pronto.
   - A configuração `vozes_padrao_semeadas` guarda a lista JSON das chaves já semeadas. Só uma chave ausente dessa lista é inserida, e assim uma voz apagada não volta sozinha.
   - A configuração `aviso_vozes_padrao` vale `pendente` ou `visto`.
   - Descartado: semear quando a sonda fica pronta, porque a migração das vozes antigas ficaria esperando a GPU.
4. **A troca das vozes antigas roda no boot, logo depois de semear, num módulo próprio (`migrar_vozes_antigas.ts`).**
   - Personagens: `escolher_voz` só sobre as vozes padrão, processando os personagens em ordem de id para manter o rodízio estável.
   - Narrador: `narrador_m` quando o id antigo for Kokoro masculino; nos demais casos, `narrador_f`.
   - É idempotente: só toca em ids que não começam com `voxcpm/`.
   - `cenas.voz_audio` não muda, então a assinatura difere e as cenas ficam desatualizadas, como o usuário aceitou ("o áudio já gerado fica").
   - Descartado: uma migration SQL, porque o rodízio por gênero e faixa precisa da regra em TS.
5. **`escolher_voz` passa a receber `{ id, genero, faixa_etaria }[]`, e não mais ids.**
   - `ler_ids_vozes` é trocado por uma leitura de `vozes_locais` com o banco (padrão primeiro, na ordem da lista, depois as do usuário por `criada_em`).
   - As vozes de narrador contam como adulto e entram no rodízio, mas o narrador do projeto sai dele (regra atual).
6. **`separar_provedor` aceita só `voxcpm/`.**
   - O id sem prefixo deixa de virar Kokoro.
   - `id_para_assinatura` fica igual ao id qualificado.
   - O contrato do projeto perde `provedor_elenco` e o `.default('pf_dora')`. A criação do projeto grava `voxcpm/padrao-narrador_f`.
7. **A migration 038 apaga `consumo_voz`, `consumo_voz_previa` e as linhas `provedor='elevenlabs'` de `provedores`.** A coluna `projetos.provedor_elenco` e o `DEFAULT 'pf_dora'` ficam no esquema, sem uso, porque reconstruir `projetos` (com FKs de episódios, cenas e personagens) traz mais risco do que ganho.
8. **A síntese em lote deixa de aceitar `confirmar_custo`.** O campo, se vier, é ignorado (o contrato o tira com `.strip()`), para não quebrar um frontend antigo aberto.
9. **A pronúncia sempre repete na voz local.** O ramo "voz paga, uma tentativa" sai de `job_sintetizar_voz.ts`.
10. **Sem a sonda do VoxCPM2 pronta, o aviso do catálogo é o `motivo` da sonda,** que já cita "8 GB" quando falta a GPU. Não é preciso um texto novo.

## Risks / Trade-offs

- [O backend roda a troca e o usuário perde a voz antiga sem perceber] → As cenas ficam desatualizadas, a tela mostra isso, e o áudio antigo continua tocando até ele gerar de novo.
- [Uma máquina sem NVIDIA fica sem voz alguma] → Foi uma escolha do usuário. O aviso do catálogo e o painel Ferramentas dizem o motivo.
- [Muitos testes mudam de uma vez] → As tarefas removem os testes junto com o código que eles cobrem, e cada tarefa termina com a suíte verde.
- [Pacotes do Kokoro e `ferramentas/kokoro` sobram no disco] → Isso não afeta o funcionamento e fica registrado no resumo final para o usuário apagar.

## Migration Plan

Na primeira inicialização depois da atualização, nesta ordem:
1. a migration 038;
2. semear as vozes padrão;
3. trocar as vozes antigas.

Não há rollback automático: voltar à versão anterior exigiria uma cópia do banco feita antes da atualização (a tarefa de verificação pede essa cópia antes do teste na tela).

## Open Questions

- As sementes das 14 vozes aguardam a escolha do usuário na página de candidatas. A tarefa 1.1 só fecha com elas.
