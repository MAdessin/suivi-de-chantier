import React, { useEffect, useState } from 'react';
import { Building2, Mail, Phone, Plus, Users, X } from 'lucide-react';
import { createBatiment, createEntite, listBatiments, listCommunes, listEntites } from '../api/client';
import { useToast } from '../components/ToastProvider';
import type { Batiment, Entite } from '../types';

export function DeptReferentielPage() {
  const { notify } = useToast();
  const [tab, setTab] = useState<'batiments' | 'contacts'>('batiments');
  const [batiments, setBatiments] = useState<Batiment[]>([]);
  const [entites, setEntites] = useState<Entite[]>([]);
  const [communes, setCommunes] = useState<{ id: number; nom: string; marche_nom: string }[]>([]);
  const [newBatOpen, setNewBatOpen] = useState(false);
  const [newEntOpen, setNewEntOpen] = useState(false);
  const [batForm, setBatForm] = useState({ nom: '', adresse: '', code_postal: '', commune_id: '' });
  const [entForm, setEntForm] = useState({ prenom: '', nom: '', fonction: '', telephone: '', email: '' });

  const load = async () => {
    const [b, e, c] = await Promise.all([listBatiments(), listEntites(), listCommunes()]);
    setBatiments(b);
    setEntites(e);
    setCommunes(c);
  };

  useEffect(() => {
    load();
  }, []);

  const createBat = async (e: React.FormEvent) => {
    e.preventDefault();
    await createBatiment({
      ...batForm,
      code_postal: batForm.code_postal ? Number(batForm.code_postal) : null,
      commune_id: batForm.commune_id ? Number(batForm.commune_id) : null,
    });
    setNewBatOpen(false);
    setBatForm({ nom: '', adresse: '', code_postal: '', commune_id: '' });
    load();
    notify('Bâtiment ajouté');
  };

  const createEnt = async (e: React.FormEvent) => {
    e.preventDefault();
    await createEntite(entForm);
    setNewEntOpen(false);
    setEntForm({ prenom: '', nom: '', fonction: '', telephone: '', email: '' });
    load();
    notify('Contact ajouté');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Bâtiments &amp; Interlocuteurs</h1>
          <p className="page-subtitle">Référentiel des collèges, communes, marchés et contacts</p>
        </div>
        <div className="header-actions">
          <div className="tabs">
            <button type="button" className={`tab-btn ${tab === 'batiments' ? 'active' : ''}`} onClick={() => setTab('batiments')}>
              <Building2 size={14} style={{ marginRight: 5 }} /> Bâtiments ({batiments.length})
            </button>
            <button type="button" className={`tab-btn ${tab === 'contacts' ? 'active' : ''}`} onClick={() => setTab('contacts')}>
              <Users size={14} style={{ marginRight: 5 }} /> Contacts ({entites.length})
            </button>
          </div>
          {tab === 'batiments' ? (
            <button type="button" className="btn btn-primary" onClick={() => setNewBatOpen(true)}>
              <Plus size={15} /> Nouveau bâtiment
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => setNewEntOpen(true)}>
              <Plus size={15} /> Nouveau contact
            </button>
          )}
        </div>
      </div>

      {tab === 'batiments' ? (
        <>
          <div className="panel desktop-table">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Bâtiment</th>
                    <th>Adresse</th>
                    <th>Commune</th>
                    <th>Marché</th>
                    <th>Interlocuteurs</th>
                  </tr>
                </thead>
                <tbody>
                  {batiments.map((b) => (
                    <tr key={b.id}>
                      <td style={{ fontWeight: 600 }}>{b.nom}</td>
                      <td className="text-sm">{b.adresse} {b.code_postal || ''}</td>
                      <td>{b.commune_nom || '—'}</td>
                      <td>{b.marche_nom ? <span className="badge blue">{b.marche_nom}</span> : '—'}</td>
                      <td>
                        <div className="flex-row" style={{ flexWrap: 'wrap' }}>
                          {(b.entites || []).map((e) => <span key={e.id} className="badge">{e.nom_complet}</span>)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="mobile-cards">
            {batiments.map((b) => (
              <div key={b.id} className="panel mobile-card">
                <div className="flex-between">
                  <strong>{b.nom}</strong>
                  {b.marche_nom && <span className="badge blue">{b.marche_nom}</span>}
                </div>
                <div className="text-muted text-sm">{b.adresse} {b.code_postal || ''} · {b.commune_nom || '—'}</div>
                <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                  {(b.entites || []).map((e) => <span key={e.id} className="badge">{e.nom_complet}</span>)}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="panel desktop-table">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Nom</th>
                    <th>Fonction</th>
                    <th>Téléphone</th>
                    <th>E-mail</th>
                    <th>Bâtiments</th>
                  </tr>
                </thead>
                <tbody>
                  {entites.map((e) => (
                    <tr key={e.id}>
                      <td style={{ fontWeight: 600 }}>{e.nom_complet}</td>
                      <td>{e.fonction ? <span className="badge">{e.fonction}</span> : '—'}</td>
                      <td>
                        {e.telephone ? (
                          <a href={`tel:${e.telephone}`} className="flex-row text-sm">
                            <Phone size={13} /> {e.telephone}
                          </a>
                        ) : '—'}
                      </td>
                      <td>
                        {e.email ? (
                          <a href={`mailto:${e.email}`} className="flex-row text-sm">
                            <Mail size={13} /> {e.email}
                          </a>
                        ) : '—'}
                      </td>
                      <td>
                        <div className="flex-row" style={{ flexWrap: 'wrap' }}>
                          {(e.batiments || []).map((b) => <span key={b.id} className="badge">{b.nom}</span>)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="mobile-cards">
            {entites.map((e) => (
              <div key={e.id} className="panel mobile-card">
                <div className="flex-between">
                  <strong>{e.nom_complet}</strong>
                  {e.fonction && <span className="badge">{e.fonction}</span>}
                </div>
                <div className="flex-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                  {e.telephone && <a href={`tel:${e.telephone}`} className="btn btn-sm"><Phone size={12} /> {e.telephone}</a>}
                  {e.email && <a href={`mailto:${e.email}`} className="btn btn-sm"><Mail size={12} /> E-mail</a>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {newBatOpen && (
        <div className="modal-backdrop" onClick={() => setNewBatOpen(false)}>
          <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={createBat}>
            <div className="modal-head">
              <h2>Nouveau bâtiment</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNewBatOpen(false)}><X size={18} /></button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label className="field"><span className="field-label">Nom *</span><input className="input" required value={batForm.nom} onChange={(e) => setBatForm({ ...batForm, nom: e.target.value })} /></label>
              <label className="field"><span className="field-label">Adresse</span><input className="input" value={batForm.adresse} onChange={(e) => setBatForm({ ...batForm, adresse: e.target.value })} /></label>
              <div className="grid-2">
                <label className="field"><span className="field-label">Code postal</span><input className="input" type="number" value={batForm.code_postal} onChange={(e) => setBatForm({ ...batForm, code_postal: e.target.value })} /></label>
                <label className="field"><span className="field-label">Commune</span>
                  <select className="select" value={batForm.commune_id} onChange={(e) => setBatForm({ ...batForm, commune_id: e.target.value })}>
                    <option value="">— Sélectionner —</option>
                    {communes.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.marche_nom || '—'})</option>)}
                  </select>
                </label>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setNewBatOpen(false)}>Annuler</button>
              <button type="submit" className="btn btn-primary">Ajouter</button>
            </div>
          </form>
        </div>
      )}

      {newEntOpen && (
        <div className="modal-backdrop" onClick={() => setNewEntOpen(false)}>
          <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={createEnt}>
            <div className="modal-head">
              <h2>Nouveau contact</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNewEntOpen(false)}><X size={18} /></button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="grid-2">
                <label className="field"><span className="field-label">Prénom</span><input className="input" value={entForm.prenom} onChange={(e) => setEntForm({ ...entForm, prenom: e.target.value })} /></label>
                <label className="field"><span className="field-label">Nom *</span><input className="input" required value={entForm.nom} onChange={(e) => setEntForm({ ...entForm, nom: e.target.value })} /></label>
              </div>
              <label className="field"><span className="field-label">Fonction</span><input className="input" value={entForm.fonction} onChange={(e) => setEntForm({ ...entForm, fonction: e.target.value })} /></label>
              <div className="grid-2">
                <label className="field"><span className="field-label">Téléphone</span><input className="input" value={entForm.telephone} onChange={(e) => setEntForm({ ...entForm, telephone: e.target.value })} /></label>
                <label className="field"><span className="field-label">E-mail</span><input className="input" type="email" value={entForm.email} onChange={(e) => setEntForm({ ...entForm, email: e.target.value })} /></label>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setNewEntOpen(false)}>Annuler</button>
              <button type="submit" className="btn btn-primary">Ajouter</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
