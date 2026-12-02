import { formatPhoneFr, getDevisLineCustomNote, isDevisTextLine } from './domain';
import type { DeptChantier, DeptDevisLigne } from '../types';

const euroFmt = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
});

const qtyFmt = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 2,
});

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatEuroPrint(value: number | null | undefined): string {
  return euroFmt.format(Number(value) || 0);
}

function formatTodayFr(): string {
  return new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function computeLineUnitPrices(l: DeptDevisLigne): { puMa: number; puRoguet: number } {
  if (l.tarif_ma_remise > 0) {
    return {
      puMa: l.tarif_ma_remise,
      puRoguet: l.tarif_roguet_unitaire,
    };
  }
  const base = (Number(l.tarif_pour_coef) || 0) * (Number(l.coefficient) || 0);
  return {
    puMa: base * 0.97,
    puRoguet: base,
  };
}

function renderDevisRows(lignes: DeptDevisLigne[]): string {
  if (lignes.length === 0) {
    return '<tr><td colspan="5" class="empty-cell">Aucune ligne de devis.</td></tr>';
  }

  return lignes
    .map((l) => {
      if (isDevisTextLine(l)) {
        return `<tr class="text-row"><td colspan="5">${escapeHtml(l.nom)}</td></tr>`;
      }

      const bpuCol = l.numero_bpu
        ? `<span class="bpu-num">${escapeHtml(l.numero_bpu)}</span>`
        : '<span class="muted">Hors-BPU</span>';

      let descHtml = '';
      if (l.bpu_id && l.bpu_designation) {
        const customNote = getDevisLineCustomNote(l).trim();
        descHtml = `<div class="bpu-official">${escapeHtml(l.bpu_designation)}</div>${
          customNote ? `<div class="line-sub">${escapeHtml(customNote)}</div>` : ''
        }`;
      } else {
        descHtml = `<div class="bpu-official">${escapeHtml(l.nom)}</div>`;
      }

      const qte = Number(l.quantite) || 0;
      const qtyLabel = `${qtyFmt.format(qte)}${l.bpu_unite ? ` ${escapeHtml(l.bpu_unite)}` : ''}`;
      const { puMa, puRoguet } = computeLineUnitPrices(l);

      const puMaHtml = qte > 0 ? `<div class="pu-sub">PU ${escapeHtml(formatEuroPrint(puMa))}</div>` : '';
      const puRoguetHtml = qte > 0 ? `<div class="pu-sub">PU ${escapeHtml(formatEuroPrint(puRoguet))}</div>` : '';

      return `<tr>
        <td>${bpuCol}</td>
        <td>${descHtml}</td>
        <td class="num">${qtyLabel}</td>
        <td class="num"><strong>${escapeHtml(formatEuroPrint(l.total_ma))}</strong>${puMaHtml}</td>
        <td class="num"><strong>${escapeHtml(formatEuroPrint(l.total_roguet))}</strong>${puRoguetHtml}</td>
      </tr>`;
    })
    .join('');
}

export function buildDeptDevisPrintHtml(
  dossier: DeptChantier,
  logoBase64?: string | null
): string {
  const lignes = dossier.lignes || [];
  const todayFr = formatTodayFr();

  const logoHtml = logoBase64
    ? `<img class="devis-logo" src="data:image/png;base64,${logoBase64}" alt="Modern Alu">`
    : `<div class="logo-fallback">MODERN’ <span>ALU</span></div>`;

  const dossierMetaRows = [
    `<p><b>Objet :</b> ${escapeHtml(dossier.nom)}</p>`,
    dossier.marche_nom ? `<p><b>Marché :</b> ${escapeHtml(dossier.marche_nom)}</p>` : '',
    dossier.teinte ? `<p><b>Teinte :</b> ${escapeHtml(dossier.teinte)}</p>` : '',
    dossier.chantier_numero ? `<p><b>Réf. chantier :</b> ${escapeHtml(dossier.chantier_numero)}</p>` : '',
  ]
    .filter(Boolean)
    .join('');

  const batAddressParts = [
    dossier.batiment_adresse,
    [dossier.batiment_cp, dossier.commune_nom].filter(Boolean).join(' '),
  ]
    .filter((v) => Boolean(String(v || '').trim()))
    .map((v) => escapeHtml(v));

  const contactsHtml = (dossier.interlocuteurs || [])
    .map((c) => {
      const parts = [
        escapeHtml(c.nom_complet),
        c.fonction ? `<span class="muted">(${escapeHtml(c.fonction)})</span>` : '',
        c.telephone ? `— ${escapeHtml(formatPhoneFr(c.telephone))}` : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `<div class="contact-line">${parts}</div>`;
    })
    .join('');

  const batHtml = [
    dossier.batiment_nom ? `<p><b>${escapeHtml(dossier.batiment_nom)}</b></p>` : '<p class="muted">Bâtiment non renseigné</p>',
    batAddressParts.length ? `<p>${batAddressParts.join('<br>')}</p>` : '',
    contactsHtml ? `<div class="contacts-list">${contactsHtml}</div>` : '',
  ]
    .filter(Boolean)
    .join('');

  const hasOverrideDiff =
    (dossier.vente_ma_override !== null &&
      Math.abs(dossier.vente_ma_override - dossier.totaux.calcule_ma) > 0.05) ||
    (dossier.vente_roguet_override !== null &&
      Math.abs(dossier.vente_roguet_override - dossier.totaux.calcule_roguet) > 0.05);

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Devis Département — ${escapeHtml(dossier.nom)}</title>
<style>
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
    font: 9.5pt/1.4 Arial, Helvetica, sans-serif;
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
  .devis-logo {
    display: block;
    width: 26mm;
    height: auto;
  }
  .logo-fallback {
    display: inline-flex;
    align-items: center;
    gap: 2mm;
    font-size: 14pt;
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
    font-size: 9pt;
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
    font-size: 14pt;
    letter-spacing: 0.03em;
    text-transform: uppercase;
  }
  .title-banner-meta {
    font-size: 9pt;
    font-weight: 700;
    text-align: right;
  }
  .meta {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 5mm;
    margin-bottom: 5mm;
    border: 0.6pt solid #111;
    padding: 3mm 3.5mm;
  }
  .meta h2 {
    font-size: 9.5pt;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    margin: 0 0 1.8mm;
    border-bottom: 0.5pt solid #ccc;
    padding-bottom: 1mm;
  }
  .meta p {
    margin: 0 0 1.3mm;
  }
  .contacts-list {
    margin-top: 1.5mm;
    padding-top: 1.5mm;
    border-top: 0.5pt dashed #ccc;
    font-size: 8.5pt;
  }
  .contact-line {
    margin-bottom: 0.8mm;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 9pt;
  }
  thead {
    display: table-header-group;
  }
  tr {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  th,
  td {
    border: 0.6pt solid #555;
    vertical-align: top;
    padding: 2mm 2mm;
    text-align: left;
  }
  th {
    font-size: 8.5pt;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    background: #f5f500;
    color: #111;
    border-color: #111;
  }
  th.num,
  td.num {
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .bpu-num {
    font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-weight: 700;
    font-size: 8.5pt;
    white-space: nowrap;
  }
  .bpu-official {
    white-space: pre-wrap;
    line-height: 1.35;
  }
  .line-sub {
    margin-top: 1.2mm;
    padding-top: 1mm;
    border-top: 0.4pt dashed #bbb;
    font-size: 8.3pt;
    color: #333;
    white-space: pre-wrap;
  }
  .pu-sub {
    font-size: 7.8pt;
    color: #555;
    margin-top: 0.6mm;
  }
  .text-row td {
    background: #f3f4f6;
    font-weight: 600;
    white-space: pre-wrap;
    line-height: 1.38;
    border-top: 0.8pt solid #444;
    border-bottom: 0.8pt solid #444;
  }
  .muted {
    color: #666;
    font-style: italic;
  }
  .empty-cell {
    text-align: center;
    padding: 6mm;
    color: #666;
  }
  .totals-wrap {
    break-inside: avoid;
    page-break-inside: avoid;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    margin-top: 5mm;
  }
  .totals-box {
    width: 82mm;
    border: 0.8pt solid #111;
    border-collapse: collapse;
  }
  .totals-box td {
    border: 0.6pt solid #555;
    padding: 2mm 3mm;
    font-size: 9.5pt;
  }
  .totals-box td.val {
    text-align: right;
    font-variant-numeric: tabular-nums;
    font-weight: 700;
    white-space: nowrap;
  }
  .totals-box tr.highlight td {
    background: #f5f500;
    font-weight: 700;
    font-size: 10.5pt;
    border-color: #111;
  }
  .override-note {
    margin-top: 1.5mm;
    font-size: 8pt;
    color: #555;
    font-style: italic;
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
</style>
</head>
<body>
  <header>
    ${logoHtml}
    <div class="company-address">
      <strong>MODERN’ ALU</strong><br>
      125 Rue des Laquets<br>
      74800 ST PIERRE EN FAUCIGNY<br>
      Tél : 04.50.03.72.53<br>
      secretariat@modern-alu.com
    </div>
    <div class="title-banner">
      <h1>Devis Département</h1>
      <div class="title-banner-meta">
        Édité le ${escapeHtml(todayFr)}${dossier.marche_nom ? `<br>${escapeHtml(dossier.marche_nom)}` : ''}
      </div>
    </div>
  </header>

  <section class="meta">
    <div>
      <h2>Dossier</h2>
      ${dossierMetaRows}
    </div>
    <div>
      <h2>Bâtiment &amp; Contacts</h2>
      ${batHtml}
    </div>
  </section>

  <table>
    <colgroup>
      <col style="width: 15%">
      <col style="width: 43%">
      <col style="width: 10%">
      <col style="width: 16%">
      <col style="width: 16%">
    </colgroup>
    <thead>
      <tr>
        <th>N° BPU</th>
        <th>Désignation</th>
        <th class="num">Qté</th>
        <th class="num">Tarif MA (-3 %) HT</th>
        <th class="num">Tarif Roguet HT</th>
      </tr>
    </thead>
    <tbody>
      ${renderDevisRows(lignes)}
    </tbody>
  </table>

  <div class="totals-wrap">
    <table class="totals-box">
      <tbody>
        <tr>
          <td>Total HT Modern’Alu (-3 %)</td>
          <td class="val">${escapeHtml(formatEuroPrint(dossier.totaux.vente_ma))}</td>
        </tr>
        <tr class="highlight">
          <td>Total HT Roguet</td>
          <td class="val">${escapeHtml(formatEuroPrint(dossier.totaux.vente_roguet))}</td>
        </tr>
      </tbody>
    </table>
    ${hasOverrideDiff ? '<div class="override-note">* Montant historique figé appliqué.</div>' : ''}
  </div>
</body>
</html>`;
}

export function printDeptDevis(
  dossier: DeptChantier,
  logoBase64?: string | null
): void {
  const html = buildDeptDevisPrintHtml(dossier, logoBase64);
  document.querySelector('.ma-dept-print-frame')?.remove();
  const frame = document.createElement('iframe');
  frame.className = 'ma-dept-print-frame';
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

  const img = doc.querySelector('img');
  if (img && !img.complete) {
    img.addEventListener('load', () => setTimeout(triggerPrint, 40), { once: true });
    img.addEventListener('error', () => setTimeout(triggerPrint, 40), { once: true });
  }
  setTimeout(triggerPrint, 180);
}
