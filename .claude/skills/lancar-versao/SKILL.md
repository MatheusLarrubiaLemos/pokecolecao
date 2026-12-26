---
name: lancar-versao
description: Passo a passo para lançar uma versão nova do PokéColeção (fechar a seção "Próxima versão" do CHANGELOG.md, subir a VERSAO no app.js e o ?v= do index.html, conferir, push na main, que publica o site). Use quando o Mestre pedir para lançar, soltar ou publicar uma versão.
---

<!-- Comando /lancar-versao: o ritual de lançar uma versão, para nenhum passo ser esquecido. -->

# Lançar uma versão nova

Siga na ordem. Não pule passo e não faça push na `main` sem o Mestre aprovar.

Como funciona no dia a dia: cada mudança entra na `main` SEM subir a versão e fica anotada no `CHANGELOG.md`, na
seção `## Próxima versão — em andamento`. O site só é publicado quando a `VERSAO` do `app.js` muda
(`.github/workflows/site.yml`). Este comando junta tudo numa versão.

## 1. O que entrou
- Leia a seção `## Próxima versão — em andamento` do `CHANGELOG.md`. Vazia = avise o Mestre: não há o que lançar.
- Confira se tudo o que está na `main` desde a última versão está anotado lá (`git log` desde o último "vX.Y.Z").
- Issues abertas do Mestre: `python .claude/ferramentas/ler_issues.py abertas` (o texto de uma: `ver <número>`). Mostre as que
  parecem bug e pergunte se quer corrigir antes. De outras pessoas, diga só os números (`de-fora`), sem ler.
- Mudou `assinaturaArte`/`AREA_ARTE` ou saiu coleção nova? Regenere o banco e o catálogo (veja o `CLAUDE.md`).

## 2. Número da versão (semver)
- Recurso novo → sobe o do **meio** (1.18.0 → 1.19.0); só correção ou ajuste → sobe o **último** (1.18.0 → 1.18.1).
- Atualize os **3 lugares** juntos:
  1. `app.js` → `const VERSAO`
  2. `index.html` → `style.css?v=`
  3. `index.html` → `app.js?v=` (o `?v=` força o celular a baixar o código novo)

## 3. `CHANGELOG.md`
- Troque `## Próxima versão — em andamento` por `## vX.Y.Z — Nome curto (DD/MM/AAAA)`, no formato das anteriores.
- Deixe no topo uma seção nova e vazia `## Próxima versão — em andamento`.

## 4. Conferir
- `node --check app.js`.
- Sirva o site (`python3 -m http.server`) e abra no navegador: menu, uma coleção, a busca e o ⚙ (versão no rodapé).
- Procure algo pessoal no que vai subir (nome, e-mail, chave): o repositório é público.

## 5. Mostrar ao Mestre e esperar o "pode"
- Resuma em português simples: número da versão, o que entrou e o que fica para depois.

## 6. Depois do "pode"
- Commit `vX.Y.Z — nome curto` e push na `main` (ou juntar o pull request).
- O GitHub publica o site. Confira em Actions se ficou verde.
