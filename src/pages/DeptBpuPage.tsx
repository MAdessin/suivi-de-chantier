import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { createBpu, deleteBpu, formatEuro, listBpu } from '../api/client';
import { useToast } from '../components/ToastProvider';
import type { BpuArticle } from '../types';

export function DeptBpuPage() {
  const { notify } = useToast();
  const [articles, setArticles] = useState<BpuArticle[]>([]);
  const [marche, setMarche] = useState('Tous');
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    marche_code: 'BC',
    numero_bpu: '',
    type: '',
    designation: '',
    unite: 'U',
    tarif_ma: '',
    tarif_roguet: '',
  });

  const load = async () => {
    setArticles(await listBpu({ marche_code: marche, q: query }));
  };

  useEffect(() => {
    load();
  }, [marche, query]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await createBpu({
      ...form,
      tarif_ma: Number(form.tarif_ma) || 0,
      tarif_roguet: Number(form.tarif_roguet) || 0,
    });
    setCreating(false);
    setForm({ marche_code: 'BC', numero_bpu: '', type: '', designation: '', unite: 'U', tarif_ma: '', tarif_roguet: '' });
    load();
    notify('Article BPU ajouté');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Catalogue BPU Département</h1>
          <p className="page-subtitle">Bordereaux de prix unitaires BC Genevois-Est et D Arve (avec remise 3 % MA)</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
          <Plus size={16} /> Nouvel article BPU
        </button>
      </div>

      <div className="filters-bar">
        <input
          className="input search-input"
          placeholder="Rechercher par N° BPU, type ou désignation…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="select" value={marche} onChange={(e) => setMarche(e.target.value)}>
          <option value="Tous">BC + D</option>
          <option value="BC">BC Genevois-Est</option>
          <option value="D">D Arve</option>
        </select>
        <span className="text-muted text-sm tabular">{articles.length} article(s)</span>
      </div>

      <div className="panel desktop-table">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Marché</th>
                <th>N° BPU</th>
                <th>Type</th>
                <th>Désignation</th>
                <th>Unité</th>
                <th style={{ textAlign: 'right' }}>Tarif MA</th>
                <th style={{ textAlign: 'right' }}>MA (-3 %)</th>
                <th style={{ textAlign: 'right' }}>Tarif Roguet</th>
                <th style={{ width: 38 }}></th>
              </tr>
            </thead>
            <tbody>
              {articles.slice(0, 200).map((b) => (
                <tr key={b.id}>
                  <td><span className={`badge ${b.marche_code === 'BC' ? 'blue' : 'purple'}`}>{b.marche_code}</span></td>
                  <td><span className="num-badge">{b.numero_bpu}</span></td>
                  <td className="text-sm">{b.type || '—'}</td>
                  <td style={{ maxWidth: 420 }}>{b.designation}</td>
                  <td>{b.unite}</td>
                  <td style={{ textAlign: 'right' }} className="tabular">{formatEuro(b.tarif_ma)}</td>
                  <td style={{ textAlign: 'right' }} className="tabular">{formatEuro(b.tarif_ma_remise)}</td>
                  <td style={{ textAlign: 'right' }} className="tabular"><strong>{formatEuro(b.tarif_roguet)}</strong></td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        if (!confirm(`Supprimer l'article ${b.numero_bpu} ?`)) return;
                        await deleteBpu(b.id);
                        load();
                        notify('Article supprimé', 'info');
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
        {articles.slice(0, 100).map((b) => (
          <div key={b.id} className="panel mobile-card">
            <div className="flex-between">
              <div className="flex-row" style={{ gap: 6 }}>
                <span className={`badge ${b.marche_code === 'BC' ? 'blue' : 'purple'}`}>{b.marche_code}</span>
                <span className="num-badge">{b.numero_bpu}</span>
              </div>
              <strong className="tabular">{formatEuro(b.tarif_roguet)} / {b.unite}</strong>
            </div>
            <div className="text-sm">{b.designation}</div>
            <div className="text-muted text-sm tabular">MA -3% : {formatEuro(b.tarif_ma_remise)}</div>
          </div>
        ))}
      </div>

      {creating && (
        <div className="modal-backdrop" onClick={() => setCreating(false)}>
          <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <div className="modal-head">
              <h2>Nouvel article BPU</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCreating(false)}><X size={18} /></button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="grid-3">
                <label className="field"><span className="field-label">Marché</span>
                  <select className="select" value={form.marche_code} onChange={(e) => setForm({ ...form, marche_code: e.target.value })}>
                    <option value="BC">BC</option>
                    <option value="D">D</option>
                  </select>
                </label>
                <label className="field"><span className="field-label">N° BPU *</span><input className="input" required value={form.numero_bpu} onChange={(e) => setForm({ ...form, numero_bpu: e.target.value })} /></label>
                <label className="field"><span className="field-label">Unité</span><input className="input" value={form.unite} onChange={(e) => setForm({ ...form, unite: e.target.value })} /></label>
              </div>
              <label className="field"><span className="field-label">Type</span><input className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} /></label>
              <label className="field"><span className="field-label">Désignation *</span><textarea className="textarea" required value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></label>
              <div className="grid-2">
                <label className="field"><span className="field-label">Tarif MA (€)</span><input className="input" type="number" step="0.01" value={form.tarif_ma} onChange={(e) => setForm({ ...form, tarif_ma: e.target.value })} /></label>
                <label className="field"><span className="field-label">Tarif Roguet (€)</span><input className="input" type="number" step="0.01" value={form.tarif_roguet} onChange={(e) => setForm({ ...form, tarif_roguet: e.target.value })} /></label>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setCreating(false)}>Annuler</button>
              <button type="submit" className="btn btn-primary">Ajouter</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
