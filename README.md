# Meu Chapa Burger

Site da hamburgueria: cardápio com preços, comanda e pedido pelo WhatsApp.

- O site pronto fica na raiz (`index.html`, `site.js`, `img/`, `fontes/`). É estático e funciona em qualquer hospedagem.
- `fonte/site.dc.html` é a página original. Depois de mudar algo nela, gere o site de novo:

```bash
cd fonte && npm install && npm run gera
```

Se o endereço do site mudar, informe o novo na hora de gerar:

```bash
cd fonte && ENDERECO=https://www.exemplo.com.br npm run gera
```

As fotos marcadas como "Foto ilustrativa" são de terceiros, sob licença CC BY 2.0. Os créditos ficam no rodapé do site e precisam continuar lá.
