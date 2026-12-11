import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { Download, FileUp, Printer, Save, Trash2, Upload, X } from 'lucide-react';
import { downloadBcAssets, saveCommandeFromBon } from '../api/client';
import { useToast } from './ToastProvider';
import type { Chantier, Commande, OrderAssets } from '../types';

export interface BonLine {
  qty: string;
  width: string;
  height: string;
  description: string;
  rep: string;
  group: 'profils' | 'accessoires';
  ref: string;
  color: string;
}

export interface BonState {
  version: 1;
  model: string;
  lineKind: 'alu' | 'glass';
  reference: string;
  date: string;
  deadline: string;
  contact: string;
  supplier: string;
  signed: boolean;
  freeText: string;
  lines: BonLine[];
}

const DEFAULT_NAME = 'Jean-Philippe DUHERON';
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const emptyLine = (): BonLine => ({
  qty: '',
  width: '',
  height: '',
  description: '',
  rep: '',
  group: 'profils',
  ref: '',
  color: '',
});
const freshBon = (reference = '', contact = DEFAULT_NAME): BonState => ({
  version: 1,
  model: 'vitrages',
  lineKind: 'glass',
  reference,
  date: todayStr(),
  deadline: '',
  contact,
  supplier: '',
  signed: true,
  freeText: '',
  lines: [emptyLine()],
});

const escapeHTML = (value: string) =>
  String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch));

interface BonDeCommandeModalProps {
  open: boolean;
  onClose: () => void;
  chantiers: Chantier[];
  fournisseurs?: string[];
  initialChantierId?: number | null;
  editingCommande?: Commande | null;
  defaultContact?: string;
  onSaved: (cmd: Commande) => void;
}

export function BonDeCommandeModal({
  open,
  onClose,
  chantiers,
  fournisseurs,
  initialChantierId,
  editingCommande,
  defaultContact,
  onSaved,
}: BonDeCommandeModalProps) {
  const { notify } = useToast();
  const [assets, setAssets] = useState<OrderAssets | null>(null);
  const [assetsError, setAssetsError] = useState('');
  const [images, setImages] = useState<{ signature?: HTMLImageElement; stamp?: HTMLImageElement }>({});
  const [bon, setBon] = useState<BonState>(() => freshBon('', defaultContact || DEFAULT_NAME));
  const [chantierId, setChantierId] = useState<string>('');
  const [destination, setDestination] = useState<string>('Fab');
  const [dateLivraison, setDateLivraison] = useState<string>('');
  const [articleResume, setArticleResume] = useState<string>('');
  const [mobilePane, setMobilePane] = useState<'form' | 'preview'>('form');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const jsonInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    downloadBcAssets()
      .then(async (A) => {
        if (cancelled) return;
        const loadImg = (b64: string) =>
          new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Image signature/tampon illisible'));
            img.src = 'data:image/png;base64,' + b64;
          });
        const [sig, stp] = await Promise.all([loadImg(A.signature), loadImg(A.stamp)]);
        if (!cancelled) {
          setAssets(A);
          setImages({ signature: sig, stamp: stp });
          setAssetsError('');
        }
      })
      .catch((e) => {
        if (!cancelled) setAssetsError(e.message || 'Modèles Bon de Commande indisponibles');
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setMobilePane('form');
    const contactName = defaultContact || DEFAULT_NAME;
    if (editingCommande) {
      setChantierId(editingCommande.chantier_id ? String(editingCommande.chantier_id) : '');
      setDestination(editingCommande.destination || 'Fab');
      setDateLivraison(editingCommande.date_livraison || '');
      setArticleResume(editingCommande.article || '');
      if (editingCommande.bon_json) {
        try {
          const parsed =
            typeof editingCommande.bon_json === 'string'
              ? JSON.parse(editingCommande.bon_json)
              : editingCommande.bon_json;
          setBon({ ...freshBon('', contactName), ...parsed });
          return;
        } catch {
          // fallback
        }
      }
      const ch = chantiers.find((c) => c.id === editingCommande.chantier_id);
      const ref = ch ? `${ch.numero ? ch.numero + ' - ' : ''}${ch.designation}` : editingCommande.nom_complet;
      const b = freshBon(ref, contactName);
      const fLow = (editingCommande.fournisseur || '').toLowerCase();
      if (fLow.includes('installux')) {
        b.model = 'alu';
        b.lineKind = 'alu';
      } else if (fLow.includes('calori')) b.model = 'calorifloat';
      else if (fLow.includes('sovedys')) b.model = 'sovedys';
      else if (fLow === 'vit') b.model = 'vit';
      else if (editingCommande.fournisseur) {
        b.model = 'divers';
        b.supplier = editingCommande.fournisseur;
        b.freeText = editingCommande.article;
      }
      b.deadline = editingCommande.delai_texte || '';
      setBon(b);
    } else {
      const ch = chantiers.find((c) => c.id === initialChantierId);
      setChantierId(initialChantierId ? String(initialChantierId) : '');
      setDestination('Fab');
      setDateLivraison('');
      setArticleResume('');
      setBon(freshBon(ch ? `${ch.numero ? ch.numero + ' - ' : ''}${ch.designation}` : '', contactName));
    }
  }, [open, editingCommande, initialChantierId, chantiers, defaultContact]);

  const currentModel = useMemo(() => {
    const models = assets?.models || [];
    return models.find((m) => m.id === bon.model) || { id: bon.model, label: bon.model, kind: bon.lineKind, pdf: '', image: '' };
  }, [bon.model, bon.lineKind, assets]);

  const previewHtml = useMemo(() => {
    if (!assets) return '';
    const m = currentModel;
    const alu = m.kind === 'alu';
    const supplier =
      ({ alu: 'Installux', calorifloat: 'Calorifloat', sovedys: 'Sovedys', vit: 'VIT' } as Record<string, string>)[
        m.id
      ] || bon.supplier;
    const cols: [keyof BonLine, string][] = alu
      ? [
          ['group', 'Type'],
          ['ref', 'Référence'],
          ['color', 'Teinte'],
          ['qty', 'Qté'],
        ]
      : [
          ['qty', 'Qté'],
          ['width', 'Largeur (mm)'],
          ['height', 'Hauteur (mm)'],
          ['description', 'Désignation / composition'],
          ['rep', 'Repère'],
        ];
    const rows = bon.lines.filter((r) => cols.some(([k]) => k !== 'group' && String(r[k] || '').trim()));
    const articles =
      m.kind === 'divers'
        ? `<div class="details">${escapeHTML(bon.freeText || 'Détail de la commande à compléter.')}</div>`
        : `<table><colgroup>${cols
            .map(([k]) => `<col style="width:${k === 'description' || k === 'ref' ? '44%' : k === 'qty' ? '9%' : 'auto'}">`)
            .join('')}</colgroup><thead><tr>${cols
            .map(([, label]) => `<th>${escapeHTML(label)}</th>`)
            .join('')}</tr></thead><tbody>${
            rows.length
              ? rows
                  .map(
                    (r) =>
                      `<tr>${cols
                        .map(
                          ([k]) =>
                            `<td>${escapeHTML(
                              k === 'group' ? (r[k] === 'accessoires' ? 'Accessoires' : 'Profils') : String(r[k] || '')
                            )}</td>`
                        )
                        .join('')}</tr>`
                  )
                  .join('')
              : `<tr><td colspan="${cols.length}">Articles à compléter.</td></tr>`
          }</tbody></table>`;

    const sigSrc = images.signature?.src || '';
    const stampSrc = images.stamp?.src || '';
    return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>
      @page{size:A4 portrait;margin:14mm}*{box-sizing:border-box}body{margin:0;color:#111;background:#fff;font:11.5pt/1.42 Arial,sans-serif;overflow-wrap:anywhere}
      header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:4mm;border-bottom:1.5pt solid #111;padding-bottom:5mm;margin-bottom:7mm}
      .order-logo{display:block;width:24mm;height:auto}.company-address{margin-left:auto;text-align:right;font-size:9.5pt;line-height:1.38}
      header h1{flex-basis:100%;background:#f5f500;color:#111;padding:2.2mm 4mm;font-size:18pt;margin:0;border:0.6pt solid #111}
      h2{font-size:12pt;margin:0 0 2.5mm}p{margin:0 0 2.5mm}
      .meta{display:grid;grid-template-columns:1fr 1fr;gap:5mm;margin-bottom:6mm;border:0.6pt solid #111;padding:3.5mm}
      .supplier,.details{white-space:pre-wrap}
      .reference{border-bottom:1pt solid #111;padding:0 0 3.5mm;margin-bottom:5mm}
      table{width:100%;border-collapse:collapse;table-layout:fixed;font:inherit}
      th,td{border:0.6pt solid #555;text-align:left;vertical-align:top;padding:2.5mm 2mm;white-space:pre-wrap}
      th{font-size:10pt;background:#f5f500;color:#111;border-color:#111}thead{display:table-header-group}tr{break-inside:avoid}
      footer{break-inside:avoid;margin-top:9mm;border-top:1pt solid #111;padding-top:4.5mm}
      .signatures{display:flex;align-items:center;justify-content:space-between;gap:10mm}
      .signature{width:42mm;height:auto}.stamp{width:60mm;height:auto}
      @media screen{body{padding:10mm}}@media print{body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
    </style></head><body>
      <header>
        <img class="order-logo" src="data:image/png;base64,${assets.logo}" alt="Modern Alu">
        <div class="company-address">125 Rue des Laquets<br>74800 ST PIERRE EN FAUCIGNY<br>Tél : 04.50.03.72.53<br>secretariat@modern-alu.com</div>
        <h1>Bon de commande</h1>
      </header>
      <section class="meta">
        <div><h2>Commande ${escapeHTML(m.label)}</h2>
          <p><b>Date :</b> ${escapeHTML((bon.date || '').split('-').reverse().join('/'))}</p>
          <p><b>Délai souhaité :</b> ${escapeHTML(bon.deadline || 'Non précisé')}</p>
          <p><b>Correspondant :</b> ${escapeHTML(bon.contact)}</p>
        </div>
        <div><h2>Fournisseur</h2><div class="supplier">${escapeHTML(supplier || 'À compléter')}</div></div>
      </section>
      <p class="reference"><b>Référence chantier / commande :</b><br>${escapeHTML(bon.reference || 'Non précisée')}</p>
      ${articles}
      <footer><p>${escapeHTML(bon.contact || DEFAULT_NAME)}</p>${
      bon.signed && sigSrc && stampSrc
        ? `<div class="signatures"><img class="signature" alt="Signature" src="${sigSrc}"><img class="stamp" alt="Tampon Modern Alu" src="${stampSrc}"></div>`
        : ''
    }</footer>
    </body></html>`;
  }, [bon, currentModel, assets, images]);

  if (!open) return null;

  const handleModelChange = (nextId: string) => {
    const next = assets?.models.find((m) => m.id === nextId);
    if (!next) return;
    if (next.kind !== 'divers' && next.kind !== bon.lineKind) {
      const nextKind: 'alu' | 'glass' = next.kind;
      const hasContent = bon.lines.some((r) => Object.entries(r).some(([k, v]) => k !== 'group' && String(v).trim()));
      if (hasContent && !confirm('Changer entre Aluminium et Vitrages effacera les lignes saisies. Continuer ?')) return;
      setBon((prev) => ({ ...prev, model: next.id, lineKind: nextKind, lines: [emptyLine()] }));
    } else {
      setBon((prev) => ({ ...prev, model: next.id }));
    }
  };

  const handleChantierPick = (val: string) => {
    setChantierId(val);
    const ch = chantiers.find((c) => String(c.id) === val);
    if (ch && !bon.reference.trim()) {
      setBon((prev) => ({
        ...prev,
        reference: `${ch.numero ? ch.numero + ' - ' : ''}${ch.designation}`,
      }));
    }
  };

  const printHtml = () => {
    if (!previewHtml) return;
    document.querySelector('.ma-bc-print-frame')?.remove();
    const frame = document.createElement('iframe');
    frame.className = 'ma-bc-print-frame';
    frame.style.cssText = 'position:fixed;bottom:0;right:0;width:1px;height:1px;border:0;pointer-events:none';
    document.body.append(frame);
    const doc = frame.contentDocument;
    if (!doc) return;
    doc.open();
    doc.write(previewHtml);
    doc.close();
    frame.contentWindow?.focus();
    setTimeout(() => {
      frame.contentWindow?.print();
    }, 120);
  };

  const handleSaveToSuivi = async (alsoPrint: boolean) => {
    setSaving(true);
    setErrorMsg('');
    try {
      const saved = await saveCommandeFromBon({
        commande_id: editingCommande?.id || undefined,
        chantier_id: chantierId ? Number(chantierId) : null,
        destination,
        date_livraison: dateLivraison || null,
        article: articleResume.trim() || undefined,
        bon,
      });
      onSaved(saved);
      notify('Bon enregistré dans le suivi de chantier');
      if (alsoPrint) printHtml();
    } catch (e: any) {
      setErrorMsg(e.message || 'Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  };

  const exportLegacyPdf = async () => {
    setErrorMsg('');
    try {
      if (!assets) throw new Error('Modèles PDF non chargés');
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const model = assets.models.find((m) => m.id === bon.model);
      if (!model) throw new Error('Modèle PDF introuvable');
      const [template] = await doc.embedPdf(Uint8Array.from(atob(model.pdf), (c) => c.charCodeAt(0)), [0]);
      const png: Record<string, any> = {};
      if (bon.signed) {
        png.signature = await doc.embedPng('data:image/png;base64,' + assets.signature);
        png.stamp = await doc.embedPng('data:image/png;base64,' + assets.stamp);
      }
      const normalize = (t: string) => String(t).replace(/\t/g, '    ').replace(/\r/g, '').replace(/\u202f|\u00a0/g, ' ');
      const width = (t: string, s: number) => font.widthOfTextAtSize(t, s);
      const wrap = (text: string, maxW: number, size = 9) => {
        const res: string[] = [];
        for (const para of normalize(text).split('\n')) {
          if (!para.trim()) {
            res.push('');
            continue;
          }
          let cur = '';
          for (const w of para.trim().split(/\s+/)) {
            if (width(cur ? cur + ' ' + w : w, size) <= maxW) {
              cur += (cur ? ' ' : '') + w;
              continue;
            }
            if (cur) {
              res.push(cur);
              cur = '';
            }
            for (const ch of w) {
              if (width(cur + ch, size) > maxW && cur) {
                res.push(cur);
                cur = '';
              }
              cur += ch;
            }
          }
          res.push(cur);
        }
        return res;
      };
      const alu = model.kind === 'alu';
      const divers = model.kind === 'divers';
      const [year, month, day] = (bon.date || todayStr()).split('-');
      const head: { text: string; x: number; y: number; size: number }[] = [];
      const addHead = (val: string, x: number, y: number, w: number, size = 9) => {
        let s = size;
        const txt = normalize(val).replace(/\n/g, ' ');
        while (s > 6 && width(txt, s) > w) s -= 0.25;
        head.push({ text: txt, x, y, size: s });
      };
      addHead(`${day}/${month}/${year}`, divers ? 195 : 190, divers ? 143 : 139, alu ? 60 : 67, 8);
      addHead(bon.deadline, divers ? 153 : 147, divers ? 166 : 162, alu ? 102 : 110);
      addHead(bon.contact, divers ? 67 : 59, divers ? 211 : 207, alu ? 191 : 200);
      addHead(bon.reference, divers ? 137 : 130, divers ? 236 : alu ? 232 : 234, divers ? 400 : 410, 10);
      if (['divers', 'vitrages'].includes(model.id)) {
        wrap(bon.supplier, 250, 10)
          .slice(0, 4)
          .forEach((v, i) => addHead(v, 280, 171 + i * 12, 250, 10));
      }

      const pages: { text: string; x: number; y: number; size: number }[][] = [];
      if (divers) {
        const rows = wrap(bon.freeText, 480, 10);
        for (let i = 0; i < rows.length; i += 30) {
          pages.push(rows.slice(i, i + 30).map((text, j) => ({ text, x: 62, y: 271 + j * 18.05, size: 10 })));
        }
      } else {
        const capacity = alu ? 26 : 27;
        const groups = alu ? (['profils', 'accessoires'] as const) : (['all'] as const);
        for (const group of groups) {
          let page = 0;
          let slot = 0;
          const rows = bon.lines.filter(
            (r) =>
              (!alu || r.group === group) &&
              (alu ? [r.ref, r.color, r.qty] : [r.qty, r.width, r.height, r.description, r.rep]).some((v) =>
                String(v || '').trim()
              )
          );
          for (const r of rows) {
            const off = group === 'accessoires' ? 251 : 0;
            const cells: [string, number, number][] = alu
              ? [
                  [r.ref, 42 + off, 111],
                  [r.color, 161 + off, 69],
                  [r.qty, 237 + off, 43],
                ]
              : [
                  [r.qty, 42, 51],
                  [r.width, 102, 51],
                  [r.height, 161, 51],
                  [r.description, 221, 292],
                  [r.rep, 522, 31],
                ];
            const wrapped = cells.map(([val, x, w]) => ({ x, lines: wrap(val, w, 9) }));
            const h = Math.max(...wrapped.map((c) => c.lines.length));
            if (slot + h > capacity) {
              page++;
              slot = 0;
            }
            pages[page] ||= [];
            for (const c of wrapped) {
              c.lines.forEach((text, j) =>
                pages[page].push({ text, x: c.x, y: alu ? 317 + (slot + j) * 19.28 : 290 + (slot + j) * 20, size: 9 })
              );
            }
            slot += h;
          }
        }
      }
      if (!pages.length) pages.push([]);

      pages.forEach((rows, idx) => {
        const page = doc.addPage([595.5, 842]);
        page.drawPage(template, { x: 35.7, y: 842 - 841.68 * 0.88, width: 595.2 * 0.88, height: 841.68 * 0.88 });
        const drawText = (v: string, x: number, y: number, s: number) => page.drawText(v, { x, y: 842 - y, size: s, font });
        [...head, ...rows]
          .map((c) => ({ ...c, x: 35.7 + c.x * 0.88, y: c.y * 0.88, size: c.size * 0.88 }))
          .forEach((c) => drawText(c.text, c.x, c.y, c.size));
        drawText(bon.contact || DEFAULT_NAME, 60, 765, 10);
        if (bon.signed && images.signature) {
          const sigH = (120 * images.signature.naturalHeight) / images.signature.naturalWidth;
          page.drawImage(png.signature, { x: 65, y: 842 - 783 - sigH, width: 120, height: sigH });
          page.drawImage(png.stamp, { x: 300, y: 842 - 746 - 86.15, width: 210, height: 86.15 });
        }
        drawText(`Page ${idx + 1} / ${pages.length}`, 510, 837, 7);
      });

      const pdfBytes = await doc.save();
      const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const refSlug = bon.reference.trim().replace(/[^a-zA-Z0-9à-ÿ_-]/g, '_').slice(0, 60);
      a.download = `Commande_${bon.model}_${bon.date}${refSlug ? '_' + refSlug : ''}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e: any) {
      setErrorMsg(e.message || 'Impossible de générer le PDF');
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || parsed.version !== 1) throw new Error('Fichier JSON non reconnu');
      setBon({ ...freshBon('', defaultContact || DEFAULT_NAME), ...parsed });
      notify(`Sauvegarde ${file.name} chargée`, 'info');
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      e.target.value = '';
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(bon, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Commande_${bon.model}_${bon.date}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };

  const models = assets?.models || [];
  const customSupplier = ['divers', 'vitrages'].includes(bon.model);
  const alu = currentModel.kind === 'alu';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Éditeur de bon de commande">
        <div className="modal-head" style={{ flexWrap: 'wrap' }}>
          <div className="flex-row" style={{ flexWrap: 'wrap' }}>
            <h2>{editingCommande ? `Bon — ${editingCommande.article}` : 'Nouveau bon de commande Modern Alu'}</h2>
            {errorMsg && <span className="badge red">{errorMsg}</span>}
          </div>
          <div className="flex-row" style={{ flexWrap: 'wrap' }}>
            <div className="tabs bc-mobile-tabs">
              <button
                type="button"
                className={`tab-btn ${mobilePane === 'form' ? 'active' : ''}`}
                onClick={() => setMobilePane('form')}
              >
                Formulaire
              </button>
              <button
                type="button"
                className={`tab-btn ${mobilePane === 'preview' ? 'active' : ''}`}
                onClick={() => setMobilePane('preview')}
              >
                Aperçu A4
              </button>
            </div>
            <input ref={jsonInputRef} type="file" accept=".json,application/json" hidden onChange={handleImportJson} />
            <button type="button" className="btn btn-sm" onClick={() => jsonInputRef.current?.click()}>
              <Upload size={14} /> JSON
            </button>
            <button type="button" className="btn btn-sm" onClick={exportJson}>
              <FileUp size={14} /> Exporter
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
              <X size={18} />
            </button>
          </div>
        </div>

        {assetsError ? (
          <div className="modal-body">
            <div className="empty-state">
              <p><strong>{assetsError}</strong></p>
              <p>Vérifiez le bucket privé Supabase Storage <code>bc-assets</code>.</p>
            </div>
          </div>
        ) : !assets ? (
          <div className="modal-body"><div className="empty-state">Chargement des modèles Modern Alu depuis Supabase…</div></div>
        ) : (
          <div className="bc-grid">
            <div className={`bc-form-pane ${mobilePane === 'preview' ? 'bc-hidden-mobile' : ''}`}>
              <div className="panel" style={{ padding: 12, background: 'var(--surface-alt)' }}>
                <div className="field-label" style={{ marginBottom: 8, color: 'var(--ink)' }}>
                  Liaison avec le suivi de chantier
                </div>
                <div className="grid-3">
                  <label className="field">
                    <span className="field-label">Chantier</span>
                    <select className="select" value={chantierId} onChange={(e) => handleChantierPick(e.target.value)}>
                      <option value="">— Aucun / Libre —</option>
                      {chantiers.map((c) => (
                        <option key={c.id} value={c.id}>{c.numero ? `${c.numero} · ` : ''}{c.designation}</option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">Pour :</span>
                    <select className="select" value={destination} onChange={(e) => setDestination(e.target.value)}>
                      <option value="Fab">Fab</option>
                      <option value="Pose">Pose</option>
                      <option value="Fourniture Seul">Fourniture Seul</option>
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">Date livraison / départ</span>
                    <input className="input" type="date" value={dateLivraison} onChange={(e) => setDateLivraison(e.target.value)} />
                  </label>
                </div>
                <label className="field" style={{ marginTop: 8 }}>
                  <span className="field-label">Intitulé court dans le suivi (optionnel)</span>
                  <input
                    className="input"
                    placeholder="Ex. : Alu, Vitrages façade Sud, BSO…"
                    value={articleResume}
                    onChange={(e) => setArticleResume(e.target.value)}
                  />
                </label>
              </div>

              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Modèle de bon</span>
                  <select className="select" value={bon.model} onChange={(e) => handleModelChange(e.target.value)}>
                    {models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Date de commande</span>
                  <input className="input" type="date" value={bon.date} onChange={(e) => setBon({ ...bon, date: e.target.value })} />
                </label>
              </div>

              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Référence chantier / commande</span>
                  <input className="input" maxLength={100} value={bon.reference} onChange={(e) => setBon({ ...bon, reference: e.target.value })} />
                </label>
                <label className="field">
                  <span className="field-label">Délai souhaité</span>
                  <input className="input" maxLength={55} placeholder="Ex. : Semaine 49" value={bon.deadline} onChange={(e) => setBon({ ...bon, deadline: e.target.value })} />
                </label>
              </div>

              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Votre correspondant</span>
                  <input className="input" maxLength={60} value={bon.contact} onChange={(e) => setBon({ ...bon, contact: e.target.value })} />
                </label>
                {customSupplier ? (
                  <div className="field">
                    <div className="flex-between" style={{ gap: 6 }}>
                      <span className="field-label">Fournisseur et adresse</span>
                      {fournisseurs && fournisseurs.length > 0 && (
                        <select
                          className="select"
                          aria-label="Pré-remplir un fournisseur"
                          style={{ width: 'auto', minHeight: 24, padding: '1px 6px', fontSize: 12 }}
                          value=""
                          onChange={(e) => {
                            const picked = e.target.value;
                            if (!picked) return;
                            const rest = bon.supplier.split('\n').slice(1);
                            setBon({
                              ...bon,
                              supplier: rest.length > 0 ? [picked, ...rest].join('\n') : picked,
                            });
                          }}
                        >
                          <option value="">Pré-remplir…</option>
                          {fournisseurs.map((f) => (
                            <option key={f} value={f}>{f}</option>
                          ))}
                        </select>
                      )}
                    </div>
                    <textarea className="textarea" rows={2} value={bon.supplier} onChange={(e) => setBon({ ...bon, supplier: e.target.value })} />
                  </div>
                ) : (
                  <div className="field">
                    <span className="field-label">Fournisseur fixe</span>
                    <div className="input" style={{ background: 'var(--bg)' }}>
                      {({ alu: 'Installux', calorifloat: 'Calorifloat', sovedys: 'Sovedys', vit: 'VIT' } as Record<string, string>)[bon.model]}
                    </div>
                  </div>
                )}
              </div>

              {currentModel.kind === 'divers' ? (
                <label className="field">
                  <span className="field-label">Détail de la commande</span>
                  <textarea className="textarea" rows={8} value={bon.freeText} onChange={(e) => setBon({ ...bon, freeText: e.target.value })} />
                </label>
              ) : (
                <div>
                  <div className="flex-between" style={{ marginBottom: 8 }}>
                    <span className="field-label">Articles ({bon.lines.length})</span>
                    <button type="button" className="btn btn-sm" onClick={() => setBon({ ...bon, lines: [...bon.lines, emptyLine()] })}>
                      + Ajouter une ligne
                    </button>
                  </div>
                  <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 6 }}>
                    <table className="data-table">
                      <thead>
                        {alu ? (
                          <tr><th>Type</th><th>Référence</th><th>Teinte</th><th>Qté</th><th></th></tr>
                        ) : (
                          <tr><th>Qté</th><th>Larg. mm</th><th>Haut. mm</th><th>Désignation / composition</th><th>Rep.</th><th></th></tr>
                        )}
                      </thead>
                      <tbody>
                        {bon.lines.map((row, idx) => (
                          <tr key={idx}>
                            {alu ? (
                              <>
                                <td>
                                  <select
                                    className="select"
                                    style={{ minHeight: 30, padding: '3px 6px' }}
                                    value={row.group}
                                    onChange={(e) => {
                                      const lines = [...bon.lines];
                                      lines[idx] = { ...row, group: e.target.value as 'profils' | 'accessoires' };
                                      setBon({ ...bon, lines });
                                    }}
                                  >
                                    <option value="profils">Profils</option>
                                    <option value="accessoires">Accessoires</option>
                                  </select>
                                </td>
                                <td>
                                  <input
                                    className="input"
                                    style={{ minHeight: 30, padding: '3px 6px' }}
                                    value={row.ref}
                                    onChange={(e) => {
                                      const lines = [...bon.lines];
                                      lines[idx] = { ...row, ref: e.target.value };
                                      setBon({ ...bon, lines });
                                    }}
                                  />
                                </td>
                                <td>
                                  <input
                                    className="input"
                                    style={{ minHeight: 30, padding: '3px 6px' }}
                                    value={row.color}
                                    onChange={(e) => {
                                      const lines = [...bon.lines];
                                      lines[idx] = { ...row, color: e.target.value };
                                      setBon({ ...bon, lines });
                                    }}
                                  />
                                </td>
                                <td style={{ width: 70 }}>
                                  <input
                                    className="input"
                                    style={{ minHeight: 30, padding: '3px 6px' }}
                                    value={row.qty}
                                    onChange={(e) => {
                                      const lines = [...bon.lines];
                                      lines[idx] = { ...row, qty: e.target.value };
                                      setBon({ ...bon, lines });
                                    }}
                                  />
                                </td>
                              </>
                            ) : (
                              <>
                                <td style={{ width: 62 }}>
                                  <input
                                    className="input"
                                    style={{ minHeight: 30, padding: '3px 6px' }}
                                    value={row.qty}
                                    onChange={(e) => {
                                      const lines = [...bon.lines];
                                      lines[idx] = { ...row, qty: e.target.value };
                                      setBon({ ...bon, lines });
                                    }}
                                  />
                                </td>
                                <td style={{ width: 76 }}>
                                  <input
                                    className="input"
                                    style={{ minHeight: 30, padding: '3px 6px' }}
                                    value={row.width}
                                    onChange={(e) => {
                                      const lines = [...bon.lines];
                                      lines[idx] = { ...row, width: e.target.value };
                                      setBon({ ...bon, lines });
                                    }}
                                  />
                                </td>
                                <td style={{ width: 76 }}>
                                  <input
                                    className="input"
                                    style={{ minHeight: 30, padding: '3px 6px' }}
                                    value={row.height}
                                    onChange={(e) => {
                                      const lines = [...bon.lines];
                                      lines[idx] = { ...row, height: e.target.value };
                                      setBon({ ...bon, lines });
                                    }}
                                  />
                                </td>
                                <td>
                                  <input
                                    className="input"
                                    style={{ minHeight: 30, padding: '3px 6px' }}
                                    value={row.description}
                                    onChange={(e) => {
                                      const lines = [...bon.lines];
                                      lines[idx] = { ...row, description: e.target.value };
                                      setBon({ ...bon, lines });
                                    }}
                                  />
                                </td>
                                <td style={{ width: 58 }}>
                                  <input
                                    className="input"
                                    style={{ minHeight: 30, padding: '3px 6px' }}
                                    value={row.rep}
                                    onChange={(e) => {
                                      const lines = [...bon.lines];
                                      lines[idx] = { ...row, rep: e.target.value };
                                      setBon({ ...bon, lines });
                                    }}
                                  />
                                </td>
                              </>
                            )}
                            <td style={{ width: 34 }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                aria-label="Supprimer la ligne"
                                onClick={() => {
                                  const next = bon.lines.filter((_, i) => i !== idx);
                                  setBon({ ...bon, lines: next.length ? next : [emptyLine()] });
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <label className="flex-row text-sm" style={{ cursor: 'pointer' }}>
                <input type="checkbox" checked={bon.signed} onChange={(e) => setBon({ ...bon, signed: e.target.checked })} />
                Ajouter ma signature et le tampon Modern Alu
              </label>

              <div className="flex-row" style={{ flexWrap: 'wrap', paddingTop: 8, borderTop: '1px solid var(--line)' }}>
                <button type="button" className="btn btn-primary" disabled={saving} onClick={() => handleSaveToSuivi(true)}>
                  <Printer size={15} /> Enregistrer &amp; Imprimer
                </button>
                <button type="button" className="btn" disabled={saving} onClick={() => handleSaveToSuivi(false)}>
                  <Save size={15} /> Enregistrer seul
                </button>
                <button type="button" className="btn" onClick={printHtml}>
                  <Printer size={15} /> Imprimer
                </button>
                <button type="button" className="btn" onClick={exportLegacyPdf}>
                  <Download size={15} /> PDF (modèle)
                </button>
              </div>
            </div>

            <div className={`bc-preview-pane ${mobilePane === 'form' ? 'bc-hidden-mobile' : ''}`}>
              <div className="flex-between">
                <strong className="text-sm">Aperçu A4 en direct</strong>
                <span className="text-muted text-sm">Signature &amp; tampon Supabase</span>
              </div>
              <iframe title="Aperçu bon de commande" className="bc-preview-frame" srcDoc={previewHtml} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
