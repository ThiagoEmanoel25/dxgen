# Impact Log — DXGen

Registro de trabalho técnico com impacto real, para uso em portfólio, currículo e conversas de carreira. Cada entrada documenta o que foi feito, o efeito técnico e o efeito de negócio (quando aplicável), com evidência rastreável (commit/PR).

---

## [2026-11-19] Bypass de auth local destrava geração de docs sem schema Supabase

**Tags:** feature, segurança, developer-experience

**O que foi feito:**
O comando `dxgen generate` exigia login via Supabase, que depende de três rotinas SQL (`check_allowlist`, `check_and_reset_monthly_usage`, `increment_doc_usage`) e da tabela `profiles` — nenhuma delas versionada no repositório. Sem acesso ao projeto Supabase hospedado, era impossível gerar documentação localmente. Foi adicionado um bypass explícito, ativado só por `DXGEN_DEV_NO_AUTH=1`, que injeta um usuário local e libera os gates de uso.

**Impacto técnico:**
- Destrava `dxgen generate` em ambiente local sem nenhum banco de dados, container ou credencial de auth.
- Guards colocados nas funções compartilhadas (`requireAuth`, `checkUsageLimits`, `incrementUsage`) em vez dos handlers, então os três pontos de chamada e o comando `status` herdam o comportamento sem duplicação.
- Recusa explícita com erro quando combinado com `NODE_ENV=production` — a flag não pode vazar para produção e liberar auth silenciosamente.
- Ativação apenas com o valor exato `"1"`; `DXGEN_DEV_NO_AUTH=true` não ativa, com teste cobrindo o caso.
- Aviso em `stderr` a cada execução, para o bypass nunca passar despercebido.
- User ID fixo e estável, porque ele deriva o namespace do Pinecone via `buildNamespace` — um ID variável descartaria o índice a cada execução.
- 4 testes novos, incluindo o guard de produção e a verificação de que os gates de uso não tocam o Supabase.

**Impacto de negócio:**
- Desbloqueou o time inteiro, que estava impedido de testar geração de documentação localmente pelo mesmo gate de login. Horas/semana economizadas não quantificadas.
- Projeto em pré-lançamento, sem usuários externos afetados.

**Evidência:**
- Commit: não commitado no momento do registro (working tree da branch `new-update`)
- Arquivos: `apps/cli/src/lib/dev-auth.ts` (novo, 55 linhas), `apps/cli/src/lib/dev-auth.test.ts` (novo, 62 linhas), `apps/cli/src/lib/auth/index.ts`, `apps/cli/src/lib/usage.ts`, `.env.example`
- Testes: `npm test` — 33 testes passando (7 no `@dxgen/cli`)
- Repositório: ThiagoEmanoel25/dxgen, branch `new-update`

---

## [2026-11-18] Três módulos Rust que nunca compilavam ligados ao build, mais correções de release e dependência

**Tags:** bugfix, refactor, ci, rust

**O que foi feito:**
Revisão do diff da migração incremental para Rust encontrou que `chunker.rs`, `scanner.rs` e `types.rs` existiam no crate `dxgen-rag` mas não eram declarados com `mod` no `main.rs` — ou seja, nunca eram compilados, e duplicavam lógica que continuava ativa no `main.rs`. A separação em módulos foi concluída: o `main.rs` passou a declarar os três, ficou só com parsing de argumentos e `--tokenize`, e as cópias duplicadas foram removidas. Junto, duas correções de distribuição.

**Impacto técnico:**
- Elimina ~380 linhas de código duplicado que `cargo test` e o CI nunca validavam: erros de compilação e correções divergentes nesses arquivos ficariam invisíveis indefinidamente.
- Refactor verificado como comportamento-preservante por comparação de saída byte-a-byte em 4 corpora (51, 123, 89 e 557 chunks) e no caminho `--tokenize` — todas idênticas. O hash do fixture (`3a2ab738674af228`) bateu exatamente com o registrado no benchmark anterior ao refactor.
- Custo de performance medido e nulo: mediana 5.52 ms antes e depois no fixture, 16.76 → 16.41 ms em `packages/` (3 warmups, 20 execuções alternadas), com RSS inalterado.
- Corrigido nome de tarball fixo (`dxgen-cli-0.0.1.tgz`) no workflow de release, que quebraria todos os jobs da matriz no primeiro bump de versão; passou a derivar o nome da saída do `npm pack`.
- Declarado `js-tiktoken` fixado em 1.0.21 como devDependency: a referência de paridade do tokenizer resolvia apenas por hoisting transitivo do LangChain, e podia quebrar ou trocar de versão silenciosamente.
- Paridade TypeScript/Rust revalidada após as mudanças: Rust 95.1% mais rápido e com 95.9% menos memória de pico em `packages/` (15.17 ms vs 306.92 ms; 5.3 MiB vs 130.3 MiB).

**Impacto de negócio:**
- Não quantificado. Projeto em pré-lançamento, sem usuários externos no momento.

**Evidência:**
- Commits: `da46194` — "feat: implement chunking functionality with SHA-256 metadata and incremental Pinecone sync"; `5aec266` — "feat: add GitHub Actions workflow for native CLI artifacts"
- Arquivos: `crates/dxgen-rag/src/main.rs` (446 linhas alteradas), `crates/dxgen-rag/src/chunker.rs`, `crates/dxgen-rag/src/scanner.rs`, `.github/workflows/native-cli.yml`, `package.json`
- Testes: `cargo test --workspace` (8 passando), `npm run test:rag-parity`, `npm run test:tokenizer-parity`, `npm run test:analyzer-parity`
- Repositório: ThiagoEmanoel25/dxgen, branch `new-update`

---

## [2026-11-17] Migração de três limites quentes para Rust: 28× no analisador, 21.8× no pipeline de RAG

**Tags:** performance, rust, refactor, benchmarking

**O que foi feito:**
Os três trechos de CPU local do DXGen — varredura/análise de projeto, varredura+chunking do RAG e tokenização — eram TypeScript rodando sobre o runtime do Node. Foram reescritos em Rust (1.011 linhas em dois crates, `dxgen-analyze` e `dxgen-rag`) atrás de uma fronteira de processo, com a implementação TypeScript mantida como fallback. A troca é ativada por caminho de binário (`DXGEN_ANALYZER_PATH` / `DXGEN_RAG_PATH`), preenchido automaticamente na distribuição nativa empacotada.

**Impacto técnico:**
- Analisador no next.js (29.892 arquivos elegíveis, 90.2 MB): mediana de 34.44 s para 1.23 s — **96.4% de redução, 28× mais rápido**. Pico de memória de 613.1 MiB para 124.5 MiB (−79.7%).
- Analisador no vite (2.172 arquivos): 0.74 s para 0.06 s (−91.9%). Pico de memória −94.0%.
- Custo de inicialização isolado, em fixture vazio: 456.72 ms para 5.15 ms (−98.9%). Esse valor é pago em toda execução, inclusive nas pequenas.
- Varredura + chunking do RAG em `packages/` (177 chunks): 288.14 ms para 13.24 ms — **95.4% de redução, 21.8× mais rápido**. Pico de memória de 128.5 MiB para 4.9 MiB (−96.2%).
- Tokenizador: 301.86 ms para 61.08 ms (−79.8%). Permanece como fronteira experimental, fora do caminho de produção, porque trocar o chunking de caractere para token invalidaria os vetores já indexados no Pinecone.
- Binário de release de 2.1 MB contra 247 MB do executável do Node — e o binário roda sem Node instalado.
- Paridade exigida e verificada antes de aceitar qualquer ganho: manifestos de arquivos descobertos idênticos e saída normalizada com SHA-256 idêntico nos três repositórios do corpus, mais `test:analyzer-parity`, `test:rag-parity` e `test:tokenizer-parity` no CI.
- Protocolo de medição: build release, 3 warmups e 20 execuções medidas por implementação e repositório, ordem TypeScript/Rust alternada a cada execução, mediana e p95 reportadas, corpus registrado por revisão de commit antes da medição.
- Otimização própria medida e **rejeitada**: um walker paralelo regrediu `packages/` de 9.93 ms para 12.26 ms, então a varredura permaneceu sequencial.

**Impacto de negócio:**
- Não quantificado. Projeto em pré-lançamento, sem usuários externos no momento da medição.

**Evidência:**
- Commits: `c2290e0` — "implement Rust analyzer and CLI parity with TypeScript"; `fdfd1b4` — "add dxgen-rag crate with chunking functionality"; `b845d3f` — "add native chunking functionality with Rust integration"; `01a8446` — "implement tokenizer parity check and benchmark results"
- Relatórios: `docs/benchmarks/2026-11-16-analyzer.md`, `docs/benchmarks/2026-11-16-rag.md`, `docs/benchmarks/2026-11-16-tokenizers.md`, `docs/benchmarks/2026-11-17-rag-hashes.md` (JSON bruto versionado junto)
- Arquivos: `crates/dxgen-analyze/src/lib.rs` (381 linhas), `crates/dxgen-rag/src/chunker.rs` (269), `crates/dxgen-rag/src/main.rs` (136), `crates/dxgen-rag/src/scanner.rs` (95), `scripts/benchmark-*.mjs`
- Benchmark de RAG re-executado de forma independente em 2026-12-01 (mesmo protocolo 3/20): 288.14 ms vs 13.24 ms, confirmando o resultado registrado em novembro. O número do analisador no next.js não foi re-executado por exigir o clone externo do corpus.
- Repositório: ThiagoEmanoel25/dxgen, branch `new-update`

---
