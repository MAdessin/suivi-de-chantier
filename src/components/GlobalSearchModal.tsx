import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { formatEuro, globalSearch } from '../api/client';
import type { NavTab } from './Layout';

interface SearchResults {
  chantiers: { id: number; numero: string; designation: string; etat: string; statut_archive: string }[];
  commandes: {
    id: number;
    article: string;
    fournisseur: string;
    destination: string;
    chantier_id: number | null;
    chantier_numero: string | null;
  }[];
  taches: { id: number; titre: string; statut: string; type: string; chantier_id: number | null }[];
  dessins: { id: number; chantier: string; annee: number | null; dossier: string }[];
  deptChantiers: { id: number; nom: string; statut: string; batiment_nom: string | null }[];
  bpu: { id: number; marche_code: string; numero_bpu: string; designation: string; tarif_ma: number; tarif_roguet: number }[];
  batiments: { id: number; nom: string; adresse: string }[];
}

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: NavTab, targetId?: number) => void;
}

export function GlobalSearchModal({ open, onClose, onNavigate }: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(async () => {
      if (!query.trim()) {
        setResults(null);
        return;
      }
      const data = await globalSearch(query.trim());
      setResults(data);
    }, 180);
    return () => clearTimeout(t);
  }, [query, open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Recherche globale">
        <div className="modal-head">
          <div className="flex-row" style={{ flex: 1 }}>
            <Search size={18} />
            <input
              autoFocus
              className="input"
              style={{ border: 'none', padding: '4px 6px', fontSize: 15 }}
              placeholder="Rechercher un chantier, une commande, une tâche, un dessin, un BPU…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {!results && (
            <div className="empty-state">
              Tapez un numéro de chantier, un fournisseur, un dessin, un collège ou un N° BPU.
            </div>
          )}

          {results && (
            <>
              {results.chantiers.length > 0 && (
                <div>
                  <div className="field-label" style={{ marginBottom: 6 }}>Chantiers</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {results.chantiers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="nav-item"
                        style={{ border: '1px solid var(--line)' }}
                        onClick={() => {
                          onNavigate(c.statut_archive === 'Archivé' ? 'archives' : 'chantiers', c.id);
                          onClose();
                        }}
                      >
                        <span className="nav-item-left">
                          {c.numero && <span className="num-badge">{c.numero}</span>}
                          <span>{c.designation}</span>
                        </span>
                        <span className="flex-row" style={{ gap: 4 }}>
                          {c.statut_archive === 'Archivé' && <span className="badge muted">Archivé</span>}
                          <span className="badge">{c.etat}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.taches.length > 0 && (
                <div>
                  <div className="field-label" style={{ marginBottom: 6 }}>Tâches</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {results.taches.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className="nav-item"
                        style={{ border: '1px solid var(--line)' }}
                        onClick={() => {
                          onNavigate('taches', t.id);
                          onClose();
                        }}
                      >
                        <span>{t.titre}</span>
                        <span className="badge">{t.statut}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.dessins.length > 0 && (
                <div>
                  <div className="field-label" style={{ marginBottom: 6 }}>Dessins</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {results.dessins.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        className="nav-item"
                        style={{ border: '1px solid var(--line)' }}
                        onClick={() => {
                          onNavigate('dessins');
                          onClose();
                        }}
                      >
                        <span>{d.chantier}</span>
                        {d.annee && <span className="badge muted">{d.annee}</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.commandes.length > 0 && (
                <div>
                  <div className="field-label" style={{ marginBottom: 6 }}>Commandes</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {results.commandes.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="nav-item"
                        style={{ border: '1px solid var(--line)' }}
                        onClick={() => {
                          onNavigate('commandes', c.id);
                          onClose();
                        }}
                      >
                        <span className="nav-item-left">
                          {c.chantier_numero && <span className="num-badge">{c.chantier_numero}</span>}
                          <span>{c.article}</span>
                        </span>
                        <span className="text-muted text-sm">{c.fournisseur} · {c.destination}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.deptChantiers.length > 0 && (
                <div>
                  <div className="field-label" style={{ marginBottom: 6 }}>Département (BPU)</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {results.deptChantiers.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        className="nav-item"
                        style={{ border: '1px solid var(--line)' }}
                        onClick={() => {
                          onNavigate('dept-chantiers', d.id);
                          onClose();
                        }}
                      >
                        <span className="nav-item-left">
                          <span>{d.nom}</span>
                          {d.batiment_nom && <span className="text-muted text-sm">· {d.batiment_nom}</span>}
                        </span>
                        <span className="badge">{d.statut}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.bpu.length > 0 && (
                <div>
                  <div className="field-label" style={{ marginBottom: 6 }}>Articles BPU</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {results.bpu.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        className="nav-item"
                        style={{ border: '1px solid var(--line)' }}
                        onClick={() => {
                          onNavigate('dept-bpu');
                          onClose();
                        }}
                      >
                        <span className="nav-item-left">
                          <span className="num-badge">{b.marche_code} {b.numero_bpu}</span>
                          <span style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {b.designation}
                          </span>
                        </span>
                        <span className="tabular text-sm">{formatEuro(b.tarif_roguet)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.chantiers.length === 0 &&
                results.commandes.length === 0 &&
                results.deptChantiers.length === 0 &&
                results.taches.length === 0 &&
                results.dessins.length === 0 &&
                results.bpu.length === 0 && (
                  <div className="empty-state">Aucun résultat pour « {query} ».</div>
                )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
