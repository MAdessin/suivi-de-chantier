import type { MouseEvent } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Building2, Mail, Pencil, Phone, Plus, RotateCcw, UserPlus, Users } from 'lucide-react';
import { listBatiments, listCommunes, listEntites, listMarches } from '../api/client';
import { BatimentDetailDrawer } from '../components/BatimentDetailDrawer';
import { BatimentFormModal } from '../components/BatimentFormModal';
import { ContactFormModal } from '../components/ContactFormModal';
import { useToast } from '../components/ToastProvider';
import { formatPhoneFr, getMarcheCodeFromNom, matchesSearchTokens, phoneHref } from '../lib/domain';
import { downloadContactVCard } from '../lib/vcard';
import type { Batiment, Commune, Entite, Marche } from '../types';

export function DeptReferentielPage() {
  const [tab, setTab] = useState<'batiments' | 'contacts'>('batiments');
  const [batiments, setBatiments] = useState<Batiment[]>([]);
  const [entites, setEntites] = useState<Entite[]>([]);
  const [communes, setCommunes] = useState<Commune[]>([]);
  const [marches, setMarches] = useState<Marche[]>([]);

  // Filtres Bâtiments
  const [batQuery, setBatQuery] = useState('');
  const [batMarcheFilter, setBatMarcheFilter] = useState('Tous');
  const [batCommuneFilter, setBatCommuneFilter] = useState('Toutes');
  const [batContactFilter, setBatContactFilter] = useState<'tous' | 'avec' | 'sans'>('tous');

  // Filtres Contacts
  const [entQuery, setEntQuery] = useState('');
  const [entFonctionFilter, setEntFonctionFilter] = useState('Toutes');
  const [entBatimentFilter, setEntBatimentFilter] = useState('Tous');

  // Modales & tiroir
  const [selectedBatimentId, setSelectedBatimentId] = useState<number | null>(null);
  const [newBatOpen, setNewBatOpen] = useState(false);
  const [contactModal, setContactModal] = useState<{ open: boolean; editing: Entite | null }>({
    open: false,
    editing: null,
  });
  const { notify } = useToast();

  const handleSaveContact = (ev: MouseEvent, entite: Entite) => {
    ev.stopPropagation();
    downloadContactVCard(entite);
    notify(`Fiche de ${entite.nom_complet} téléchargée — ouvrez le fichier pour l'enregistrer.`, 'info');
  };

  const load = async () => {
    const [b, e, c, m] = await Promise.all([
      listBatiments(),
      listEntites(),
      listCommunes(),
      listMarches(),
    ]);
    setBatiments(b);
    setEntites(e);
    setCommunes(c);
    setMarches(m);
  };

  useEffect(() => {
    load();
  }, []);

  const selectedBatiment = useMemo(
    () => batiments.find((b) => b.id === selectedBatimentId) || null,
    [batiments, selectedBatimentId]
  );

  const batimentCommuneOptions = useMemo(() => {
    const set = new Map<string, string>();
    for (const b of batiments) {
      if (!b.commune_nom) continue;
      if (batMarcheFilter === 'SANS' && b.marche_id) continue;
      if (batMarcheFilter !== 'Tous' && batMarcheFilter !== 'SANS' && String(b.marche_id) !== batMarcheFilter) {
        continue;
      }
      set.set(b.commune_nom, b.commune_nom);
    }
    return Array.from(set.values()).sort((a, b) => a.localeCompare(b));
  }, [batiments, batMarcheFilter]);

  const filteredBatiments = useMemo(() => {
    return batiments.filter((b) => {
      if (batMarcheFilter === 'SANS' && b.marche_id) return false;
      if (batMarcheFilter !== 'Tous' && batMarcheFilter !== 'SANS' && String(b.marche_id) !== batMarcheFilter) {
        return false;
      }
      if (batCommuneFilter !== 'Toutes' && (b.commune_nom || '') !== batCommuneFilter) {
        return false;
      }
      const nbContacts = (b.entites || []).length;
      if (batContactFilter === 'avec' && nbContacts === 0) return false;
      if (batContactFilter === 'sans' && nbContacts > 0) return false;

      if (batQuery.trim()) {
        const contactsStr = (b.entites || [])
          .map((e) => `${e.nom_complet} ${e.fonction} ${formatPhoneFr(e.telephone)} ${e.telephone}`)
          .join(' ');
        const haystack = `${b.nom} ${b.adresse} ${b.code_postal || ''} ${b.commune_nom || ''} ${b.marche_nom || ''} ${contactsStr}`;
        if (!matchesSearchTokens(haystack, batQuery)) return false;
      }
      return true;
    });
  }, [batiments, batMarcheFilter, batCommuneFilter, batContactFilter, batQuery]);

  const fonctionOptions = useMemo(() => {
    const set = new Set<string>();
    for (const e of entites) {
      if (e.fonction?.trim()) set.add(e.fonction.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [entites]);

  const filteredEntites = useMemo(() => {
    return entites.filter((e) => {
      if (entFonctionFilter === 'SANS' && e.fonction?.trim()) return false;
      if (
        entFonctionFilter !== 'Toutes' &&
        entFonctionFilter !== 'SANS' &&
        (e.fonction || '').trim() !== entFonctionFilter
      ) {
        return false;
      }
      const batList = e.batiments || [];
      if (entBatimentFilter === 'SANS' && batList.length > 0) return false;
      if (
        entBatimentFilter !== 'Tous' &&
        entBatimentFilter !== 'SANS' &&
        !batList.some((b) => String(b.id) === entBatimentFilter)
      ) {
        return false;
      }
      if (entQuery.trim()) {
        const batsStr = batList.map((b) => b.nom).join(' ');
        const phoneCompact = (e.telephone || '').replace(/\s+/g, '');
        const haystack = `${e.nom_complet} ${e.prenom} ${e.nom} ${e.fonction} ${formatPhoneFr(e.telephone)} ${phoneCompact} ${e.email} ${batsStr}`;
        if (!matchesSearchTokens(haystack, entQuery)) return false;
      }
      return true;
    });
  }, [entites, entFonctionFilter, entBatimentFilter, entQuery]);

  const hasBatFilters =
    batQuery.trim() !== '' ||
    batMarcheFilter !== 'Tous' ||
    batCommuneFilter !== 'Toutes' ||
    batContactFilter !== 'tous';

  const hasEntFilters =
    entQuery.trim() !== '' ||
    entFonctionFilter !== 'Toutes' ||
    entBatimentFilter !== 'Tous';

  const resetBatFilters = () => {
    setBatQuery('');
    setBatMarcheFilter('Tous');
    setBatCommuneFilter('Toutes');
    setBatContactFilter('tous');
  };

  const resetEntFilters = () => {
    setEntQuery('');
    setEntFonctionFilter('Toutes');
    setEntBatimentFilter('Tous');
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
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setContactModal({ open: true, editing: null })}
            >
              <Plus size={15} /> Nouveau contact
            </button>
          )}
        </div>
      </div>

      {tab === 'batiments' ? (
        <>
          <div className="filters-bar">
            <input
              className="input search-input"
              placeholder="Rechercher bâtiment, adresse, commune, contact…"
              value={batQuery}
              onChange={(e) => setBatQuery(e.target.value)}
            />
            <select
              className="select"
              value={batMarcheFilter}
              onChange={(e) => {
                setBatMarcheFilter(e.target.value);
                setBatCommuneFilter('Toutes');
              }}
              aria-label="Filtrer par marché"
            >
              <option value="Tous">Tous marchés</option>
              {marches
                .filter((m) => getMarcheCodeFromNom(m.nom) !== null)
                .map((m) => (
                  <option key={m.id} value={m.id}>{m.nom}</option>
                ))}
              <option value="SANS">Sans marché</option>
            </select>
            <select
              className="select"
              value={batCommuneFilter}
              onChange={(e) => setBatCommuneFilter(e.target.value)}
              aria-label="Filtrer par commune"
            >
              <option value="Toutes">Toutes communes</option>
              {batimentCommuneOptions.map((nom) => (
                <option key={nom} value={nom}>{nom}</option>
              ))}
            </select>
            <select
              className="select"
              value={batContactFilter}
              onChange={(e) => setBatContactFilter(e.target.value as 'tous' | 'avec' | 'sans')}
              aria-label="Filtrer par interlocuteurs"
            >
              <option value="tous">Tous interlocuteurs</option>
              <option value="avec">Avec interlocuteur</option>
              <option value="sans">Sans interlocuteur</option>
            </select>
            <span className="text-muted text-sm tabular">
              {filteredBatiments.length} / {batiments.length} bâtiment(s)
            </span>
            {hasBatFilters && (
              <button type="button" className="btn btn-sm" onClick={resetBatFilters}>
                <RotateCcw size={13} /> Réinitialiser
              </button>
            )}
          </div>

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
                    <th style={{ width: 150, textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBatiments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        Aucun bâtiment ne correspond aux filtres.
                      </td>
                    </tr>
                  ) : (
                    filteredBatiments.map((b) => {
                      const code = getMarcheCodeFromNom(b.marche_nom);
                      return (
                        <tr
                          key={b.id}
                          className="clickable"
                          onClick={() => setSelectedBatimentId(b.id)}
                        >
                          <td style={{ fontWeight: 600 }}>{b.nom}</td>
                          <td className="text-sm">{b.adresse} {b.code_postal || ''}</td>
                          <td>{b.commune_nom || '—'}</td>
                          <td>
                            {b.marche_nom ? (
                              <span className={`badge ${code === 'D' ? 'purple' : 'blue'}`}>
                                {b.marche_nom}
                              </span>
                            ) : (
                              <span className="badge amber">Sans marché</span>
                            )}
                          </td>
                          <td>
                            <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                              {(!b.entites || b.entites.length === 0) ? (
                                <span className="text-muted text-sm">Aucun</span>
                              ) : (
                                b.entites.map((e) => (
                                  <span
                                    key={e.id}
                                    className="badge"
                                    title={[e.fonction, formatPhoneFr(e.telephone), e.email].filter(Boolean).join(' · ')}
                                  >
                                    {e.nom_complet}
                                  </span>
                                ))
                              )}
                            </div>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                setSelectedBatimentId(b.id);
                              }}
                            >
                              <Users size={13} /> Gérer
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mobile-cards">
            {filteredBatiments.length === 0 ? (
              <div className="panel"><div className="empty-state">Aucun bâtiment ne correspond aux filtres.</div></div>
            ) : (
              filteredBatiments.map((b) => {
                const code = getMarcheCodeFromNom(b.marche_nom);
                return (
                  <div
                    key={b.id}
                    className="panel mobile-card"
                    onClick={() => setSelectedBatimentId(b.id)}
                  >
                    <div className="flex-between">
                      <strong>{b.nom}</strong>
                      {b.marche_nom ? (
                        <span className={`badge ${code === 'D' ? 'purple' : 'blue'}`}>{b.marche_nom}</span>
                      ) : (
                        <span className="badge amber">Sans marché</span>
                      )}
                    </div>
                    <div className="text-muted text-sm">{b.adresse} {b.code_postal || ''} · {b.commune_nom || '—'}</div>
                    <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                      {(b.entites || []).map((e) => <span key={e.id} className="badge">{e.nom_complet}</span>)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        <>
          <div className="filters-bar">
            <input
              className="input search-input"
              placeholder="Rechercher nom, fonction, tél, e-mail, bâtiment…"
              value={entQuery}
              onChange={(e) => setEntQuery(e.target.value)}
            />
            <select
              className="select"
              value={entFonctionFilter}
              onChange={(e) => setEntFonctionFilter(e.target.value)}
              aria-label="Filtrer par fonction"
            >
              <option value="Toutes">Toutes fonctions</option>
              {fonctionOptions.map((fn) => (
                <option key={fn} value={fn}>{fn}</option>
              ))}
              <option value="SANS">Sans fonction</option>
            </select>
            <select
              className="select"
              value={entBatimentFilter}
              onChange={(e) => setEntBatimentFilter(e.target.value)}
              aria-label="Filtrer par bâtiment"
            >
              <option value="Tous">Tous bâtiments</option>
              {batiments.map((b) => (
                <option key={b.id} value={b.id}>{b.nom}</option>
              ))}
              <option value="SANS">Sans bâtiment</option>
            </select>
            <span className="text-muted text-sm tabular">
              {filteredEntites.length} / {entites.length} contact(s)
            </span>
            {hasEntFilters && (
              <button type="button" className="btn btn-sm" onClick={resetEntFilters}>
                <RotateCcw size={13} /> Réinitialiser
              </button>
            )}
          </div>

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
                    <th style={{ width: 150, textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntites.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        Aucun contact ne correspond aux filtres.
                      </td>
                    </tr>
                  ) : (
                    filteredEntites.map((e) => (
                      <tr
                        key={e.id}
                        className="clickable"
                        onClick={() => setContactModal({ open: true, editing: e })}
                      >
                        <td style={{ fontWeight: 600 }}>{e.nom_complet}</td>
                        <td>{e.fonction ? <span className="badge">{e.fonction}</span> : '—'}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {e.telephone ? (
                            <a
                              href={phoneHref(e.telephone)}
                              className="phone-link text-sm"
                              onClick={(ev) => ev.stopPropagation()}
                            >
                              <Phone size={13} /> <span className="tabular">{formatPhoneFr(e.telephone)}</span>
                            </a>
                          ) : '—'}
                        </td>
                        <td>
                          {e.email ? (
                            <a
                              href={`mailto:${e.email}`}
                              className="flex-row text-sm"
                              onClick={(ev) => ev.stopPropagation()}
                            >
                              <Mail size={13} /> {e.email}
                            </a>
                          ) : '—'}
                        </td>
                        <td>
                          <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                            {(e.batiments || []).map((b) => <span key={b.id} className="badge">{b.nom}</span>)}
                          </div>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="flex-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={(ev) => handleSaveContact(ev, e)}
                              title="Enregistrer dans les contacts (.vcf)"
                              aria-label={`Enregistrer ${e.nom_complet} dans les contacts`}
                            >
                              <UserPlus size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                setContactModal({ open: true, editing: e });
                              }}
                            >
                              <Pencil size={13} /> Modifier
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mobile-cards">
            {filteredEntites.length === 0 ? (
              <div className="panel"><div className="empty-state">Aucun contact ne correspond aux filtres.</div></div>
            ) : (
              filteredEntites.map((e) => (
                <div
                  key={e.id}
                  className="panel mobile-card"
                  onClick={() => setContactModal({ open: true, editing: e })}
                >
                  <div className="flex-between">
                    <strong>{e.nom_complet}</strong>
                    {e.fonction && <span className="badge">{e.fonction}</span>}
                  </div>
                  <div className="flex-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                    {e.telephone && (
                      <a
                        href={phoneHref(e.telephone)}
                        className="btn btn-sm"
                        style={{ whiteSpace: 'nowrap' }}
                        onClick={(ev) => ev.stopPropagation()}
                      >
                        <Phone size={12} /> <span className="tabular">{formatPhoneFr(e.telephone)}</span>
                      </a>
                    )}
                    {e.email && (
                      <a
                        href={`mailto:${e.email}`}
                        className="btn btn-sm"
                        onClick={(ev) => ev.stopPropagation()}
                      >
                        <Mail size={12} /> E-mail
                      </a>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={(ev) => handleSaveContact(ev, e)}
                      title="Enregistrer dans les contacts (.vcf)"
                    >
                      <UserPlus size={12} /> Enregistrer
                    </button>
                  </div>
                  {(e.batiments || []).length > 0 && (
                    <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                      {(e.batiments || []).map((b) => <span key={b.id} className="badge">{b.nom}</span>)}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </>
      )}

      {selectedBatiment && (
        <BatimentDetailDrawer
          batiment={selectedBatiment}
          communes={communes}
          marches={marches}
          allEntites={entites}
          onClose={() => setSelectedBatimentId(null)}
          onUpdated={load}
          onCommunesChanged={setCommunes}
        />
      )}

      <BatimentFormModal
        open={newBatOpen}
        communes={communes}
        marches={marches}
        onClose={() => setNewBatOpen(false)}
        onCommunesChanged={setCommunes}
        onSaved={(saved) => {
          load();
          setSelectedBatimentId(saved.id);
        }}
      />

      <ContactFormModal
        open={contactModal.open}
        initialEntite={contactModal.editing}
        batiments={batiments}
        onClose={() => setContactModal({ open: false, editing: null })}
        onSaved={() => {
          load();
        }}
        onDeleted={() => {
          load();
        }}
      />
    </div>
  );
}
