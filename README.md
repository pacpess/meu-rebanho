# Meu rebanho

App de controle de gado que funciona sem internet: contagem por idade e sexo, matrizes, nascimentos, vendas, mortes, compras e vacinas.

Os dados ficam somente no aparelho de quem usa. Nada é enviado para este repositório nem para nenhum servidor. **Não coloque aqui arquivos de cópia (`rebanho-*.json`).**

## Instalar no iPad
1. Abra o endereço do app no Safari.
2. Toque em Compartilhar e em Adicionar à Tela de Início.
3. Abra pelo ícone uma vez ainda com internet. Depois ele funciona offline.

## Publicar mudanças
O app fica em `public/` e é publicado pelo Cloudflare a cada envio para `main`. Aumente a versão em `public/sw.js`; sem isso os aparelhos continuam com a versão antiga.

Fontes Barlow sob a licença SIL OFL (`fontes/LICENSE`).
