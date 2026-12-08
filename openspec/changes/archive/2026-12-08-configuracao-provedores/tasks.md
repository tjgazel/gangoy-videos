# Tasks

> **Regras gerais:**
> - Uma tarefa por vez, com o teste escrito primeiro.
> - Nos testes não entram PowerShell, DPAPI real, ElevenLabs, rede nem banco real. A única exceção é o teste da 1.1, que só roda no Windows.
> - Antes de editar, confira o final de linha e mantenha o que o arquivo usa:
>   `python -c "d=open(f,'rb').read();print(d.count(b'\r\n'),d.count(b'\n'))"`.
>   Nunca use `sed -i`.
> - Arquivos em CRLF: `frontend/src/api.ts`, `frontend/src/componentes/voz/voz_config.vue`.
> - Nenhum valor de chave real em teste, log ou fixture.

## 1. Backend

- [x] 1.1 Cifra de segredos
  - Cobre: configuracao-provedores, Credenciais cifradas ("Banco sem texto puro", "Falha de cifra"); design D1
  - Arquivos: `backend/modulos/segredos.ts` (novo) e `testes/segredos.test.ts` (novo)
  - Teste primeiro:
    - a cifra injetável faz a volta completa;
    - um erro do processo vira um erro em pt-BR sem o texto original;
    - o texto vai pela entrada padrão, não por argumento (verificado com `execFile` falso);
    - um teste `skipIf(process.platform !== 'win32')` faz a volta com a DPAPI real.
  - Feito quando: o teste fica verde.

- [x] 1.2 Tabela, registro e resolução
  - Depende de: 1.1
  - Cobre: configuracao-provedores, Origem única (os três cenários), "Campo secreto em branco não apaga", "Remover credencial"; design D2, D3 e D4
  - Arquivos:
    - `banco/migrations/033_provedores.sql` (novo);
    - `backend/modulos/provedores.ts` (novo);
    - `testes/provedores.test.ts` (novo).
  - Teste primeiro:
    - o banco tem precedência sobre o ambiente, e o ambiente sobre o padrão;
    - `origem` correta em cada caso;
    - segredo vazio mantém o valor;
    - remover volta para o ambiente;
    - o cache de decifra é invalidado ao gravar;
    - `config_eleven` devolve o formato atual.
  - Feito quando: o teste fica verde e as migrations sobem num banco em memória.

- [x] 1.3 Rotas de provedores
  - Depende de: 1.2
  - Cobre: configuracao-provedores, "Resposta mascarada", "Resultados do teste", "Sem chave", "Salvar credenciais do YouTube"; design D5
  - Arquivos:
    - `backend/rotas/provedores.ts` (novo);
    - `backend/servidor.ts` (registrar a rota e injetar cifra e cliente);
    - `compartilhado/contratos/provedores.ts` (novo);
    - `testes/rotas_provedores.test.ts` (novo).
  - Teste primeiro:
    - GET nunca contém o segredo inteiro, apenas os 4 caracteres finais;
    - PUT valida números;
    - DELETE remove o campo;
    - o teste de conexão cobre ok com contagem, 401 ("Chave inválida"), erro de rede e falta de chave (sem chamar o cliente);
    - o YouTube devolve o Client ID inteiro e o estado "Conta não conectada".
  - Feito quando: o teste fica verde.

- [x] 1.4 Voz e custo leem a origem única
  - Depende de: 1.2
  - Cobre: configuracao-provedores, "Banco antes do ambiente", "Cota vale sem reiniciar"; design D4
  - Arquivos:
    - `backend/rotas/voz.ts`;
    - `backend/rotas/cenas.ts`;
    - `backend/modulos/servico_tts.ts`;
    - `testes/rotas_voz_catalogo.test.ts`;
    - `testes/rotas_episodio_midia_custo.test.ts`.
  - Teste primeiro:
    - com uma chave no banco e outra no ambiente, o catálogo usa a do banco;
    - alterar a cota no banco muda `/custo` na chamada seguinte;
    - a síntese ElevenLabs recebe a chave do banco (cliente falso).
  - Feito quando: os testes de voz e de custo ficam verdes.

## 2. Frontend

- [x] 2.1 API e cartão de provedor
  - Depende de: 1.3
  - Cobre: configuracao-provedores, "Seções e cartões" (parte do cartão), Testar conexão; design D6
  - Arquivos:
    - `frontend/src/api.ts`;
    - `frontend/src/componentes/configuracoes/cartao_provedor.vue` (novo);
    - `testes/ui/cartao_provedor.test.ts` (novo).
  - Teste primeiro:
    - o segredo aparece como `••••abcd` e nunca no DOM em texto;
    - salvar envia só os campos alterados;
    - "Remover chave" chama o DELETE;
    - o estado "Usando variável de ambiente" aparece;
    - "Testar conexão" mostra as três mensagens.
  - Feito quando: o teste fica verde.

- [x] 2.2 Página Configurações, rota e rail
  - Depende de: 2.1
  - Cobre: configuracao-provedores, "Seções e cartões"; shell-workspace, Rail de navegação (os três cenários); design D6
  - Arquivos:
    - `frontend/src/telas/configuracoes.vue` (novo);
    - `frontend/src/router.ts`;
    - `frontend/src/componentes/rail_app.vue`;
    - `frontend/src/telas/sistema.vue` (tira `SecaoWorkspace`);
    - `testes/ui/configuracoes.test.ts` (novo).
  - Ajustar também `testes/ui/shell.test.ts` e `testes/ui/sistema.test.ts`, se as expectativas mudarem. Se passar de 5 arquivos, separe o ajuste dos testes antigos numa 2.3.
  - Teste primeiro:
    - a página mostra as três seções e os cartões ElevenLabs e YouTube;
    - o rail tem Projetos, Sistema, Jobs e Configurações;
    - o workspace aparece em Configurações e não em Sistema.
  - Feito quando: os testes de UI ficam verdes.
  - Nota (08/12): os ajustes em `shell.test.ts` e `sistema.test.ts` entraram na própria 2.2 (7 arquivos no total), sem abrir uma 2.3.

## 3. Verificação

- [x] 3.1 Verificação final
  - Depende de: todas as anteriores
  - Cobre: os cenários "(verificação na tela)": "Navegação real" e "Chave real"
  - Passos:
    - rodar a suíte completa, `typecheck` e `graphify update .`;
    - no app rodando, o usuário abre Configurações, cola **ele mesmo** a chave do ElevenLabs, salva e testa a conexão;
    - conferir a máscara, o catálogo com vozes do ElevenLabs e que o banco não tem a chave em texto puro.
  - Esta verificação substitui a configuração por ambiente na 3.1 da `voz-provedores`.
  - Feito quando: a suíte fica verde e o usuário confirma na tela.
