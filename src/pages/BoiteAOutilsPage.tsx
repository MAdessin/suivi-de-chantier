import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, ExternalLink, Plus, Store, Trash2, X } from 'lucide-react';
import {
  createDrStore,
  deleteDrStore,
  formatDateFr,
  formatEuro,
  listDrStore,
  updateDrStore,
} from '../api/client';
import { useToast } from '../components/ToastProvider';
import type { Chantier, DrStoreItem } from '../types';

interface BoiteAOutilsPageProps {
  chantiers: Chantier[];
  onNavigateChantier: (chantierId: number) => void;
}

export function BoiteAOutilsPage({ chantiers, onNavigateChantier }: BoiteAOutilsPageProps) {
  const { notify } = useToast();
  const [tab, setTab] = useState<'drstore' | 'vr'>('drstore');

  const [drItems, setDrItems] = useState<DrStoreItem[]>([]);
  const [newDrOpen, setNewDrOpen] = useState(false);
  const [drForm, setDrForm] = useState({
    chantier_id: '',
    reference: '',
    numero_chantier: '',
    etat: 'Devis',
    facturation: 'FR',
    prix_total_ht: '',
    date_livraison: '',
  });

  const [vrAchat, setVrAchat] = useState('385');
  const vrVentePose = useMemo(() => {
    const n = Number(vrAchat);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.round(((n + 200) * 1.2) / 5) * 5;
  }, [vrAchat]);

  const loadDr = async () => {
    setDrItems(await listDrStore());
  };

  useEffect(() => {
    loadDr();
  }, []);

  const createDr = async (e: React.FormEvent) => {
    e.preventDefault();
    const ch = chantiers.find((c) => String(c.id) === drForm.chantier_id);
    await createDrStore({
      chantier_id: drForm.chantier_id ? Number(drForm.chantier_id) : null,
      reference: drForm.reference,
      numero_chantier: drForm.numero_chantier || ch?.numero || '',
      etat: drForm.etat,
      facturation: drForm.facturation,
      prix_total_ht: drForm.prix_total_ht ? Number(drForm.prix_total_ht) : null,
      date_livraison: drForm.date_livraison || null,
    });
    setNewDrOpen(false);
    setDrForm({
      chantier_id: '',
      reference: '',
      numero_chantier: '',
      etat: 'Devis',
      facturation: 'FR',
      prix_total_ht: '',
      date_livraison: '',
    });
    await loadDr();
    notify('Dossier Dr Store ajouté');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Boîte à outils</h1>
          <p className="page-subtitle">Suivi Dr Store et calculateur Volet Roulant</p>
        </div>
        <div className="tabs">
          <button type="button" className={`tab-btn ${tab === 'drstore' ? 'active' : ''}`} onClick={() => setTab('drstore')}>
            <Store size={14} style={{ marginRight: 5 }} /> Dr Store ({drItems.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'vr' ? 'active' : ''}`} onClick={() => setTab('vr')}>
            <Calculator size={14} style={{ marginRight: 5 }} /> Calcul VR
          </button>
        </div>
      </div>

      {tab === 'drstore' && (
        <>
          <div className="filters-bar" style={{ justifyContent: 'space-between' }}>
            <span className="text-muted text-sm">Suivi spécifique des dossiers Dr Store (FR / CH)</span>
            <button type="button" className="btn btn-primary" onClick={() => setNewDrOpen(true)}>
              <Plus size={15} /> Nouveau dossier Dr Store
            </button>
          </div>
          <div className="panel desktop-table">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Référence</th>
                    <th>Chantier</th>
                    <th>État</th>
                    <th>Facturation</th>
                    <th style={{ textAlign: 'right' }}>Prix HT</th>
                    <th>Livraison</th>
                    <th>Reçu</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {drItems.map((r) => (
                    <tr key={r.id}>
                      <td style={{ fontWeight: 600 }}>{r.reference}</td>
                      <td>
                        {r.chantier_id ? (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '2px 6px' }}
                            onClick={() => onNavigateChantier(r.chantier_id!)}
                          >
                            <span className="num-badge">{r.chantier_numero || r.numero_chantier || 'Chantier'}</span>
                            <ExternalLink size={12} />
                          </button>
                        ) : r.numero_chantier ? (
                          <span className="num-badge">{r.numero_chantier}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <select
                          className="select"
                          style={{ width: 145, minHeight: 30, padding: '2px 6px' }}
                          value={r.etat}
                          onChange={async (e) => {
                            await updateDrStore(r.id, { etat: e.target.value });
                            loadDr();
                          }}
                        >
                          {['Devis', 'Accepté', 'Commandé', 'Fabriqué', 'En facturation'].map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </td>
                      <td>{r.facturation ? <span className="badge">{r.facturation}</span> : '—'}</td>
                      <td style={{ textAlign: 'right' }} className="tabular">{formatEuro(r.prix_total_ht)}</td>
                      <td className="tabular">{formatDateFr(r.date_livraison)}</td>
                      <td>
                        <input
                          type="checkbox"
                          checked={r.recu}
                          onChange={async () => {
                            await updateDrStore(r.id, { recu: !r.recu });
                            loadDr();
                          }}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={async () => {
                            if (!confirm('Supprimer ce dossier Dr Store ?')) return;
                            await deleteDrStore(r.id);
                            loadDr();
                            notify('Dossier Dr Store supprimé', 'info');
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

          <div className="mobile-cards">
            {drItems.map((r) => (
              <div key={r.id} className="panel mobile-card">
                <div className="flex-between">
                  <strong>{r.reference}</strong>
                  <span className="tabular" style={{ fontWeight: 700 }}>{formatEuro(r.prix_total_ht)}</span>
                </div>
                <div className="flex-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  {r.numero_chantier && <span className="num-badge">{r.numero_chantier}</span>}
                  {r.facturation && <span className="badge">{r.facturation}</span>}
                  <span className="text-muted text-sm">{formatDateFr(r.date_livraison)}</span>
                </div>
                <div className="flex-between">
                  <select
                    className="select"
                    style={{ maxWidth: 160, minHeight: 32 }}
                    value={r.etat}
                    onChange={async (e) => {
                      await updateDrStore(r.id, { etat: e.target.value });
                      loadDr();
                    }}
                  >
                    {['Devis', 'Accepté', 'Commandé', 'Fabriqué', 'En facturation'].map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                  <label className="flex-row text-sm">
                    <input
                      type="checkbox"
                      checked={r.recu}
                      onChange={async () => {
                        await updateDrStore(r.id, { recu: !r.recu });
                        loadDr();
                      }}
                    />
                    Reçu
                  </label>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'vr' && (
        <div className="panel" style={{ maxWidth: 540 }}>
          <div className="panel-head">
            <h2>Calculateur Volet Roulant</h2>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <label className="field">
              <span className="field-label">Tarif Achat HT (€)</span>
              <input
                className="input tabular"
                type="number"
                step="0.01"
                value={vrAchat}
                onChange={(e) => setVrAchat(e.target.value)}
              />
            </label>
            <div style={{ padding: 16, background: 'var(--surface-alt)', borderRadius: 8, border: '1px solid var(--line)' }}>
              <div className="field-label">Prix de vente posé HT (arrondi aux 5 €)</div>
              <div className="kpi-value" style={{ marginTop: 4 }}>{formatEuro(vrVentePose)}</div>
              <div className="text-muted text-sm" style={{ marginTop: 6 }}>
                Formule : <code>round(((Tarif Achat HT + 200) × 1,2) / 5) × 5</code>
              </div>
            </div>
          </div>
        </div>
      )}

      {newDrOpen && (
        <div className="modal-backdrop" onClick={() => setNewDrOpen(false)}>
          <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={createDr}>
            <div className="modal-head">
              <h2>Nouveau dossier Dr Store</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNewDrOpen(false)}><X size={18} /></button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label className="field">
                <span className="field-label">Référence *</span>
                <input className="input" required value={drForm.reference} onChange={(e) => setDrForm({ ...drForm, reference: e.target.value })} />
              </label>
              <label className="field">
                <span className="field-label">Chantier lié (optionnel)</span>
                <select
                  className="select"
                  value={drForm.chantier_id}
                  onChange={(e) => {
                    const ch = chantiers.find((c) => String(c.id) === e.target.value);
                    setDrForm({
                      ...drForm,
                      chantier_id: e.target.value,
                      numero_chantier: ch?.numero || drForm.numero_chantier,
                    });
                  }}
                >
                  <option value="">— Aucun —</option>
                  {chantiers.map((c) => (
                    <option key={c.id} value={c.id}>{c.numero ? `${c.numero} · ` : ''}{c.designation}</option>
                  ))}
                </select>
              </label>
              <div className="grid-2">
                <label className="field"><span className="field-label">N° Chantier</span><input className="input" value={drForm.numero_chantier} onChange={(e) => setDrForm({ ...drForm, numero_chantier: e.target.value })} /></label>
                <label className="field"><span className="field-label">Facturation</span>
                  <select className="select" value={drForm.facturation} onChange={(e) => setDrForm({ ...drForm, facturation: e.target.value })}>
                    <option value="FR">FR</option>
                    <option value="CH">CH</option>
                  </select>
                </label>
              </div>
              <div className="grid-2">
                <label className="field"><span className="field-label">Prix Total HT</span><input className="input" type="number" step="0.01" value={drForm.prix_total_ht} onChange={(e) => setDrForm({ ...drForm, prix_total_ht: e.target.value })} /></label>
                <label className="field"><span className="field-label">Date livraison</span><input className="input" type="date" value={drForm.date_livraison} onChange={(e) => setDrForm({ ...drForm, date_livraison: e.target.value })} /></label>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setNewDrOpen(false)}>Annuler</button>
              <button type="submit" className="btn btn-primary">Ajouter</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
