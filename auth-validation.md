# Validação do login próprio

O endpoint de login local foi validado para `adm.master` e `leticia.cugnier`. A vendedora retornou `success:true` e `mustChangePassword:true` no primeiro acesso. O login administrativo também retornou sucesso. Após logout, o servidor emite `Max-Age=-1` e incrementa a versão de sessão; a reutilização do token anterior retorna `auth.me` nulo e a rota protegida retorna `UNAUTHORIZED`.

As rotas `/produtos` e `/vendas` respondem diretamente com HTTP 200 e não redirecionam para `manus.im/app-auth`. A proteção visual é aplicada pelo `DashboardLayout`: sem `ctx.user`, o cliente renderiza `LocalLogin`; com sessão válida, renderiza o painel. A integração OAuth continua disponível apenas como callback legado, mas não é chamada pelo botão de entrada nem pelo interceptador global de erros.
