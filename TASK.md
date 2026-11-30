# Task: publicar o agente DXGen para Pull Requests

## Objetivo

Publicar uma primeira versão segura do GitHub App do DXGen no Render. Uma única
instância deve atender todos os repositórios em que o App estiver instalado,
receber eventos de Pull Request e publicar a documentação gerada no próprio PR.

O primeiro deploy será um **piloto em um repositório**. O agente só deve ser
considerado pronto para uso amplo depois da etapa de processamento assíncrono e
idempotência.

## Estado atual

- [x] O GitHub App já processa `pull_request.opened`.
- [x] Os pacotes `@repo/rag`, `@repo/ai` e `@repo/github-app` compilam.
- [x] O Probot oferece o endpoint de saúde `GET /ping`.
- [ ] O comando de produção mantém o servidor HTTP ativo.
- [ ] O clone do repositório não usa interpolação em shell.
- [ ] Configuração do Render está versionada.
- [ ] Fluxo real GitHub → Render → comentário/check foi validado.

## Decisões do piloto

- Hospedagem: Render Web Service.
- Execução: modo direto, com OpenAI e Pinecone configurados no Render.
- Banco/Auth do Supabase: fora do caminho crítico do piloto.
- `GITHUB_APP_SERVICE_TOKEN`: não configurar no piloto, pois as Edge Functions
  referenciadas pelo código ainda não estão presentes no repositório.
- Escopo inicial: apenas `pull_request.opened` e um repositório de teste.
- Nenhum segredo deve ser salvo no Git, em comentários de PR ou em logs.

## Fase 1 — corrigir os bloqueadores P0

### 1.1 Inicialização em produção

- [ ] Alterar o `start` de [`apps/github-app/package.json`](apps/github-app/package.json)
  para iniciar o Probot com `dist/index.js`, escutando em `0.0.0.0` e em
  `PORT` fornecida pelo Render.
- [ ] Manter [`apps/github-app/src/index.ts`](apps/github-app/src/index.ts) como o
  módulo do App, sem duplicar a criação do servidor.
- [ ] Fazer a inicialização falhar imediatamente quando
  `requireValidEnvironment()` encontrar configuração inválida.
- [ ] Corrigir a mensagem de validação que ainda cita Railway.
- [ ] Confirmar que `GET /ping` responde com sucesso depois do build.

### 1.2 Clone seguro

- [ ] Substituir `execSync()` por `execFileSync()` ou `spawn()` com argumentos em
  array em
  [`apps/github-app/src/utils/repo-clone.ts`](apps/github-app/src/utils/repo-clone.ts).
- [ ] Não interpolar nome de branch, URL, token ou diretório em um comando de shell.
- [ ] Impedir que o token de instalação apareça em erros, logs ou comentários.
- [ ] Preservar timeout e limpeza do diretório temporário em sucesso e falha.
- [ ] Definir o comportamento para PRs vindos de forks. No piloto, uma falha deve
  ser segura e compreensível; suporte completo pode ficar para uma fase posterior.

### 1.3 Testes P0

- [ ] Testar validação de ambiente válido e inválido.
- [ ] Testar a construção dos argumentos do clone sem executar acesso à rede.
- [ ] Testar que mensagens de erro não contêm o token.
- [ ] Testar limpeza do diretório temporário quando o clone falha.
- [ ] Rodar lint, testes e compilação do workspace do GitHub App.

## Fase 2 — infraestrutura do Render

- [ ] Criar `render.yaml` na raiz com um Web Service `dxgen-github-app`.
- [ ] Usar Node.js e instalar dependências com `npm ci`.
- [ ] Compilar, nesta ordem, `@repo/rag`, `@repo/ai` e `@repo/github-app`.
- [ ] Usar `npm start --workspace @repo/github-app` como comando de inicialização.
- [ ] Configurar `/ping` como health check.
- [ ] Configurar `NODE_ENV=production`.
- [ ] Declarar os segredos abaixo com `sync: false`:
  - [ ] `APP_ID`
  - [ ] `PRIVATE_KEY`
  - [ ] `WEBHOOK_SECRET`
  - [ ] `OPENAI_API_KEY`
  - [ ] `PINECONE_API_KEY`
- [ ] Validar o Blueprint antes de criar recursos.
- [ ] Revisar plano e custo do serviço antes de aprovar o deploy.

O `render.yaml` deve conter apenas nomes de variáveis. Os valores serão inseridos
manualmente no Dashboard do Render.

## Fase 3 — configurar o GitHub App

- [ ] Configurar permissões mínimas:
  - [ ] Contents: Read
  - [ ] Pull requests: Read
  - [ ] Issues: Write
  - [ ] Checks: Write
  - [ ] Metadata: Read
- [ ] Assinar o evento Pull request.
- [ ] Atualizar a Webhook URL para `https://<servico>.onrender.com/`.
- [ ] Usar exatamente o mesmo `WEBHOOK_SECRET` no GitHub e no Render.
- [ ] Instalar o App somente no repositório escolhido para o piloto.

## Fase 4 — validação ponta a ponta

- [ ] Confirmar deploy saudável e `GET /ping` respondendo.
- [ ] Abrir um PR pequeno no repositório piloto.
- [ ] Confirmar a entrega do webhook no painel do GitHub.
- [ ] Confirmar o clone e a remoção do diretório temporário.
- [ ] Confirmar indexação no Pinecone e geração pela OpenAI.
- [ ] Confirmar comentário e check no PR.
- [ ] Inspecionar logs e garantir que nenhum segredo foi exposto.
- [ ] Reenviar a mesma entrega e observar duplicações antes de ampliar o piloto.
- [ ] Registrar duração, quantidade de arquivos, tokens e custo estimado da execução.

### Comandos de verificação

```bash
npm ci
npm run lint --workspace @repo/github-app
npm run test --workspace @repo/github-app
npm run test:compile --workspace @repo/github-app
npm run build --workspace @repo/rag
npm run build --workspace @repo/ai
npm run build --workspace @repo/github-app
npm start --workspace @repo/github-app
```

Em outro terminal:

```bash
curl --fail http://127.0.0.1:3001/ping
```

## Fase 5 — requisitos antes de produção ampla

- [ ] Responder rapidamente ao webhook e mover geração para uma fila ou workflow
  durável.
- [ ] Tornar o processamento idempotente usando o ID da entrega do GitHub e a
  identidade do PR/commit.
- [ ] Implementar retry com limite e dead-letter/falha observável.
- [ ] Evitar reindexação completa em todo PR usando os hashes já produzidos pelo
  RAG.
- [ ] Processar também `pull_request.synchronize` e `pull_request.reopened`.
- [ ] Atualizar o mesmo comentário/check em vez de criar duplicatas.
- [ ] Adicionar limites de tamanho, arquivos, tempo, tokens e custo por execução.
- [ ] Adicionar métricas para sucesso, erro, duração e consumo por repositório.
- [ ] Definir retenção e exclusão dos vetores de repositórios desinstalados.

## Critérios de aceite do piloto

- [ ] O serviço sobe a partir de um clone limpo usando somente os comandos
  documentados.
- [ ] O Render mantém o serviço saudável por `/ping`.
- [ ] Variáveis obrigatórias ausentes impedem a inicialização.
- [ ] Branches maliciosas não são interpretadas por um shell.
- [ ] Tokens, chaves e segredos não aparecem em logs ou respostas.
- [ ] Um PR real recebe exatamente um resultado útil do DXGen.
- [ ] Falhas geram diagnóstico seguro e permitem a limpeza dos arquivos temporários.
- [ ] O deploy pode ser revertido para a versão anterior sem perder dados do
  repositório analisado.

## Fora do escopo desta task

- Deploy da CLI local.
- Deploy do frontend Next.js.
- Implementação das Supabase Edge Functions ausentes.
- Migração completa do processamento para Rust.
- Suporte amplo a forks antes de a estratégia de checkout ser definida.

## Rollback

1. Desativar temporariamente as entregas do GitHub App ou removê-lo do repositório
   piloto.
2. Reimplantar o último commit saudável no Render.
3. Revogar e substituir qualquer segredo caso haja suspeita de exposição.
4. Remover vetores gerados pelo teste apenas depois de identificar o namespace
   exato do projeto.

## Definition of Done

A task termina quando as fases 1 a 4 e todos os critérios do piloto estiverem
marcados, as evidências do teste real estiverem registradas e o agente continuar
restrito ao repositório piloto. A fase 5 é obrigatória antes de liberar o App para
vários repositórios.
