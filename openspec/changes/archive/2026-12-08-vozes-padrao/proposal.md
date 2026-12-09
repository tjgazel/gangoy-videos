## Why

O criador de voz do VoxCPM2 já atende toda a produção. O usuário decidiu ficar só com ele e fez dois pedidos:
- o sistema recém-instalado já vem com vozes prontas (crianças, adultos, idosos e narradores, dos dois gêneros);
- as outras opções de voz saem: Kokoro e ElevenLabs. O sistema passa a exigir placa NVIDIA com 8 GB ou mais.

## What Changes

- **Vozes padrão:**
  - Uma lista versionada de 14 vozes desenhadas (descrição e semente escolhidas pelo usuário), com id fixo `voxcpm/padrao-<chave>`:
    - 4 de criança, 4 de adulto e 4 de idoso, com 2 masculinas e 2 femininas em cada faixa;
    - 2 de narrador, uma masculina e uma feminina.
  - O app as cadastra sozinho no workspace, uma vez por chave, sem gerar nem empacotar áudio.
  - Um aviso único avisa que as vozes padrão estão prontas.
  - O botão "Restaurar vozes padrão" recria as que o usuário apagou.
- **BREAKING:** remoção completa do Kokoro e do ElevenLabs:
  - o Kokoro sai do painel Ferramentas e também saem a síntese Kokoro, as misturas e os ajustes de tom;
  - o ElevenLabs sai: o adaptador, o cartão em Configurações e o teste de conexão;
  - saem o custo e a cota de voz, a confirmação de custo e o teste cego de vozes.
- **BREAKING:** só existe o provedor `voxcpm`. Um id sem prefixo ou com outro prefixo é recusado.
- **Troca das vozes antigas:**
  - Na inicialização, narradores e personagens que ainda usam uma voz Kokoro ou ElevenLabs recebem a voz padrão do mesmo gênero e faixa etária.
  - O áudio já gerado fica. As cenas aparecem desatualizadas até o usuário gerar de novo.
- **Novos padrões:**
  - O narrador de um projeto novo passa a ser `voxcpm/padrao-narrador_f`.
  - O elenco automático escolhe entre as vozes do VoxCPM2 pelo gênero e pela faixa etária salvos na voz.
- **Sem GPU compatível:** sem placa NVIDIA com 8 GB, o catálogo fica vazio e mostra um aviso que explica a exigência. Não há outra voz de reserva.

## Capabilities

### New Capabilities
(nenhuma)

### Modified Capabilities
- `voz-local-voxcpm`: ganha as vozes padrão.
- `voz-tts`: perde Kokoro, ElevenLabs, misturas, ajuste de tom, normalização de nuvem e consumo. Catálogo, resolução, gênero, rodízio, prévia e provedor fixo passam a ser só VoxCPM2. Ganha a troca das vozes antigas.
- `configuracao-provedores`: o cartão ElevenLabs sai e a chave salva é apagada.
- `telas-projeto`: saem o teste cego e o custo da voz. O seletor passa a ser só VoxCPM2 e mostra a etiqueta "Padrão".
- `personagens`: o elenco automático escolhe só entre vozes VoxCPM2, e o `provedor_elenco` deixa de existir.
- `checagem-pronuncia`: a regra de voz paga sai.
- `ferramentas-ollama` e `instalador-windows`: o Kokoro sai da lista de ferramentas.

## Impact

- Banco:
  - a migration 038 apaga as tabelas `consumo_voz` e `consumo_voz_previa` e as linhas `elevenlabs` da tabela `provedores`;
  - a coluna `projetos.provedor_elenco` fica, mas sem uso.
- Backend:
  - saem `elevenlabs.ts`, `consumo_voz.ts`, `instalar_kokoro.ts` e `vozes_derivadas.ts`, mais as rotas de custo e de teste do ElevenLabs;
  - `servico_tts.ts`, `voz.ts`, `enredo.ts`, `job_sintetizar_voz.ts`, `projetos.ts`, `provedores.ts`, `ferramentas.ts`, `config.ts` e `servidor.ts` são enxugados;
  - `vozes_locais.ts` passa a semear e restaurar as vozes padrão.
- Frontend:
  - saem `custo_voz.vue`, `teste_cego_voz.vue` e o cartão ElevenLabs;
  - o seletor, o cabeçalho do episódio, a aba Configurações e `api.ts` são enxugados;
  - entram o aviso e o botão de restaurar.
- Ferramentas: saem `ferramentas/tts/sintetizar.py` e o teste pytest dele.
- Testes: cerca de 16 arquivos saem e as fixtures com `pf_dora` passam a usar ids `voxcpm/`.
- Fora do escopo:
  - apagar do disco a pasta `ferramentas/kokoro` ou os pacotes Python do Kokoro (o usuário pode apagar à mão);
  - reconstruir a tabela `projetos` para tirar `provedor_elenco` e o `DEFAULT 'pf_dora'`;
  - vozes padrão clonadas;
  - atualizar a descrição de uma voz padrão já cadastrada quando a lista mudar (só chaves novas entram).
