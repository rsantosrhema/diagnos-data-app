# Localização no formulário inicial — Validation Plan

**Verdict**: PENDING (plano; o Verifier substitui este arquivo pelo relatório PASS/FAIL depois da execução)

## 1. Testes automatizados

| Requirement | Teste |
| --- | --- |
| LOC-01 | `src/app/components/CountrySelect.test.tsx` |
| LOC-02 | `src/lib/geo/countries.test.ts` |
| LOC-03..10, 28 | `src/app/page.test.tsx` |
| LOC-07a | `src/app/page.test.tsx` (falha de subdivisões + submit com `estadoIndisponivel`) |
| LOC-04, 05, 11, 28 | `src/app/components/SearchableCombobox.test.tsx` |
| LOC-12 | `src/app/components/PageShell.test.tsx` |
| LOC-29 | `src/app/creditos/page.test.tsx` |
| LOC-13, 14, 17 | `src/lib/service/localidades-service.test.ts` |
| LOC-15, 16, 18 | `src/app/api/localidades/route.test.ts` |
| LOC-19 | `src/lib/schemas/lead.test.ts` |
| LOC-20..23 | `src/lib/service/lead-service.test.ts`, `src/app/api/leads/route.test.ts` |
| LOC-24 | `src/lib/screener/agent-payload.test.ts`, `src/lib/service/screen-service.test.ts`, `src/lib/repository/lead-repo.test.ts` |
| LOC-25 | `src/lib/agents/identity.test.ts` |
| LOC-26 | `src/lib/agents/researcher.test.ts` |
| LOC-27 | `src/lib/agents/analyst.test.ts` |

```bash
npx vitest run src/lib/geo src/lib/service/localidades-service.test.ts src/app/api/localidades src/app/api/leads \
  src/lib/schemas/lead.test.ts src/lib/service/lead-service.test.ts src/app/components src/app/page.test.tsx src/lib/api \
  src/lib/screener src/lib/agents/identity.test.ts src/lib/agents/researcher.test.ts src/lib/agents/analyst.test.ts
npm run typecheck && npm run lint && npm run test && npm run build
```

## 2. Sensor de discriminação (Verifier)

- `localidades-service.ts`: não deduplicar; TTL `>` → `>=`; limite 300 → 301; BR sem fallback para o pacote.
- `lead-service.ts`: usar `stateName` do cliente com a lista carregada; aceitar cidade fora da lista sem `cityManual`; aceitar `cityManual` no BR.
- `SearchableCombobox.tsx`: `maxVisible` ignorado; ranking por código removido.
- `identity.ts`: casar código sem exigir maiúsculas isoladas.

## 3. Smoke (local e build standalone)

1. `npm run dev`: landing em 1280 px — País e Estado na mesma linha; em 375 px, empilhados (screenshot no navegador do Orca).
2. Lead AR → Buenos Aires → La Plata; `select state, state_name, city from leads` → `B`, `Buenos Aires`, `La Plata`.
3. Lead US → "ca" → California → San Diego; idem.
4. Lead BR → SP → Votorantim (IBGE); derrubar o IBGE (bloquear host) → lista vem do pacote.
5. Lead JP (país novo) → idioma `ja` no `agent_payload.empresa.idioma`; queries em inglês.
6. `NEXT_OUTPUT=standalone npm run build` e `node .next/standalone/server.js`: `curl` na rota interna com `?pais=US` responde 60 subdivisões (o tracing incluiu os dados).
7. Bundle do cliente: `grep -r "countrystatecity" .next/static` vazio.
8. Rodapé com a atribuição ODbL e link para `/creditos`; a página lista IBGE, dr5hn (ODbL) e flag-icons (MIT).
9. Simular falha de `GET /localidades?pais=AR` (DevTools/offline) na landing: o campo Estado continua visível, o aviso aparece e o cadastro de um lead argentino conclui com `estadoIndisponivel: true`.
