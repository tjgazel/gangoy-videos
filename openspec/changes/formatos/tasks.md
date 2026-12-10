# Tasks: formatos

Cada tarefa: teste primeiro, implementação mínima, no máximo 5 arquivos de produção. Sem compatibilidade com o antigo.

## 1. Dados e contratos

- [ ] 1.1 Contrato do formato: testes do zod de `dados` (limites de D2, `.strict()`, estilo de cena) e de `origem_campos`; depois `compartilhado/contratos/formato.ts` (novo) e `index.ts`. Cobre formatos-serie "Conteúdo do formato validado", "Estilo de cena guardado" e "Origem por campo".
- [ ] 1.2 Esquema: testes da tabela `formatos`, de `projetos.formato` (NOT NULL) e `formato_origem_id`, e da ausência de `max_min_episodio`; depois `banco/migrations/001_esquema.sql`. Cobre esquema-banco ("Esquema inicial único", "Restrições de valor", "Colunas e índices removidos", "Tabela de formatos", "Formato da série no banco").
- [ ] 1.3 Prontos e repositório: testes (3 prontos com ids fixos e valores de D3 válidos no zod; criar, listar com prontos, obter, atualizar grava `voce` nos campos mudados, duplicar, apagar zera `formato_origem_id` das séries; 409 em pronto); depois `backend/formatos/prontos.ts` e `backend/formatos/formatos.ts` (novos). Cobre formatos-serie ("Biblioteca global de formatos", "Modelos prontos só leitura", "Apagar formato sem afetar séries").
- [ ] 1.4 Rotas de formato: testes HTTP (`GET/POST/PUT/DELETE /api/formatos`, `POST /api/formatos/:id/duplicar`, 400 no corpo inválido); depois `backend/formatos/rotas_formatos.ts` (novo) e o registro em `backend/nucleo/servidor.ts`. Cobre formatos-serie "Biblioteca global de formatos".

## 2. Série com formato

- [ ] 2.1 Criação e edição da série: testes (criação exige `formato_id` e copia dados e origem; `PUT` com `formato` ou `recarregar_formato_id`, os dois juntos 400; sem `max_min_episodio`); depois `compartilhado/contratos/projeto.ts`, `backend/projetos/esquema_projeto.ts`, `projetos.ts` e `backend/formatos/ler_formato.ts` (novo, helper `ler_formato`). Cobre projetos ("Série criada com cópia do formato", "Formato da série editado ou recarregado", "Total de cenas sem teto", REMOVED).
- [ ] 2.2 Duração pelo formato: testes de que plano, replanejamento, divisão do documento e estimativa do resumo usam `formato.dados.forma.duracao_min`; depois `backend/roteiro/enredo.ts` (só `ler_max_min_episodio`), `replanejar_plano.ts` e `backend/documento/fatos_documento.ts`. Cobre documento-historia "Divisão do documento em episódios", resumo-fiel-documento "Estimativa de episódios" e episodios "Duração do episódio com tolerância", "Episódio curto alongado".

## 3. Roteiro

- [ ] 3.1 Bloco de formato: testes da função pura `bloco_formato` (gancho e promessa só no 1º bloco, fechamento no último, plano com a forma inteira; corpo só sem documento ou em inspiração; teto de 800 caracteres; idioma, público e regras de "feito para crianças"); depois `backend/roteiro/bloco_formato.ts` (novo). Cobre enredo-cenas ("Formato da série nos prompts", "Corpo do formato só sem documento ou em inspiração", "Idioma do canal no roteiro", "Público do canal no roteiro").
- [ ] 3.2 Prompts com formato e canal: testes com chat fake (prompt do plano e do bloco contêm o bloco de formato e o papel "roteirista de vídeos"; sem "animados"); depois `backend/roteiro/enredo.ts` (`montar_prompt_plano`, `montar_prompt_lote_documento`, `montar_prompt_bloco`) e a leitura do canal no job. Cobre enredo-cenas "Papel de roteirista de vídeos" e episodios "Prompt do plano".
- [ ] 3.3 Ritmo e só narrador: testes (máximo de palavras por fala pelo ppm; divisão de fala longa e piso de duração de D-specs; `so_narrador` troca falante para narrador antes de gravar); depois `enredo.ts` (normalização da fase 2) e o arquivo de normalização das cenas. Cobre enredo-cenas ("Ritmo de fala pelo formato", "Só narrador corrigido no servidor") e episodios ("Normalização e nova tentativa na fase 2", "Fala longa dividida e nova tentativa").

## 4. Formato a partir de referências

- [ ] 4.1 Medidas: testes da função pura que calcula `ppm`, `duracao_min` e `promessa_s` das fichas (médias, limites, origem `medido`); depois `backend/formatos/medidas_referencias.ts` (novo). Cobre formatos-serie "Medidas das referências sem IA".
- [ ] 4.2 Job `gerar_formato`: testes com chat fake (prompt com as fichas; JSON inválido gera uma nova tentativa com o erro; segunda falha termina em erro; grava origem `referencias` com `medido`/`ia`; `POST /api/formatos/gerar` 400 sem ficha ou com mais de 3); depois `backend/formatos/job_gerar_formato.ts` (novo), `rotas_formatos.ts` e `backend/fila/manipuladores_jobs.ts`. Cobre formatos-serie ("Formato a partir de referências", "Nova tentativa na geração do formato").

## 5. Telas

- [ ] 5.1 Cliente e rail: testes (funções de formato no cliente; item Formatos no rail depois de Descobrir); depois `frontend/src/api.ts`, o rail e a rota da tela. Cobre shell-workspace "Rail de navegação".
- [ ] 5.2 Editor de formato: testes de componente (seções Forma, Corpo, Falas, Tom e lições, Estilo de cena com o selo "usado a partir da tipos-de-cena"; selo de origem por campo; edição marca `voce`); depois `frontend/src/componentes/formatos/editor_formato.tsx` (novo, até 300 linhas por arquivo; dividir por seção se passar). Cobre formatos-serie "Tela Formatos" (editor) e "Origem por campo".
- [ ] 5.3 Tela Formatos: testes (lista com prontos e da biblioteca; Novo por duplicar, de referências com seletor de 1-3 com ficha, do zero; acompanhamento do job; apagar com confirmação); depois `frontend/src/telas/formatos.tsx` (novo) e componentes da lista e do diálogo Novo. Cobre formatos-serie "Tela Formatos".
- [ ] 5.4 Assistente de nova série: testes (passo 1 Formato com cards e link "Gerenciar formatos"; minutos saem do passo Técnica; criação envia `formato_id` e `modo_documento`); depois `frontend/src/telas/novo_projeto.tsx`, `componentes/serie/nova/passo_formato.tsx` (novo), `passo_tecnica.tsx`, `tipos.ts` e `frontend/src/corpo_projeto.ts`. Cobre telas-projeto (todos os requisitos do delta).
- [ ] 5.5 Aba Configurações: testes (seção Formato com o editor sobre a cópia; "Recarregar de um formato" com confirmação; mudar a duração com documento abre o diálogo de regerar); depois `use_form_configuracoes.ts`, `aba_configuracoes.tsx`, `campos_principais.tsx` e `layout_projeto.tsx`. Cobre painel-projeto ("Aba Configurações", "Duração do episódio editável", "Seção Formato na aba Configurações").

## 6. Verificação

- [ ] 6.1 Suíte completa e typecheck verdes; `openspec validate formatos --strict`; `graphify update .`. Verificação real no Chrome (obrigatória): gerar um formato a partir de uma referência estudada (estudar uma, se não houver) e conferir as medidas e a origem por campo; criar uma série num canal `en` com esse formato e outra num canal "feito para crianças" com o pronto Lista/Top N; conferir que o roteiro sai no idioma, com o gancho e o corpo do formato e falas só do narrador. Apagar canais, séries e referências de teste. Atualizar `openspec/roteiro.md`.
