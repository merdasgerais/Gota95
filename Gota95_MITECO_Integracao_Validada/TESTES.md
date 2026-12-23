# Gota95 — relatório de investigação e testes
**23 de dezembro de 2026 — hora de Portugal continental**

## 1. Versão recuperada
Ficheiro Gota95_Minetur_Nova_API.zip, versão original de 15/10/2026.
SHA-256: 1ccbe5aeafc009ed3b0692a8947531af89d0c97e28bf245c17b1200bccc48606.
Continha index.html, README.md, netlify.toml e netlify/functions/prices.js.

## 2. Identificadores oficiais confirmados em resposta real
Endpoint de produtos:
https://energia.serviciosmin.gob.es/ServiciosRestCarburantes/PreciosCarburantes/Listados/ProductosPetroliferos/
→ ID 1 = Gasolina 95 E5; 23 = Gasolina 95 E10; 20 = Gasolina 95 E5 Premium.
Municípios:
https://energia.serviciosmin.gob.es/ServiciosRestCarburantes/PreciosCarburantes/Listados/MunicipiosPorProvincia/36
→ Tomiño = IDMunicipio 5321, IDProvincia 36.
Consulta oficial funcional:
https://energia.serviciosmin.gob.es/ServiciosRestCarburantes/PreciosCarburantes/EstacionesTerrestres/FiltroMunicipioProducto/5321/1

| Marca no dashboard | Rótulo oficial (23/12/2026) | IDEESS | Direção | Preço E5 observado |
| --- | --- | --- | --- | ---: |
| Carbugal | CARBUGAL TOMIÑO | 8496 | CTRA.C-550 km 4, margem direita | 1,309 €/L |
| Carbugal | CARBUGAL TOMIÑO | 8497 | CTRA.C-550 km 4, margem esquerda | 1,309 €/L |
| Moeve | CEPSA | 786 | PO-550 km 184 | 1,499 €/L |
| Moeve | CEPSA | 787 | PO-550 km 186 | 1,499 €/L |

A marca comercial apresentada mantém o nome Moeve que o utilizador escolheu.
O identificador interno `cepsa` foi mantido para conservar descontos locais.
São quatro registos oficiais, agrupados nos dois cartões originais.
Só se publica um valor agregado quando os dois IDEESS esperados existem uma
única vez, têm identidade, município e venda pública validados, e preços E5 iguais.
Se divergirem, o último preço conhecido fica inalterado; é necessário escolher a
morada exata. Não se escolhe arbitrariamente o menor preço.

## 3. Testes reais

| Método | Teste | Resultado |
| --- | --- | --- |
| Browser | Minetur antigo, FiltroProvinciaProducto/36/1 | HTTP 503 Service Unavailable |
| Node.js | Endpoint original FiltroProvincia/36 no domínio energia | HTTP 200; 229 registos, 242.927 bytes, 3,385 s |
| Node.js | Endpoint original FiltroProvincia/36 no Minetur | HTTP 503; 3,483 s |
| Browser | Domínio energia, FiltroProvinciaProducto/36/1 | Resposta com lista vazia e ResultadoConsulta OK |
| Browser | Listados/ProductosPetroliferos/ | Código 1 confirmado |
| Browser | Listados/MunicipiosPorProvincia/36 | ID municipal 5321 confirmado |
| Browser | FiltroMunicipioProducto/5321/1 | XML com 4 registos, preço e IDs confirmados, 11:30:25 hora espanhola |
| curl | Município/produto no domínio energia, Accept: application/json | JSON real observado, com PrecioProducto; repetição apresentou timeout de conexão |
| curl | Mesmo município/produto no domínio Minetur | HTTP 503 numa tentativa; nova tentativa apresentou timeout de conexão |
| Node.js | Handler corrigido ES, execução independente | HTTP 200 da função, 2 cartões, 4 registos; 3,571 s |
| Node.js | Handler PT, execução independente | HTTP 200 da função, 4 cartões; 7,164 s |
| Node.js | Versão final, chamadas PT e ES simultâneas | ES: 4,146 s; PT: 6,284 s; 6/6 confirmados; sem notas de erro |

A resposta no browser é XML, enquanto o pedido com Accept: application/json
devolve JSON. Na resposta filtrada o campo é **PrecioProducto**, não os campos
do endpoint sem filtro. O teste final com Node usa a função que será publicada,
não uma transcrição de cotações.

### Resultado real do teste final (10:32 de Portugal)
| Posto | Preço observado (€/L) | Data fornecida pela fonte |
| --- | ---: | --- |
| Carbugal | 1,309 | Snapshot: 23/12/2026 10:32:34 |
| Moeve | 1,499 | Snapshot: 23/12/2026 10:32:34 |
| Petroprix | 1,749 | 14/12/2026 23:00 |
| BP | 1,959 | 21/12/2026 00:05 |
| Gasolar | 1,879 | 15/12/2026 00:00 |
| PRIO | 1,794 | 21/12/2026 00:05 |

Valores reais do teste, não valores fixados no código. A próxima consulta pode dar valores diferentes.
A hora espanhola do snapshot foi interpretada como Europe/Madrid e convertida para
UTC; a interface apresenta a hora local do navegador. A API espanhola fornece a
hora da publicação da lista, não a hora individual da alteração de preço.
O cartão passa a indicar »Data da fonte« para distinguir os dois conceitos.

## 4. Diagnóstico
A versão anterior consultava a província inteira, com dois pedidos sucessivos de
16 s (até 32 s apenas para Espanha), e só devolvia o resultado depois de terminarem
as duas integrações. O caminho antigo Minetur devolveu 503 na investigação. No domínio energia, o endpoint original respondeu HTTP 200 com 229 registos; portanto não está universalmente indisponível. O endpoint
de província/produto no domínio ativo devolveu uma lista vazia apesar de resultado OK.
O código antigo também aceitava E10 como alternativa e permitia um grupo incompleto,
além de assumir que a data global era a atualização individual.

A correção usa diretamente o município/produto comprovado, com o domínio energia
como fonte primária e Minetur como alternativa limitada. Orçamento de esperas externas:
8 s + 5 s no pior caso, em vez de 32 s; DGEG mantém 8,5 s.
Pedidos independentes por país no frontend, cada um com limite de 22 s; o país que
responde primeiro é atualizado sem depender do outro. O handler também conserva a
chamada antiga sem parâmetro para compatibilidade. Erros HTTP, timeout, JSON inválido
e identidade inconclusiva são assinalados sem inventar valores. Diagnóstico espanhol
inclui origem, duração e resultado da tentativa no JSON da Netlify Function.

Sem acesso aos logs do projeto Netlify, não se pode confirmar se o erro histórico
foi limite de execução, rede, resposta do servidor, deploy incorreto ou combinação.
O HTTP 503 e a intermitência foram efetivamente observados; o timeout histórico do
Netlify não foi reproduzido na infraestrutura Netlify.
Documentação oficial confirma que as funções devem ficar fora da pasta publicada.
Daí a pasta public/ e as instruções de deploy com Functions no README.

## 5. Regressão automatizada
`npm test`: 10 testes aprovados, zero falhas (Node.js v24).
- Identificadores, endpoint de município/produto, timestamp de verão/inverno.
- Pares divergentes, ausentes, duplicados ou marca/município incorretos.
- E5 inválida e exclusão de E10/premium.
- Alternativa após HTTP 503; timeout simulado; resposta vazia/não JSON.
- Integração DGEG isolada e validação de país.
- Frontend em DOM simulado: atualização parcial, último preço preservado, histórico,
  descontos, ranking, cartões e seleção 40/50/60, chave localStorage gas95-v4.
- Sintaxe JS e HTML script verificada; estilos CSS e estrutura visual originais
  preservados (alterações apenas no fluxo de atualização e indicação da data espanhola).

## 6. Limitações
- Não foi publicado no Netlify nem testado no URL de produção; requer deploy com a função.
- Os fornecedores oficiais podem ficar indisponíveis ou alterar esquema/identificadores.
- Quando não se consegue confirmar um preço, mantém-se a referência anterior e a
  nota de atualização parcial. A data da fonte não significa hora de mudança de preço.
- Descontos e preços anteriores são guardados no mesmo navegador/origem; não há login.
- O visual não foi comparado por screenshot num browser após a alteração; a folha
  de estilos, HTML estrutural, logótipos, ranking e cálculos foram mantidos e a lógica
  de frontend foi testada em DOM simulado.
- Não se adicionam serviços pagos, chaves API nem subscrições. O plano de
  alojamento pode ter quotas de utilização próprias.
