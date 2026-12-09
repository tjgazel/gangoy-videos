# Proposal

## Why

O app está sendo reformulado para produzir canais dark no YouTube, e os projetos atuais são só testes. Hoje tudo gira em torno de um "projeto" isolado, mas o usuário decidiu ter **um canal do YouTube por público** (por exemplo, Gangoy Bíblia, Gangoy Kids e Gangoy Mistérios), em que **cada série vira uma playlist** com os seus episódios. Falta a entidade Canal, que guarda a identidade e a marca, acima das séries. Além disso, a interface em Vuetify (Material) ficou com cara de painel administrativo, longe do padrão dos estúdios de vídeo. Esta change é a base da reformulação: o modelo de dados e a navegação nova, e as primeiras telas já no kit de interface novo.

## What Changes

- **Kit de interface novo:**
  - Tailwind CSS v4, componentes shadcn-vue (Reka UI) e ícones Lucide, com um tema de estúdio escuro (o claro continua disponível).
  - O Vuetify convive com o kit novo até as próximas changes migrarem as telas restantes. O reset de CSS do Tailwind não é aplicado ao app inteiro.
- **Navegação nova:** uma barra lateral com Início, Canais, Descobrir, Fila e GPU, Modelos e Sistema, e Configurações e o tema no rodapé. A rota raiz passa a abrir o Início.
- **Canal:**
  - campos: nome, público, se é feito para crianças, idioma (pt ou en) e marca (logo, cor principal, cor de destaque e fonte dos títulos);
  - API de criar, listar, ler, editar e excluir (a exclusão é recusada enquanto houver séries);
  - vínculo com as Referências estudadas.
- **Série:** é o projeto atual, apresentado como "Série" na interface. Ela passa a exigir um canal, e as séries são listadas por canal. Por dentro, o código continua chamando o projeto de `projeto`.
- **O banco recomeça do zero:** a migration apaga os projetos de teste e tudo o que depende deles. As Referências estudadas e as vozes ficam.
- **Telas novas no kit novo:**
  - **Início:** canais, séries recentes e o que está na fila;
  - **Canais:** grade e criação;
  - **Canal:** abas Visão geral, Séries, Identidade e Referências.
- **Descobrir** abre a biblioteca de Referências que já existe. A busca de canais entra depois.
- As telas internas da série (plano, episódios, vídeos, configurações) continuam as atuais, abertas a partir do canal, com o caminho "Canal › Série" no topo.

## Capabilities

### New Capabilities
- `canais`: o Canal, a API, a marca, as séries do canal, o vínculo com as Referências e o recomeço do banco.
- `ui-estudio`: o kit de interface, o tema e as telas Início, Canais e Canal.

### Modified Capabilities
- `projetos`: a série (projeto) passa a exigir um canal e é listada por canal.
- `telas-projeto`: a lista e a criação de projetos viram a aba Séries do canal.
- `shell-workspace`: o rail vira a barra lateral nova, e a rota raiz abre o Início.
- `estudo-referencias`: a tela Referências passa a ser aberta por "Descobrir" e ganha o vínculo com os canais.

## Impact

- **Dependências novas:** `tailwindcss`, `@tailwindcss/vite`, `reka-ui`, `class-variance-authority`, `clsx`, `tailwind-merge` e `@lucide/vue`. Os componentes do shadcn-vue são copiados para `frontend/src/components/ui/`.
- **Bibliotecas atualizadas:** Vite 8, unpdf 3, as versões menores mais novas (Electron 45.7, Vue 3.5.47, vue-router 5.6, Vitest 5.1) e o TypeScript 7, se o `vue-tsc` aceitar. O Vuetify 4 fica de fora, porque o Vuetify sai do app nas próximas changes.
- **Banco:** a migration 041 cria `canais` e `canal_referencias`, acrescenta `projetos.canal_id` e apaga os projetos de teste.
- **Backend:** módulo e rotas de canais; o contrato, o esquema e a listagem de projetos.
- **Frontend:** `App.vue`, o roteador, a barra lateral, as telas novas e o wizard de série com o canal já escolhido.

## Fora do escopo

- Narração primeiro, linha do tempo, tipos de cena, modelos novos, música e efeitos (changes seguintes).
- Pacote de publicação, conta do YouTube do canal, playlists e publicação.
- A busca e a descoberta de canais em Descobrir.
- Migrar para o kit novo as telas internas da série, Sistema, Fila e Configurações.
- Renomear `projeto` para `serie` no código e no banco.
