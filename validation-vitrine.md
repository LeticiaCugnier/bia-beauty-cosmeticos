# Validação da Vitrine

A Vitrine pública foi validada em viewport desktop de 1280x900 e mobile de 390x844. A busca aparece com ícone e placeholder para nome, marca ou SKU; o seletor de categorias ocupa a largura adequada no mobile; o cabeçalho mantém o botão de download do catálogo PDF; e os cards usam fallback visual quando ainda não existe uma imagem cadastrada.

O fluxo de upload foi validado por tipagem, regras de formato/tamanho e procedimento administrativo. A seleção aceita JPG, PNG e WEBP até 5 MB, salva a referência no storage e retorna a miniatura na consulta do catálogo. A tela administrativa requer sessão autenticada para inspeção visual do formulário de upload.

Os testes automatizados cobrem status de disponibilidade, desconto, filtro por nome/marca/SKU/categoria, validação de upload e resposta PDF. Resultado atual: 18 testes aprovados e checagem TypeScript aprovada.
