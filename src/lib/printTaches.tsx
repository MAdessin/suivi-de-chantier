import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { renderToStaticMarkup } from 'react-dom/server';
import { formatDateFr, getSignedUrl } from '../api/client';
import { normalizeMarkdown } from '../components/RichMarkdown';
import type { PieceJointe, Tache } from '../types';

type Tone = 'green' | 'red' | 'blue' | 'amber' | 'neutral';

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTodayFr(): string {
  return new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatBytes(bytes: number | null | undefined): string {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} Ko`;
  return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

function getStatutTone(statut: string, enRetard?: boolean): Tone {
  if (statut === 'Terminé') return 'green';
  if (enRetard) return 'red';
  if (statut === 'En progression') return 'blue';
  if (statut === 'En attente' || statut === 'En pause') return 'amber';
  return 'neutral';
}

function getPrioriteTone(priorite?: string): Tone {
  if (priorite === 'Urgente') return 'red';
  if (priorite === 'Haute') return 'amber';
  return 'neutral';
}

function renderPrintHeader(
  title: string,
  metaRightHtml: string,
  logoBase64?: string | null
): string {
  const logoHtml = logoBase64
    ? `<img class="print-logo" src="data:image/png;base64,${logoBase64}" alt="Modern Alu">`
    : `<div class="logo-fallback">MODERN’ <span>ALU</span></div>`;

  return `<header>
    ${logoHtml}
    <div class="company-address">
      <strong>MODERN’ ALU</strong><br>
      125 Rue des Laquets<br>
      74800 ST PIERRE EN FAUCIGNY<br>
      Tél : 04.50.03.72.53<br>
      secretariat@modern-alu.com
    </div>
    <div class="title-banner">
      <h1>${escapeHtml(title)}</h1>
      <div class="title-banner-meta">${metaRightHtml}</div>
    </div>
  </header>`;
}

const BASE_PRINT_CSS = `
  @page {
    size: A4 portrait;
    margin: 12mm;
  }
  * {
    box-sizing: border-box;
  }
  body {
    margin: 0;
    color: #111;
    background: #fff;
    font: 9.5pt/1.42 'Public Sans', system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
    overflow-wrap: anywhere;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 4mm;
    border-bottom: 1.5pt solid #111;
    padding-bottom: 4mm;
    margin-bottom: 5mm;
  }
  .print-logo {
    display: block;
    width: 24mm;
    height: auto;
  }
  .logo-fallback {
    display: inline-flex;
    align-items: center;
    gap: 2mm;
    font-size: 13pt;
    font-weight: 800;
    letter-spacing: 0.04em;
    color: #111;
    padding: 2mm 3.5mm;
    border: 1.2pt solid #111;
    background: #fff;
  }
  .logo-fallback span {
    background: #f5f500;
    padding: 0.5mm 2mm;
    border: 0.6pt solid #111;
  }
  .company-address {
    margin-left: auto;
    text-align: right;
    font-size: 8.8pt;
    line-height: 1.38;
  }
  .title-banner {
    flex-basis: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4mm;
    background: #f5f500;
    color: #111;
    padding: 2.2mm 3.5mm;
    border: 0.8pt solid #111;
  }
  .title-banner h1 {
    margin: 0;
    font-size: 13.5pt;
    letter-spacing: 0.03em;
    text-transform: uppercase;
  }
  .title-banner-meta {
    font-size: 8.8pt;
    font-weight: 700;
    text-align: right;
    line-height: 1.3;
  }
  .badge {
    display: inline-block;
    padding: 0.4mm 2mm;
    font-size: 7.8pt;
    font-weight: 700;
    border: 0.6pt solid #555;
    border-radius: 2px;
    line-height: 1.25;
    vertical-align: middle;
  }
  .badge-green {
    background: #e6f4ea;
    color: #14532d;
    border-color: #86bf9a;
  }
  .badge-red {
    background: #fce8e6;
    color: #8c1d18;
    border-color: #d9938f;
  }
  .badge-amber {
    background: #fef4d6;
    color: #6e4700;
    border-color: #d6b25e;
  }
  .badge-blue {
    background: #e6effa;
    color: #184276;
    border-color: #99bce2;
  }
  .badge-neutral {
    background: #f3f3ef;
    color: #1b1c1e;
    border-color: #b4b5ad;
  }
  .num-badge {
    display: inline-block;
    font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 8pt;
    font-weight: 700;
    padding: 0.4mm 1.8mm;
    background: #f3f3ef;
    color: #1b1c1e;
    border: 0.6pt solid #111;
    border-radius: 2px;
    white-space: nowrap;
  }
  .chk {
    display: inline-block;
    font-size: 11pt;
    line-height: 1;
    font-family: inherit;
    vertical-align: middle;
  }
  .chk-done {
    color: #14532d;
  }
  .muted {
    color: #545651;
  }
  thead {
    display: table-header-group;
  }
  tr {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  @media screen {
    body {
      padding: 10mm;
    }
  }
  @media print {
    body {
      print-color-adjust: exact;
      -webkit-print-color-adjust: exact;
    }
  }
`;

function printHtmlInIframe(html: string, frameClass: string): void {
  document.querySelector(`.${frameClass}`)?.remove();
  const frame = document.createElement('iframe');
  frame.className = frameClass;
  frame.style.cssText =
    'position:fixed;bottom:0;right:0;width:1px;height:1px;border:0;pointer-events:none;opacity:0';
  document.body.append(frame);

  const doc = frame.contentDocument;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
  };

  const imgs = Array.from(doc.querySelectorAll('img')).filter((img) => !img.complete);
  if (imgs.length === 0) {
    setTimeout(triggerPrint, 120);
    return;
  }

  let remaining = imgs.length;
  const onAssetDone = () => {
    remaining -= 1;
    if (remaining <= 0) {
      setTimeout(triggerPrint, 60);
    }
  };
  for (const img of imgs) {
    img.addEventListener('load', onAssetDone, { once: true });
    img.addEventListener('error', onAssetDone, { once: true });
  }
  setTimeout(triggerPrint, 3000);
}

export async function resolveTacheMarkdownImages(
  markdown: string
): Promise<Record<string, string>> {
  if (!markdown) return {};
  const regex = /storage:\/\/attachments\/([^)\s"']+)/g;
  const paths = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    if (match[1]) paths.add(match[1]);
  }
  if (paths.size === 0) return {};

  const resolved: Record<string, string> = {};
  await Promise.all(
    Array.from(paths).map(async (storagePath) => {
      try {
        const url = await getSignedUrl('attachments', storagePath);
        resolved[`storage://attachments/${storagePath}`] = url;
      } catch {
        // Ignorer les images inaccessibles pour ne pas bloquer l'impression
      }
    })
  );
  return resolved;
}

export function buildTacheDetailPrintHtml(params: {
  tache: Tache;
  markdownOverride?: string;
  resolvedMdImages?: Record<string, string>;
  pieces?: PieceJointe[];
  pieceUrls?: Record<number, string>;
  logoBase64?: string | null;
}): string {
  const {
    tache,
    markdownOverride,
    resolvedMdImages = {},
    pieces = [],
    pieceUrls = {},
    logoBase64,
  } = params;

  const todayFr = formatTodayFr();
  const mdContent = (markdownOverride ?? tache.contenu_md ?? '').trim();
  const checklist = Array.isArray(tache.checklist_json) ? tache.checklist_json : [];
  const doneCount = checklist.filter((item) => item.done).length;

  const statutTone = getStatutTone(tache.statut, tache.en_retard);
  const prioriteTone = getPrioriteTone(tache.priorite);

  const heroBadges: string[] = [];
  if (tache.chantier_numero) {
    heroBadges.push(`<span class="num-badge">${escapeHtml(tache.chantier_numero)}</span>`);
  }
  heroBadges.push(
    `<span class="badge badge-${statutTone}">${escapeHtml(tache.statut || 'À commencer')}</span>`
  );
  if (tache.type) {
    heroBadges.push(`<span class="badge badge-neutral">${escapeHtml(tache.type)}</span>`);
  }
  if (tache.priorite && tache.priorite !== 'Normale') {
    heroBadges.push(
      `<span class="badge badge-${prioriteTone}">${escapeHtml(tache.priorite)}</span>`
    );
  }
  if (tache.en_retard) {
    heroBadges.push('<span class="badge badge-red">EN RETARD</span>');
  }

  const chantierLabel = tache.chantier_designation
    ? `${tache.chantier_numero ? `${tache.chantier_numero} · ` : ''}${tache.chantier_designation}`
    : tache.chantier_numero || 'Sans chantier';

  const echeanceLabel = tache.date_limite
    ? `${formatDateFr(tache.date_limite)}${tache.en_retard ? ' (en retard)' : ''}`
    : 'Non définie';

  const renderedMarkdownHtml = mdContent
    ? renderToStaticMarkup(
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          urlTransform={(url) => url}
          components={{
            img: ({ src, alt }) => {
              const rawSrc = src || '';
              const finalUrl = rawSrc.startsWith('storage://attachments/')
                ? resolvedMdImages[rawSrc] || ''
                : rawSrc;
              if (!finalUrl) {
                return (
                  <span className="img-missing">
                    Image indisponible ({alt || 'pièce jointe'})
                  </span>
                );
              }
              return <img src={finalUrl} alt={alt || ''} className="md-img" />;
            },
            input: ({ type, checked }) => {
              if (type === 'checkbox') {
                return (
                  <span className={checked ? 'chk chk-done' : 'chk'}>
                    {checked ? '☑' : '☐'}
                  </span>
                );
              }
              return null;
            },
          }}
        >
          {normalizeMarkdown(mdContent)}
        </ReactMarkdown>
      )
    : '';

  const extraImagePieces = pieces.filter(
    (p) => p.mime_type.startsWith('image/') && !mdContent.includes(p.storage_path)
  );
  const otherPieces = pieces.filter((p) => !p.mime_type.startsWith('image/'));
  const hasVisiblePieces = extraImagePieces.length > 0 || otherPieces.length > 0;
  const hasAnyBodyContent = Boolean(mdContent || checklist.length > 0 || hasVisiblePieces);

  const checklistHtml =
    checklist.length > 0
      ? `<section class="section">
          <h2>Sous-tâches (${doneCount}/${checklist.length})</h2>
          <div class="checklist-box">
            ${checklist
              .map(
                (item) => `<div class="checklist-row">
                  <span class="chk ${item.done ? 'chk-done' : ''}">${item.done ? '☑' : '☐'}</span>
                  <span class="${item.done ? 'checklist-done-text' : ''}">${escapeHtml(item.label)}</span>
                </div>`
              )
              .join('')}
          </div>
        </section>`
      : '';

  const markdownSectionHtml = renderedMarkdownHtml
    ? `<section class="section">
        <h2>Notes &amp; contenu</h2>
        <div class="rich-md">${renderedMarkdownHtml}</div>
      </section>`
    : '';

  const piecesSectionHtml = hasVisiblePieces
    ? `<section class="section">
        <h2>Pièces jointes</h2>
        ${
          extraImagePieces.length > 0
            ? `<div class="pj-img-grid">
                ${extraImagePieces
                  .map((p) => {
                    const url = pieceUrls[p.id];
                    return `<figure class="pj-card">
                      ${
                        url
                          ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(p.nom_fichier)}">`
                          : '<div class="img-missing">Aperçu indisponible</div>'
                      }
                      <figcaption>${escapeHtml(p.nom_fichier)}</figcaption>
                    </figure>`;
                  })
                  .join('')}
              </div>`
            : ''
        }
        ${
          otherPieces.length > 0
            ? `<div class="docs-box">
                <div class="docs-title">Documents joints</div>
                <ul>
                  ${otherPieces
                    .map((p) => {
                      const sizeLabel = formatBytes(p.taille_octets);
                      return `<li>${escapeHtml(p.nom_fichier)}${
                        sizeLabel ? ` <span class="muted">(${escapeHtml(sizeLabel)})</span>` : ''
                      }</li>`;
                    })
                    .join('')}
                </ul>
              </div>`
            : ''
        }
      </section>`
    : '';

  const fieldNotesFallbackHtml = !hasAnyBodyContent
    ? `<section class="section">
        <h2>Notes terrain</h2>
        <div class="notes-box"></div>
      </section>`
    : '';

  const metaRight = [
    `Édité le ${escapeHtml(todayFr)}`,
    tache.chantier_numero ? `Chantier ${escapeHtml(tache.chantier_numero)}` : '',
  ]
    .filter(Boolean)
    .join('<br>');

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Fiche tâche — ${escapeHtml(tache.titre)}</title>
<style>
  ${BASE_PRINT_CSS}
  .task-hero {
    margin-bottom: 4mm;
  }
  .task-hero-badges {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1.8mm;
    margin-bottom: 2mm;
  }
  .task-title {
    margin: 0;
    font-size: 14pt;
    line-height: 1.25;
    font-weight: 700;
    color: #111;
  }
  .meta-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2.5mm 5mm;
    border: 0.6pt solid #111;
    padding: 3mm 3.5mm;
    margin-bottom: 5mm;
    background: #fafaf8;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .meta-grid p {
    margin: 0 0 1.2mm;
    font-size: 9pt;
  }
  .meta-grid p:last-child {
    margin-bottom: 0;
  }
  .meta-resume {
    grid-column: 1 / -1;
    margin-top: 1mm;
    padding-top: 2mm;
    border-top: 0.5pt dashed #b4b5ad;
    font-size: 9pt;
    white-space: pre-wrap;
  }
  .section {
    margin-bottom: 5mm;
  }
  .section h2 {
    margin: 0 0 2.2mm;
    padding-bottom: 1mm;
    border-bottom: 0.8pt solid #111;
    font-size: 10pt;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    break-after: avoid;
    page-break-after: avoid;
  }
  .checklist-box {
    border: 0.6pt solid #b4b5ad;
    padding: 1.5mm 3mm;
  }
  .checklist-row {
    display: flex;
    align-items: flex-start;
    gap: 2.2mm;
    padding: 1.4mm 0;
    border-bottom: 0.4pt solid #e7e7e2;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .checklist-row:last-child {
    border-bottom: 0;
  }
  .checklist-done-text {
    text-decoration: line-through;
    color: #6c6e67;
  }
  .rich-md {
    font-size: 9.3pt;
    line-height: 1.48;
  }
  .rich-md > :first-child {
    margin-top: 0;
  }
  .rich-md > :last-child {
    margin-bottom: 0;
  }
  .rich-md h1,
  .rich-md h2,
  .rich-md h3,
  .rich-md h4 {
    margin: 3.5mm 0 1.5mm;
    line-height: 1.25;
    break-after: avoid;
    page-break-after: avoid;
    border-bottom: 0;
    padding-bottom: 0;
    text-transform: none;
    letter-spacing: normal;
  }
  .rich-md h1 {
    font-size: 12pt;
    border-bottom: 0.6pt solid #cfd0c9;
    padding-bottom: 1mm;
  }
  .rich-md h2 {
    font-size: 10.8pt;
  }
  .rich-md h3 {
    font-size: 10pt;
  }
  .rich-md h4 {
    font-size: 9.5pt;
  }
  .rich-md p {
    margin: 0 0 2mm;
  }
  .rich-md ul,
  .rich-md ol {
    margin: 0 0 2mm;
    padding-left: 5mm;
  }
  .rich-md li {
    margin: 0.8mm 0;
  }
  .rich-md .contains-task-list {
    list-style: none;
    padding-left: 0;
  }
  .rich-md .task-list-item {
    display: flex;
    align-items: flex-start;
    gap: 2mm;
    margin: 1mm 0;
  }
  .rich-md hr {
    border: 0;
    border-top: 0.6pt solid #cfd0c9;
    margin: 3mm 0;
  }
  .rich-md blockquote {
    margin: 2mm 0;
    padding: 2mm 3mm;
    border-left: 2pt solid #111;
    background: #f3f3ef;
  }
  .rich-md code {
    font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 8.5pt;
    background: #f3f3ef;
    padding: 0.2mm 1mm;
    border-radius: 2px;
  }
  .rich-md pre {
    margin: 2mm 0;
    padding: 2.5mm 3mm;
    background: #f3f3ef;
    border: 0.5pt solid #b4b5ad;
    white-space: pre-wrap;
    word-break: break-word;
    break-inside: avoid;
  }
  .rich-md pre code {
    background: transparent;
    padding: 0;
  }
  .rich-md table {
    width: 100%;
    border-collapse: collapse;
    margin: 2.5mm 0;
    font-size: 8.5pt;
    table-layout: auto;
  }
  .rich-md th,
  .rich-md td {
    border: 0.6pt solid #555;
    padding: 1.5mm 2mm;
    text-align: left;
    vertical-align: top;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .rich-md th {
    background: #f3f3ef;
    font-weight: 700;
  }
  .rich-md .md-img {
    display: block;
    max-width: 100%;
    max-height: 115mm;
    width: auto;
    height: auto;
    object-fit: contain;
    margin: 2.5mm 0;
    border: 0.5pt solid #bbb;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .img-missing {
    display: inline-block;
    padding: 1mm 2mm;
    font-size: 8pt;
    background: #fef4d6;
    color: #6e4700;
    border: 0.5pt solid #d6b25e;
  }
  .pj-img-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 3.5mm;
    margin-bottom: 3mm;
  }
  .pj-card {
    margin: 0;
    border: 0.6pt solid #b4b5ad;
    padding: 2mm;
    background: #fff;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .pj-card img {
    display: block;
    width: 100%;
    max-height: 68mm;
    object-fit: contain;
    background: #f7f7f2;
  }
  .pj-card figcaption {
    margin-top: 1.5mm;
    font-size: 8pt;
    color: #3b3d40;
    word-break: break-word;
  }
  .docs-box {
    border: 0.6pt solid #b4b5ad;
    padding: 2.5mm 3mm;
    background: #fafaf8;
    break-inside: avoid;
  }
  .docs-title {
    font-size: 8.5pt;
    font-weight: 700;
    text-transform: uppercase;
    margin-bottom: 1.5mm;
  }
  .docs-box ul {
    margin: 0;
    padding-left: 4.5mm;
    font-size: 8.8pt;
  }
  .docs-box li {
    margin: 0.8mm 0;
  }
  .notes-box {
    min-height: 36mm;
    border: 0.6pt solid #999;
    background: #fff;
  }
</style>
</head>
<body>
  ${renderPrintHeader('Fiche tâche', metaRight, logoBase64)}

  <section class="task-hero">
    <div class="task-hero-badges">${heroBadges.join('')}</div>
    <h2 class="task-title">${escapeHtml(tache.titre)}</h2>
  </section>

  <section class="meta-grid">
    <div>
      <p><b>Chantier :</b> ${escapeHtml(chantierLabel)}</p>
      <p><b>Type :</b> ${escapeHtml(tache.type || 'Général')}</p>
      <p><b>Priorité :</b> ${escapeHtml(tache.priorite || 'Normale')}</p>
    </div>
    <div>
      <p><b>Statut :</b> ${escapeHtml(tache.statut || 'À commencer')}</p>
      <p><b>Échéance :</b> ${escapeHtml(echeanceLabel)}</p>
      ${tache.created_at ? `<p><b>Créée le :</b> ${escapeHtml(formatDateFr(tache.created_at))}</p>` : ''}
    </div>
    ${
      tache.commentaire?.trim()
        ? `<div class="meta-resume"><b>Résumé :</b> ${escapeHtml(tache.commentaire)}</div>`
        : ''
    }
  </section>

  ${checklistHtml}
  ${markdownSectionHtml}
  ${piecesSectionHtml}
  ${fieldNotesFallbackHtml}
</body>
</html>`;
}

export async function printTacheDetail(params: {
  tache: Tache;
  markdownOverride?: string;
  pieces?: PieceJointe[];
  pieceUrls?: Record<number, string>;
  logoBase64?: string | null;
}): Promise<void> {
  const { tache, markdownOverride, pieces = [], pieceUrls = {}, logoBase64 } = params;
  const mdSource = markdownOverride ?? tache.contenu_md ?? '';

  const [resolvedMdImages, completedPieceUrls] = await Promise.all([
    resolveTacheMarkdownImages(mdSource),
    (async () => {
      const urls: Record<number, string> = { ...pieceUrls };
      const missingImages = pieces.filter(
        (p) => p.mime_type.startsWith('image/') && !urls[p.id]
      );
      await Promise.all(
        missingImages.map(async (p) => {
          try {
            urls[p.id] = await getSignedUrl('attachments', p.storage_path);
          } catch {
            // Ignorer les pièces jointes inaccessibles
          }
        })
      );
      return urls;
    })(),
  ]);

  const html = buildTacheDetailPrintHtml({
    tache,
    markdownOverride,
    resolvedMdImages,
    pieces,
    pieceUrls: completedPieceUrls,
    logoBase64,
  });

  printHtmlInIframe(html, 'ma-tache-print-frame');
}

export function buildTachesListPrintHtml(params: {
  taches: Tache[];
  title?: string;
  subtitle?: string;
  filtersSummary?: string[];
  hideChantierColumn?: boolean;
  logoBase64?: string | null;
}): string {
  const {
    taches,
    title = 'Liste des tâches',
    subtitle,
    filtersSummary = [],
    hideChantierColumn = false,
    logoBase64,
  } = params;

  const todayFr = formatTodayFr();
  const totalCount = taches.length;
  const retardCount = taches.filter((t) => t.en_retard).length;
  const enProgCount = taches.filter((t) => t.statut === 'En progression').length;
  const doneCount = taches.filter((t) => t.statut === 'Terminé').length;
  const todoCount = taches.filter(
    (t) => t.statut !== 'Terminé' && t.statut !== 'En progression'
  ).length;

  const metaRight = [
    `Édité le ${escapeHtml(todayFr)}`,
    `${totalCount} tâche${totalCount > 1 ? 's' : ''}`,
    subtitle ? escapeHtml(subtitle) : '',
  ]
    .filter(Boolean)
    .join('<br>');

  const colgroupHtml = hideChantierColumn
    ? `<colgroup>
        <col style="width: 6%">
        <col style="width: 58%">
        <col style="width: 12%">
        <col style="width: 12%">
        <col style="width: 12%">
      </colgroup>`
    : `<colgroup>
        <col style="width: 5%">
        <col style="width: 41%">
        <col style="width: 22%">
        <col style="width: 10%">
        <col style="width: 11%">
        <col style="width: 11%">
      </colgroup>`;

  const colSpan = hideChantierColumn ? 5 : 6;

  const rowsHtml =
    taches.length === 0
      ? `<tr><td colspan="${colSpan}" class="empty-cell">Aucune tâche à imprimer.</td></tr>`
      : taches
          .map((t) => {
            const isDone = t.statut === 'Terminé';
            const statutTone = getStatutTone(t.statut, t.en_retard);
            const prioriteTone = getPrioriteTone(t.priorite);
            const checklist = Array.isArray(t.checklist_json) ? t.checklist_json : [];
            const pendingChecklist = checklist.filter((c) => !c.done);
            const doneChecklistCount = checklist.length - pendingChecklist.length;

            const inlineBadges: string[] = [];
            if (t.priorite && t.priorite !== 'Normale') {
              inlineBadges.push(
                `<span class="badge badge-${prioriteTone}">${escapeHtml(t.priorite)}</span>`
              );
            }
            if (t.contenu_md?.trim()) {
              inlineBadges.push('<span class="badge badge-blue">Note</span>');
            }

            let checklistPreviewHtml = '';
            if (checklist.length > 0) {
              if (pendingChecklist.length > 0) {
                const visibleItems = pendingChecklist.slice(0, 4);
                const extraCount = pendingChecklist.length - visibleItems.length;
                checklistPreviewHtml = `<div class="sub-list">
                  ${visibleItems
                    .map(
                      (it) =>
                        `<div class="sub-item"><span class="chk">☐</span> ${escapeHtml(it.label)}</div>`
                    )
                    .join('')}
                  ${
                    extraCount > 0
                      ? `<div class="sub-more">+ ${extraCount} autre${extraCount > 1 ? 's' : ''}</div>`
                      : ''
                  }
                </div>`;
              } else {
                checklistPreviewHtml = `<div class="sub-summary">Sous-tâches ${doneChecklistCount}/${checklist.length}</div>`;
              }
            }

            const chantierCellHtml = hideChantierColumn
              ? ''
              : `<td>
                  ${t.chantier_numero ? `<span class="num-badge">${escapeHtml(t.chantier_numero)}</span> ` : ''}
                  ${
                    t.chantier_designation
                      ? `<span class="chantier-name">${escapeHtml(t.chantier_designation)}</span>`
                      : !t.chantier_numero
                        ? '<span class="muted">—</span>'
                        : ''
                  }
                </td>`;

            const echeanceHtml = t.date_limite
              ? `<div class="date-val">${escapeHtml(formatDateFr(t.date_limite))}</div>${
                  t.en_retard ? '<div class="retard-tag">RETARD</div>' : ''
                }`
              : '<span class="muted">—</span>';

            return `<tr class="${t.en_retard ? 'row-retard' : ''} ${isDone ? 'row-done' : ''}">
              <td class="chk-cell"><span class="chk ${isDone ? 'chk-done' : ''}">${isDone ? '☑' : '☐'}</span></td>
              <td>
                <div class="task-row-title">
                  <span class="${isDone ? 'done-title' : ''}">${escapeHtml(t.titre)}</span>
                  ${inlineBadges.join(' ')}
                </div>
                ${t.commentaire?.trim() ? `<div class="task-comment">${escapeHtml(t.commentaire)}</div>` : ''}
                ${checklistPreviewHtml}
              </td>
              ${chantierCellHtml}
              <td>${t.type ? `<span class="badge badge-neutral">${escapeHtml(t.type)}</span>` : '<span class="muted">—</span>'}</td>
              <td class="date-cell">${echeanceHtml}</td>
              <td><span class="badge badge-${statutTone}">${escapeHtml(t.statut)}</span></td>
            </tr>`;
          })
          .join('');

  const summaryItems: string[] = [
    `<span class="summary-chip"><strong>${totalCount}</strong> Total</span>`,
    ...(retardCount > 0
      ? [`<span class="summary-chip summary-chip-red"><strong>${retardCount}</strong> En retard</span>`]
      : []),
    `<span class="summary-chip"><strong>${enProgCount}</strong> En progression</span>`,
    `<span class="summary-chip"><strong>${todoCount}</strong> À faire / En attente</span>`,
    ...(doneCount > 0
      ? [`<span class="summary-chip"><strong>${doneCount}</strong> Terminée${doneCount > 1 ? 's' : ''}</span>`]
      : []),
  ];

  const filtersHtml =
    filtersSummary.length > 0
      ? `<div class="filters-line"><b>Filtres :</b> ${filtersSummary.map((f) => escapeHtml(f)).join(' · ')}</div>`
      : '';

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}${subtitle ? ` — ${escapeHtml(subtitle)}` : ''}</title>
<style>
  ${BASE_PRINT_CSS}
  .summary-bar {
    border: 0.6pt solid #111;
    background: #fafaf8;
    padding: 2.2mm 3mm;
    margin-bottom: 4mm;
    break-inside: avoid;
  }
  .summary-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 2mm;
    align-items: center;
  }
  .summary-chip {
    font-size: 8.5pt;
    padding: 0.5mm 2mm;
    border: 0.5pt solid #b4b5ad;
    background: #fff;
    border-radius: 2px;
  }
  .summary-chip-red {
    background: #fce8e6;
    color: #8c1d18;
    border-color: #d9938f;
  }
  .filters-line {
    margin-top: 1.8mm;
    padding-top: 1.5mm;
    border-top: 0.5pt dashed #cfd0c9;
    font-size: 8.2pt;
    color: #3b3d40;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 8.8pt;
  }
  th,
  td {
    border: 0.6pt solid #555;
    padding: 1.8mm 2mm;
    vertical-align: top;
    text-align: left;
  }
  th {
    font-size: 8pt;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    background: #f5f500;
    color: #111;
    border-color: #111;
  }
  .chk-cell {
    text-align: center;
    padding-top: 1.4mm;
  }
  .row-retard td {
    background: #fff8f7;
  }
  .row-retard td:first-child {
    border-left: 2.5pt solid #8c1d18;
  }
  .row-done {
    opacity: 0.72;
  }
  .task-row-title {
    font-weight: 700;
    line-height: 1.3;
  }
  .done-title {
    text-decoration: line-through;
  }
  .task-comment {
    margin-top: 0.8mm;
    font-size: 8pt;
    color: #3b3d40;
    white-space: pre-wrap;
  }
  .sub-list {
    margin-top: 1.2mm;
    padding-top: 1mm;
    border-top: 0.4pt dashed #cfd0c9;
    font-size: 7.9pt;
    color: #27292c;
  }
  .sub-item {
    margin: 0.4mm 0;
  }
  .sub-item .chk {
    font-size: 8.5pt;
  }
  .sub-more,
  .sub-summary {
    margin-top: 0.8mm;
    font-size: 7.6pt;
    color: #545651;
    font-style: italic;
  }
  .chantier-name {
    font-size: 8.2pt;
    color: #27292c;
  }
  .date-cell {
    font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 8pt;
    font-variant-numeric: tabular-nums;
  }
  .retard-tag {
    margin-top: 0.6mm;
    display: inline-block;
    font-family: 'Public Sans', system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
    font-size: 7pt;
    font-weight: 700;
    color: #8c1d18;
    background: #fce8e6;
    border: 0.5pt solid #d9938f;
    padding: 0.2mm 1.2mm;
  }
  .empty-cell {
    text-align: center;
    padding: 6mm;
    color: #545651;
  }
</style>
</head>
<body>
  ${renderPrintHeader(title, metaRight, logoBase64)}

  <section class="summary-bar">
    <div class="summary-chips">${summaryItems.join('')}</div>
    ${filtersHtml}
  </section>

  <table>
    ${colgroupHtml}
    <thead>
      <tr>
        <th class="chk-cell">☐</th>
        <th>Tâche</th>
        ${hideChantierColumn ? '' : '<th>Chantier</th>'}
        <th>Type</th>
        <th>Échéance</th>
        <th>Statut</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
</body>
</html>`;
}

export function printTachesList(params: {
  taches: Tache[];
  title?: string;
  subtitle?: string;
  filtersSummary?: string[];
  hideChantierColumn?: boolean;
  logoBase64?: string | null;
}): void {
  const html = buildTachesListPrintHtml(params);
  printHtmlInIframe(html, 'ma-taches-list-print-frame');
}
