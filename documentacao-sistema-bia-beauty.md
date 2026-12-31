# Bia Beauty Cosméticos — documentação do sistema

**Data da documentação:** 31/12/2026  
**Projeto:** `bia-beauty-cosmeticos`  
**Checkout analisado:** `1ce59616`  
**Domínio publicado registrado:** `biacosmetics-cw3bqzu7.manus.space`

## Estado desta entrega

O projeto restaurado compila sem erros de TypeScript e a suíte automatizada está verde:

- 19 arquivos de teste aprovados.
- 65 testes aprovados.
- `pnpm check` concluído com sucesso.
- `pnpm test` concluído com sucesso.

O ZIP mencionado na solicitação não está disponível nas pastas restauradas desta sessão. Os únicos ZIPs encontrados são arquivos internos de ferramentas e não correspondem ao projeto ou às regras da Bia Beauty. A documentação abaixo foi produzida a partir do código restaurado, do `todo.md`, das regras fornecidas e dos registros de validação.

Há uma diferença entre o contexto da sessão anterior e o código restaurado: o contexto descreve uma implementação posterior de `removeAll`, mas o checkout local analisado contém `removeBulk` e não contém `removeAll`. Portanto, a exclusão total em cascata permanece pendente neste checkout.

## Objetivo do sistema

A Bia Beauty é um sistema de gestão para uma loja de cosméticos. O sistema reúne produtos, estoque, vendas, pedidos de clientes, pedidos de compra para fornecedores, contas a receber, vitrine pública, usuários, permissões e auditoria.

O sistema usa autenticação local por usuário e senha. A autenticação Microsoft Entra ID/Authenticator ficou em espera para configuração futura.

## Perfis e usuários

### ADM.MASTER

O usuário `adm.master` é o administrador master. Ele possui acesso administrativo máximo e é o único perfil autorizado a executar as ações exclusivas de administração.

Ações exclusivas:

- Excluir usuários.
- Excluir vendas e pedidos de clientes.
- Gerenciar permissões de outros usuários.
- Executar operações administrativas protegidas pelo backend.

### Administradores e vendedores

O sistema também suporta usuários administrativos e vendedores. Os usuários `leticia.cugnier` e `bianca.paiva` foram definidos no histórico do projeto como administradores.

O acesso efetivo depende de:

- Sessão local válida.
- Usuário ativo.
- Permissões concedidas pelo ADM.MASTER.

### Status do usuário

Cada usuário pode estar **Ativo** ou **Desabilitado**.

Usuário desabilitado:

- Não pode realizar vendas.
- Não pode executar operações autorizadas.
- Não aparece como vendedor disponível para novas operações.
- Mantém o histórico das ações anteriores.
- Não é excluído automaticamente.

Desabilitar é diferente de excluir.

## Telas e rotas

| Tela | Rota | Função principal | Acesso |
|---|---|---|---|
| Dashboard | `/` | Indicadores, alertas e vendas por vendedor | Sessão local |
| Vendas | `/vendas` | Registrar, editar e acompanhar vendas | Sessão e permissões |
| A Receber | `/a-receber` | Consultar valores pendentes de vendas e pedidos | Sessão e permissões |
| Pedidos de clientes | `/pedidos` | Criar, editar, acompanhar e excluir pedidos autorizados | Sessão e permissões; exclusão exclusiva do ADM.MASTER |
| Produtos | `/produtos` | Cadastrar, editar, importar, excluir e gerenciar imagens | Sessão e permissões |
| Estoque | `/estoque` | Consultar estoque e produtos com baixo estoque | Sessão e permissões |
| Compras e fornecedores | `/compras` | Gerenciar pedidos de compra, fornecedores, recebimentos e lixeira | Sessão administrativa |
| Usuários | `/usuarios` | Criar, editar, filtrar, desabilitar, redefinir senha e excluir usuários | Sessão administrativa; exclusão exclusiva do ADM.MASTER |
| Permissões | `/permissoes` | Configurar permissões individuais por usuário | Somente ADM.MASTER |
| Auditoria | `/auditoria` | Consultar histórico de ações administrativas | Somente ADM.MASTER |
| Vitrine | `/vitrine` | Exibir produtos disponíveis para clientes | Pública |

## Dashboard

O Dashboard apresenta a visão geral da operação da loja. Ele inclui indicadores de vendas, pedidos em andamento e alertas de estoque baixo.

Também existe uma seção de vendas por vendedor, com total de vendas e receita. O relatório usa barras de desempenho e é visível para administradores.

O código contém uma proteção para o cenário de tabela de vendas vazia. Isso evita que o Dashboard quebre depois da remoção dos dados de teste.

## Produtos e estoque

### Cadastro e edição de produtos

O cadastro permite informar:

- SKU.
- Nome.
- Marca.
- Descrição.
- Ingredientes.
- Categoria.
- Preço de venda.
- Preço promocional.
- Custo ou preço pago.
- Estoque mínimo.
- Estoque inicial.
- Ativo ou inativo.

O SKU deve ser único e permanecer durante a vida do produto. Quando o SKU não é informado, o sistema gera um código usando a sigla do produto e uma sequência numérica, como `HID-001`.

### Alteração rápida de preços

A tela de Produtos permite atualizar o preço de venda e o preço promocional sem sobrescrever os demais dados do cadastro.

O preço promocional precisa ser menor que o preço de venda.

### Ajuste de estoque

A tela possui uma ação de ajuste de estoque com três modos:

- Entrada.
- Saída.
- Ajuste.

O ajuste exige quantidade e motivo. A operação atualiza o saldo, cria uma movimentação e registra a ação na auditoria.

O sistema bloqueia saídas que deixariam o estoque negativo.

### Exclusão individual

A exclusão individual exige confirmação. O produto não pode ser removido quando possui histórico de:

- Vendas.
- Pedidos de clientes.
- Pedidos de compra.
- Movimentações de estoque.

Quando há dependências, o sistema orienta a desativação do produto em vez da exclusão física.

### Exclusão em massa existente no checkout

O checkout restaurado possui `removeBulk`, usado para excluir produtos selecionados. Ele ignora produtos com dependências comerciais ou de estoque e retorna a quantidade removida, a quantidade ignorada e os erros.

A tela possui seleção individual, seleção de todos, confirmação e botão de exclusão em massa.

### Exclusão total ainda pendente

O contexto herdado descreve um botão **Excluir tudo** com popup e comportamento especial para `adm.master`, incluindo exclusão em cascata de produtos, vendas e pedidos.

Essa implementação não está no checkout restaurado. O arquivo `server/routers/catalog.ts` contém `removeBulk`, mas não contém `removeAll`. A implementação deve ser recuperada do checkpoint posterior ou refeita antes de considerar esse requisito concluído.

## Importação por planilha

A importação possui duas etapas:

1. Prévia.
2. Confirmação administrativa.

A prévia identifica:

- Produtos novos.
- Produtos já existentes.
- Quantidades que serão adicionadas.
- Custos que serão atualizados.
- SKUs gerados.
- Linhas duplicadas.
- Erros de validação.

A identificação usa o SKU quando informado. Sem SKU, usa a descrição do produto para evitar duplicidade.

Produto existente:

- Mantém o cadastro e o SKU.
- Soma a quantidade ao estoque.
- Atualiza custo e preço de venda conforme os dados importados.
- Cria movimentação de entrada quando a quantidade é maior que zero.

Produto novo:

- Recebe SKU informado ou gerado automaticamente.
- É criado com a descrição, custo, preço de venda e quantidade.
- Recebe movimentação de entrada quando a quantidade é maior que zero.

### Cabeçalhos de planilha

Os requisitos registrados ao longo do projeto usaram mais de uma variação de cabeçalho. As variações documentadas são:

- `Descrição`, `ESTOQUE`, `PREÇO UNITARIO`, `VALOR TOTAL`, `PREÇO DE VENDA`.
- `Descrição`, `ESTOQUE`, `PREÇO UNITARIO`, `PREÇO DE VENDA`.
- `Descrição`, `Quantidade`, `VALOR UNITARIO DO PRODUTO`, `VALOR TOTAL`, `SKU`.

O contrato interno do router usa os campos normalizados `description`, `quantity`, `salePrice` e `costPrice`, com `sku` opcional. A interface ou parser deve manter uma única convenção de cabeçalhos visíveis para evitar ambiguidade.

Regra de negócio registrada pelo usuário: quando o preço de venda vier zerado ou vazio na planilha, ele deve permanecer pendente para preenchimento posterior. Não deve ser exibido como `R$ 0,00` na Vitrine.

## Vendas

A tela de Vendas permite:

- Registrar venda.
- Associar cliente.
- Associar vendedor.
- Incluir produtos e quantidades.
- Informar valores e forma de pagamento.
- Baixar o estoque automaticamente.
- Editar produtos, quantidades, valores e dados do cliente.
- Recalcular o total automaticamente.

Na edição:

- Reduzir a quantidade vendida devolve a diferença ao estoque.
- Aumentar a quantidade retira a diferença do estoque.
- A operação deve respeitar o saldo disponível.

A exclusão de uma venda exige confirmação, devolve ao estoque os produtos baixados e registra a ação na auditoria. A exclusão é exclusiva do ADM.MASTER.

## Pedidos de clientes

A tela de Pedidos de Clientes permite:

- Criar pedido.
- Associar cliente e vendedor.
- Incluir itens e quantidades.
- Editar dados do pedido.
- Atualizar o status.
- Reservar ou baixar estoque conforme a regra da operação.
- Excluir pedido com confirmação.

Ao excluir pedido que reservou ou baixou estoque, os itens devem retornar ao estoque. A exclusão deve gerar registro de auditoria e é exclusiva do ADM.MASTER.

A correção do botão de exclusão foi registrada no checklist e existe um teste relacionado ao fluxo de pedidos. A exclusão total em cascata de todos os dados, porém, não está presente no checkout atual.

## Compras e fornecedores

A tela de Compras e Fornecedores permite:

- Cadastrar fornecedor.
- Criar pedido de compra.
- Incluir produtos, quantidades e custos.
- Cadastrar produto novo diretamente no pedido.
- Gerar SKU automático.
- Editar fornecedor, itens, quantidades, custos, vencimento e observações.
- Filtrar por status, fornecedor e intervalo de datas.
- Marcar pedido como enviado.
- Receber pedido total ou parcialmente.
- Atualizar estoque somente no recebimento.
- Criar movimentações de entrada no recebimento.
- Excluir pedido ainda não recebido.
- Enviar pedido excluído para a lixeira.
- Restaurar pedido da lixeira.

Pedido enviado ou pendente não deve alterar estoque antes do recebimento. Pedidos com unidades recebidas ou movimentações de estoque não podem ser excluídos.

A NF-e registrada no histórico do projeto foi conferida com 25 itens, subtotal de R$ 159,08, total de R$ 204,73, status enviado, zero unidades recebidas e nenhuma movimentação de estoque no momento da conferência.

## A Receber

A tela `/a-receber` consolida valores pendentes de vendas e pedidos de clientes. Ela mostra:

- Total pendente.
- Total em atraso.
- Quantidade de títulos.
- Origem do valor.
- Cliente.
- Vendedor.
- Vencimento.
- Status.

Também possui estados de carregamento, vazio e erro.

## Vitrine pública

A Vitrine é pública e não exige login.

Ela deve mostrar somente produtos ativos com estoque maior que zero. Produtos com estoque igual a zero não aparecem para o cliente.

Cada produto pode mostrar:

- Foto.
- Nome.
- Preço.
- Descrição curta.
- Ingredientes.
- Marca.
- Categoria.
- Desconto ou preço promocional.
- Indicador de disponibilidade.

Quando não existe preço de venda válido, a Vitrine mostra **Valor sob consulta**. O cliente nunca deve ver `R$ 0,00` como se fosse um preço definido.

A Vitrine possui:

- Pesquisa por nome, marca e SKU.
- Filtro por categoria.
- Botão de compartilhamento via WhatsApp.
- Download de catálogo em PDF.
- Fallback visual para produtos sem imagem.
- Rodapé fixo com o aviso de segurança.

### Aviso de segurança da Vitrine

> **Aviso de segurança:** Uso externo. Não ingerir. Evite contato com os olhos. Em caso de irritação, suspenda o uso. Mantenha fora do alcance de crianças e animais. Conserve o produto conforme as orientações da embalagem. Antes de utilizar, leia atentamente as informações e recomendações do fabricante.

Ingredientes não devem ser inventados. Devem ser cadastrados com base nas informações oficiais do produto ou do fabricante.

## Imagens, logos e favicon

O projeto separa os assets em dois namespaces:

- `produtos/{id}/` para imagens dos produtos.
- `logos/` para logo e identidade visual.

No upload de uma imagem de produto:

- JPG, PNG e WEBP são aceitos.
- O limite é de 5 MB.
- A imagem principal é redimensionada para no máximo 800 × 800 px.
- A miniatura é criada com 200 px.
- A orientação EXIF é corrigida.
- O resultado é convertido para JPEG otimizado.
- A listagem usa a miniatura para carregar mais rápido.
- A interface mostra progresso e mensagem de sucesso.

A logo transparente é usada no login, no cabeçalho e no favicon.

## Usuários e autenticação

A tela de Usuários permite:

- Listar usuários.
- Filtrar por perfil.
- Filtrar por status.
- Criar administrador.
- Editar usuário.
- Ativar e desabilitar usuário.
- Redefinir senha por administrador.
- Excluir usuário com confirmação.

A redefinição de senha:

- Gera senha provisória.
- Incrementa a versão da sessão.
- Revoga sessões anteriores.
- Exige troca no primeiro acesso.
- Mostra toast de sucesso com animação.

A senha de primeiro acesso possui validação visual de requisitos.

O login próprio da Bia Beauty não redireciona para o login do Manus. A senha é armazenada com hash scrypt e a sessão é local.

## Permissões

A aba `/permissoes` deve aparecer somente para `adm.master`. O ADM.MASTER seleciona um usuário e visualiza nome, e-mail, status, perfil e permissões atuais.

Permissões previstas:

### Dashboard

- Visualizar Dashboard.

### Produtos e estoque

- Visualizar produtos.
- Cadastrar produto.
- Editar produto.
- Excluir produto.
- Importar produtos por planilha.
- Alterar estoque.
- Visualizar custos e valores pagos.

### Vendas

- Visualizar vendas.
- Registrar venda.
- Editar venda.
- Excluir venda.
- Cancelar venda.

### Pedidos de clientes

- Visualizar pedidos.
- Criar pedido.
- Editar pedido.
- Alterar status do pedido.
- Excluir pedido.

### Vitrine

- Visualizar Vitrine.
- Editar Vitrine.
- Alterar preços.
- Editar descrição dos produtos.
- Gerenciar produtos exibidos.

### Usuários

- Visualizar usuários.
- Criar usuário.
- Editar usuário.
- Desabilitar usuário.
- Alterar permissões.

### Administração

- Acessar configurações.
- Gerenciar permissões.

A tela possui os controles **Marcar todas**, **Desmarcar todas** e **Salvar permissões**. Após salvar, deve informar que as permissões foram atualizadas com sucesso.

As permissões devem ser verificadas no frontend e no backend. Esconder um botão não é suficiente.

O backend deve impedir que um usuário comum:

- Altere as próprias permissões.
- Conceda permissões a si mesmo.
- Exclua usuários.
- Exclua vendas ou pedidos.
- Gerencie permissões.

## Auditoria

A tela `/auditoria` registra ações importantes. Os registros devem conter:

- Usuário que realizou a ação.
- Data e hora.
- Ação.
- Tipo de entidade.
- Identificador da entidade afetada.
- Dados anteriores, quando aplicável.
- Dados novos, quando aplicável.

A tela possui filtros por usuário e intervalo de datas.

Ações auditáveis incluem alterações de produtos, ajustes de estoque, importações, permissões, exclusões e operações administrativas.

## Regras de estoque

As regras principais são:

- Entrada de compra ou importação: estoque atual mais quantidade recebida.
- Venda: estoque atual menos quantidade vendida.
- Exclusão de venda: devolução da quantidade vendida.
- Edição de venda: ajuste pela diferença entre a quantidade anterior e a nova.
- Exclusão de pedido: devolução do estoque reservado ou baixado.
- Estoque não pode ficar negativo.
- Toda alteração relevante gera movimentação e, quando aplicável, auditoria.

## Modelo de dados principal

O schema restaurado possui tabelas para:

- Usuários.
- Categorias.
- Produtos.
- Clientes.
- Fornecedores.
- Vendas.
- Itens de venda.
- Pedidos de clientes.
- Itens de pedidos de clientes.
- Pedidos de compra.
- Itens de pedidos de compra.
- Movimentações de estoque.
- Permissões individuais.
- Logs de auditoria.

## Testes existentes

A suíte restaurada cobre autenticação, logout, assets, preços, Vitrine, fluxos comerciais, utilitários de estoque, gestão de produtos, SKU, contas a receber, usuários, filtros e navegação.

Resultado da execução em 31/12/2026:

```text
Test Files  19 passed (19)
Tests       65 passed (65)
```

## Pendências identificadas

### Pendências técnicas do checkout restaurado

1. **Recuperar ou implementar `removeAll`.** O contexto anterior menciona essa procedure, mas ela não existe no checkout `1ce59616`.
2. **Criar teste específico para `removeAll`.** O teste atual de produtos contém `fakeDb.insert` em outros cenários, mas não existe teste da exclusão total em cascata.
3. **Adicionar `insert` ao mock somente se a implementação de `removeAll` for recuperada.** A procedure deverá registrar auditoria após a transação, e o mock precisará suportar esse insert.
4. **Validar visualmente o popup “Excluir tudo”.** O fluxo deve mostrar confirmação ao selecionar todos os produtos.
5. **Validar a restrição por usuário.** Para usuários diferentes de `adm.master`, o popup ou o backend deve informar falta de permissão.
6. **Validar exclusão em cascata.** É necessário confirmar o comportamento com produtos, vendas, pedidos, itens e movimentações relacionadas.
7. **Revisar a rota de Auditoria no `App.tsx`.** No checkout restaurado, a rota `/auditoria` aparece depois do fechamento do componente `App`, na linha 67. Ela deve estar dentro do `Switch` para funcionar como rota regular.
8. **Unificar os cabeçalhos da planilha.** As regras registram três variações. Deve ser escolhida e documentada uma convenção principal, mantendo aliases compatíveis se necessário.
9. **Confirmar o comportamento do preço de venda zerado.** A regra do usuário indica manter o preço pendente, enquanto o parser interno aceita zero. A interface da Vitrine deve continuar tratando zero como “Valor sob consulta”.
10. **Validar visualmente todas as telas com sessão administrativa válida.** Os testes automatizados estão verdes, mas a validação publicada registra dependência de uma sessão administrativa real para verificar os controles internos.

### Itens já concluídos segundo o checklist

O `todo.md` marca como concluídos os seguintes grupos:

- Identidade visual, logo, favicon e namespaces de assets.
- Dashboard, produtos, estoque, vendas, pedidos e compras.
- Contas a receber.
- Importação por planilha com prévia e deduplicação.
- Vitrine, filtros, imagens, miniaturas e PDF.
- Login local, troca obrigatória de senha e revogação de sessão.
- Usuários, status, filtros e redefinição de senha.
- Permissões granulares e bloqueio no backend.
- Auditoria com filtros.
- Exclusões de produtos, pedidos e dados de teste.
- Ajuste de estoque e exclusão em massa.
- Testes automatizados e validações publicadas registradas.

Esses itens são considerados concluídos pelo checklist, mas os pontos listados como pendências devem ser revalidados no checkout atual antes da entrega final.

## Critérios para a entrega final

A entrega final deve ocorrer somente depois de:

- Recuperar o checkpoint correto ou implementar `removeAll`.
- Adicionar o teste da exclusão total e atualizar o mock `fakeDb`.
- Executar novamente `pnpm check`.
- Executar novamente `pnpm test`.
- Confirmar 65 testes ou mais, sem falhas.
- Testar o popup de exclusão total com `adm.master`.
- Testar o bloqueio para usuário sem permissão.
- Confirmar que a Auditoria permanece acessível apenas ao ADM.MASTER.
- Confirmar que a Vitrine não exibe estoque zero.
- Confirmar que preço ausente aparece como “Valor sob consulta”.
- Confirmar que a importação não cria duplicidades.
- Confirmar que uma exclusão ou edição devolve e ajusta o estoque corretamente.
