# Neighbor poster (preview)

One-click A4 poster for neighbors, generated from the shop’s current 受付中 listings.
Elton asked for a “barcode”; this uses a **QR code** (what phones actually scan) pointing at `https://sayonara.tokyo/s/{shop}`.

## Preview files

Rendered from Elton’s live 受付中 items on 2026-12-04 (JST), 目黒区, 受け渡し 12/8まで:

- `/workspace/sayonara-work/shots/poster-a.png` + `poster-a.pdf` — photo grid + QR
- `/workspace/sayonara-work/shots/poster-b.png` + `poster-b.pdf` — typographic list + QR
- `/workspace/sayonara-work/shots/poster-c.png` + `poster-c.pdf` — short list + tear-off tabs with a QR on each
- `/workspace/sayonara-work/shots/poster-button-390.png` — 出品のコツ row with ポスターを作る

PDFs are A4, print-ready for 7-Eleven netprint and FamilyMart/Lawson network print (color, 100% scale, single-sided).

## Render

```sh
# from this directory; fonts are extracted on first run if missing
node render.mjs
```

## Proposed one-click flow

Tap ポスターを作る → build the PDF from current 受付中 items → download (and Web Share on phones) → a short tip to upload that PDF at a convenience-store print machine.

Do not use 在庫; copy uses 受付中 / 受け渡し / 引き取り依頼. Free items show 無料. Long lists cap and add ほか N点.
