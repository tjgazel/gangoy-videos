# Tasks

> Uma tarefa por vez, teste primeiro, sem rede real nem downloads nos testes. Antes de editar, confira o final de linha (`python -c "d=open(f,'rb').read();print(d.count(b'\r\n'),d.count(b'\n'))"`) e mantenha; nunca use `sed -i`. Depende de `navegacao-por-episodio` arquivada antes (a capability `painel-projeto`).

## 1. Backend

- [x] 1.1 Catálogo com LoRAs, descrição e licença
  - Modelo: sonnet
  - Cobre: modelos-peso, Catálogo de modelos com estado de instalação (os cinco cenários); design D1 e D2
  - Arquivos: `backend/modulos/catalogo_modelos.ts`, `testes/catalogo_modelos.test.ts`, `testes/catalogo_tipos.test.ts`
  - Teste primeiro: "LoRA de estilo no catálogo", a pasta `loras`, todos os itens com `descricao` e `licenca`, e `checkpoint_padrao` sem LoRAs. Os tamanhos e URLs vêm da tabela do design.
  - Feito quando: os testes e a suíte de modelos verdes

- [x] 1.2 Gatilho do estilo no prompt
  - Modelo: haiku
  - Cobre: render-comfyui, Gatilho do estilo no prompt (os dois cenários); design D4
  - Arquivos: `backend/modulos/prompt_cena.ts`, `testes/prompt_cena.test.ts`
  - Teste primeiro: os cenários; a cena sem estilo continua igual.
  - Feito quando: os testes e a suíte de render verdes

## 2. Frontend

- [x] 2.1 Seção Modelos agrupada e com descrição
  - Modelo: sonnet
  - Cobre: modelos-peso, Seção Modelos na tela Sistema ("Grupos e descrição" e "Instalar pela tela"); design D6
  - Arquivos: `frontend/src/componentes/secao_modelos.vue`, `frontend/src/api.ts`, `testes/ui/secao_modelos.test.ts`
  - Teste primeiro: os três grupos com a descrição, e o instalar com progresso continuando igual.
  - Feito quando: o teste verde e o typecheck limpo

- [x] 2.2 Descrição do checkpoint e do estilo na Configurações
  - Modelo: sonnet
  - Cobre: painel-projeto, Descrição do checkpoint e do estilo (os dois cenários); design D3
  - Arquivos: `frontend/src/componentes/projeto/selecao_imagem.vue` (novo: checkpoint e estilo com a descrição), `frontend/src/telas/projeto/aba_configuracoes.vue`, `testes/ui/selecao_imagem.test.ts` (novo), `testes/ui/aba_configuracoes.test.ts`
  - Teste primeiro: os cenários e "Sem estilo". O componente separado mantém a aba abaixo de 300 linhas.
  - Feito quando: o teste verde

- [x] 2.3 Duração do episódio editável
  - Modelo: sonnet
  - Cobre: painel-projeto, Duração do episódio editável (os dois cenários); design D5
  - Arquivos: `frontend/src/telas/projeto/aba_configuracoes.vue`, `testes/ui/aba_configuracoes.test.ts`
  - Teste primeiro: os cenários, mais cancelar sem gravar.
  - Feito quando: o teste verde e o typecheck limpo

## 3. Verificação

- [x] 3.1 Suíte completa e conferência na tela
  - Modelo: sonnet
  - Cobre: modelos-peso, "Download real visível"; a descrição na tela; o efeito dos estilos
  - Passos: `npx vitest run` e `npm run typecheck`; `graphify update .`; reiniciar o `npm run dev`; no Chrome:
    - conferir Sistema › Modelos agrupada e com as descrições;
    - **pedir autorização ao usuário antes de qualquer download**; com ela, instalar uma LoRA pequena (aquarela, 12 MB);
    - escolher o estilo no Gênesis, gerar a imagem de uma cena e comparar com a imagem sem estilo;
    - conferir a duração editável.
  - Feito quando: suíte e typecheck verdes e os cenários conferidos

## Notas da aplicação

- 1.1: os hashes sha256 dos 8 arquivos novos vieram da API do Hugging Face; licenças conferidas (LTX-Video: licença própria da Lightricks; T5 e Wan: apache-2.0). A rota do catálogo passou a devolver `descricao`, `licenca` e `gatilho`.
- 2.1: sem o grupo "Vídeo"; os pesos de vídeo continuam na seção "Pesos de movimento" (spec, design e proposal ajustados).
- 2.2: a descrição foi para `selecao_imagem.vue`, para a aba ficar abaixo de 300 linhas.

### Verificação na tela (3.1)

- Sistema › Modelos agrupado, com descrição, licença e palavra-gatilho; a Configurações mostra a duração editável e a descrição abaixo do estilo e do checkpoint.
- Com a autorização do usuário, a Aquarela (11,3 MB) foi instalada pela tela e passou na conferência do hash.
- Defeito antigo achado: a lista de estilos consultava o nó `LoadLoRA`, que não existe no ComfyUI, e vinha sempre vazia (por isso só havia "Sem estilo"). Corrigido para `LoraLoader`, com o teste do fake ajustado ao nó real.
- A cena 2 do Gênesis foi gerada sem estilo e com a Aquarela: o prompt começou por "watercolor painting", a LoRA foi aplicada e a imagem saiu em aquarela.
- Corrigido: a lista de estilos mostrava o arquivo (`watercolor_v1_sdxl.safetensors`); agora mostra o nome do catálogo ("Aquarela").
- O projeto voltou para "Sem estilo" depois do teste.
- Não conferido: os checkpoints novos (cerca de 7 GB cada) e as outras LoRAs.

## Workflow follow-up

- Arquivar a change com `/opsx:archive` depois da confirmação do usuário.
