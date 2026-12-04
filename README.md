# Jogo de Palavras | Fase 1

Aplicativo web mobile-first em React, TypeScript e Vite.

## Executar localmente

1. Instale Node.js 20 ou superior.
2. Extraia o projeto.
3. No terminal, entre na pasta `jogo-palavras`.
4. Execute `npm install`.
5. Execute `npm run dev`.
6. Abra o endereço local indicado pelo Vite no navegador.

Para gerar a versão de produção: `npm run build`.

## Incluído nesta entrega

- Cadastro, edição e exclusão de 2 a 8 jogadores.
- Seleção múltipla de categorias.
- Tempo configurável de 5, 10, 15, 20 ou 30 segundos.
- Sorteio aleatório de letras A-Z sem repetição até esgotar o conjunto.
- Sorteio de categoria entre as selecionadas.
- Pontuação, acerto, erro, troca de jogador, pausa e encerramento.
- Placar e classificação final.
- Persistência local de jogadores, categorias e tempo.
- Anúncios falados opcionais via síntese de voz nativa do navegador.

## Regras de rodada

Cada jogador permanece na vez até errar ou o tempo acabar. A combinação de letra e categoria é mantida até que todos os jogadores tenham encerrado uma vez sua vez nessa combinação. Então uma nova combinação é sorteada.

## Fora do escopo desta Fase 1

Reconhecimento de fala, diferenciação automática entre comandos e respostas, validação semântica por IA, modo assistido/automático por voz e efeitos sonoros dedicados. A síntese de voz incluída é apenas anúncio de instruções e pode variar conforme o navegador e as vozes instaladas no dispositivo.
