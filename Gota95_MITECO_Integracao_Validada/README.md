# Gota95 — versão corrigida para Netlify (23/12/2026)

Dashboard original, com as integrações oficiais de Portugal e Espanha corrigidas e testadas.
Não exige Google, chaves API, backend pago ou serviços de terceiros. O consumo de
créditos e os limites do plano Netlify continuam a aplicar-se.

## Publicar no mesmo projeto Netlify (recomendado)

**Importante:** não arrastar este ZIP para o Netlify Drop como se fosse um site estático.
O botão de atualização precisa de uma Netlify Function executável; é necessário que
o deploy inclua as Functions. A pasta publicada é `public`, e a função fica fora dela.

1. Descompactar o ZIP no Mac.
2. Abrir o Terminal na pasta que contém `netlify.toml`, `public` e `netlify`.
3. Com Node.js 22 ou superior instalado, executar:

   ```bash
   npx netlify-cli@latest login
   npx netlify-cli@latest link
   npx netlify-cli@latest deploy --dir=public --functions=netlify/functions
   ```

   No passo link, escolher o projeto Gota95 existente. O primeiro deploy é de teste.
   Não escolher outro site nem criar uma nova conta se já existe o projeto.
4. No URL de deploy de teste, abrir:
   - `/.netlify/functions/prices?country=es` — deve devolver JSON com `carbugal` e `cepsa`.
   - `/.netlify/functions/prices?country=pt` — deve devolver JSON com os quatro postos portugueses.
   - Página inicial → **Atualizar preços**. Confirmar ranking, descontos e data da fonte.
5. Se tudo estiver correto, publicar para o URL habitual:

   ```bash
   npx netlify-cli@latest deploy --prod --dir=public --functions=netlify/functions
   ```

Alternativa: colocar a pasta descompactada num repositório Git e ligá-lo ao projeto
Netlify. O ficheiro `netlify.toml` configura a pasta pública e a função. Não há
dependências de execução externas nem comando de compilação.

Manter o URL de produção original permite manter os dados e descontos guardados no
mesmo navegador. Um domínio/URL diferente tem outro localStorage. Não há sincronização.

## Fontes
- Espanha: Ministério espanhol, API oficial de preços — Gasolina 95 E5, município 5321, produto 1.
- Portugal: DGEG — gasolina simples 95, `idsTiposComb=3201`. Implementação de identificação preservada.
- Sem preços de demonstração adicionados. As referências portuguesas antigas e a
  edição manual existentes foram preservadas; os dados novos vêm da consulta real.

## Testes locais
```bash
npm test
```
Não é necessário instalar dependências para executar estes testes (Node 22+).
Os testes automatizados usam respostas simuladas, não são cotações reais.
Consultar **TESTES.md** para os resultados reais das APIs, IDs, diagnóstico e limitações.

Documentação Netlify:
- https://docs.netlify.com/api-and-cli-guides/cli-guides/get-started-with-cli/
- https://docs.netlify.com/build/functions/configuration/
##Atualização da configuração Netlify
