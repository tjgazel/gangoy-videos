# Spec Delta

## ADDED Requirements

### Requirement: Funções de documento e episódio no cliente
O `frontend/src/api.ts` SHALL ter:
- `enviar_documento(id, arquivo: File)`: POST cru, com o nome do arquivo na query;
- `remover_documento(id)`;
- `regerar_a_partir_do_episodio(id, n)`;
- `listar_episodios(id)`.

A função `exportar_mp4(id, episodio?)` SHALL aceitar o episódio. Todas SHALL passar pela base única e pelo token de sessão, e SHALL lançar `ErroApi` com `erro` e `sugestao` em falha.

#### Scenario: Upload pelo cliente (teste automatizado)
- **WHEN** `enviar_documento` é chamado com um `File` `historia.pdf` e a API responde 422
- **THEN** a requisição vai para `/api/projetos/<id>/documento?nome=historia.pdf` com o corpo cru e o token, e a função lança `ErroApi` com a `sugestao`
