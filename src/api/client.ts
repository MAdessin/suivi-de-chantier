import { supabase } from '../lib/supabase';
import {
  computeCommandeMeta,
  computeDevisLigne,
  computeWeekLabel,
  DESTINATIONS_COMMANDE,
  EQUIPE,
  ETATS_CHANTIER,
  formatPhoneFr,
  FOURNISSEURS,
  getWeekBoundsIso,
  isCommandeLivree,
  normalizeCommandeMode,
  normalizeFournisseur,
  parsePlanningBureauMeta,
  PRIORITES_TACHE,
  sortPlanningItemsForDay,
  STATUTS_DEPT,
  STATUTS_LIVRAISON,
  STATUTS_TACHE,
  todayIso,
  TYPES_TACHE,
} from '../lib/domain';
import type {
  AppConfig,
  Batiment,
  BpuArticle,
  Chantier,
  ChantierDetail,
  ChecklistItem,
  Commande,
  Commune,
  DashboardData,
  DeptChantier,
  DeptDevisLigne,
  Dessin,
  DrStoreItem,
  Entite,
  Marche,
  OrderAssets,
  PieceJointe,
  PlanningItem,
  StatutArchive,
  Tache,
} from '../types';

export function formatEuro(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

export function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = iso.includes('T') ? new Date(iso) : new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR');
}

export function getAppConfig(): AppConfig {
  return {
    fournisseurs: [...FOURNISSEURS],
    equipe: [...EQUIPE],
    etatsChantier: [...ETATS_CHANTIER],
    destinationsCommande: [...DESTINATIONS_COMMANDE],
    statutsLivraison: [...STATUTS_LIVRAISON],
    typesTache: [...TYPES_TACHE],
    statutsTache: [...STATUTS_TACHE],
    prioritesTache: [...PRIORITES_TACHE],
    statutsDept: [...STATUTS_DEPT],
  };
}

function throwIfError<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

function extractJoinedChantier(raw: any): any {
  if (!raw) return null;
  return Array.isArray(raw) ? raw[0] ?? null : raw;
}

function isChantierNonArchive(raw: any): boolean {
  const ch = extractJoinedChantier(raw);
  return !ch || ch.statut_archive !== 'Archivé';
}

function enrichCommande(row: any): Commande {
  const ch = extractJoinedChantier(row.chantiers);
  const meta = computeCommandeMeta(row);
  return {
    id: row.id,
    notion_id: row.notion_id ?? null,
    chantier_id: row.chantier_id ?? null,
    chantier_numero: row.chantier_numero ?? ch?.numero ?? null,
    chantier_designation: row.chantier_designation ?? ch?.designation ?? null,
    chantier_etat: row.chantier_etat ?? ch?.etat ?? null,
    chantier_archive: row.chantier_archive ?? ch?.statut_archive ?? null,
    article: row.article,
    nom_complet: row.nom_complet || '',
    fournisseur: row.fournisseur || '',
    destination: row.destination || 'Fab',
    date_commande: row.date_commande ?? null,
    date_livraison: row.date_livraison ?? null,
    statut_livraison: row.statut_livraison || 'En attente',
    recu_le: row.recu_le ?? null,
    delai_texte: row.delai_texte || '',
    bon_json: row.bon_json ?? null,
    has_bon: Boolean(row.bon_json),
    commentaire: row.commentaire || '',
    created_at: row.created_at ?? null,
    meta,
  };
}

function enrichPlanning(row: any): PlanningItem {
  const ch = extractJoinedChantier(row.chantiers);
  return {
    id: row.id,
    notion_id: row.notion_id ?? null,
    chantier_id: row.chantier_id ?? null,
    chantier_numero: row.chantier_numero ?? ch?.numero ?? null,
    chantier_designation: row.chantier_designation ?? ch?.designation ?? null,
    chantier_etat: row.chantier_etat ?? ch?.etat ?? null,
    nom: row.nom || '',
    poste: row.poste || 'Pose',
    equipe: Array.isArray(row.equipe) ? row.equipe : [],
    date_debut: row.date_debut ?? null,
    date_fin: row.date_fin ?? null,
    prevenu: Boolean(row.prevenu),
    semaine_label: computeWeekLabel(row.date_debut),
    commentaire: row.commentaire || '',
    bureauMeta: parsePlanningBureauMeta(row.commentaire, row.notion_id),
  };
}

function enrichTache(row: any, today = todayIso()): Tache {
  const ch = extractJoinedChantier(row.chantiers);
  const checklist: ChecklistItem[] = Array.isArray(row.checklist_json) ? row.checklist_json : [];
  return {
    id: row.id,
    notion_id: row.notion_id ?? null,
    chantier_id: row.chantier_id ?? null,
    chantier_numero: row.chantier_numero ?? ch?.numero ?? null,
    chantier_designation: row.chantier_designation ?? ch?.designation ?? null,
    chantier_archive: row.chantier_archive ?? ch?.statut_archive ?? null,
    titre: row.titre,
    type: row.type || '',
    statut: row.statut || 'À commencer',
    priorite: row.priorite || 'Normale',
    date_limite: row.date_limite ?? null,
    commentaire: row.commentaire || '',
    contenu_md: row.contenu_md || '',
    checklist_json: checklist,
    created_at: row.created_at ?? null,
    en_retard: Boolean(row.date_limite && row.date_limite < today && row.statut !== 'Terminé'),
  };
}

function enrichDessin(row: any): Dessin {
  const ch = row.chantiers || null;
  return {
    id: row.id,
    chantier_id: row.chantier_id ?? null,
    chantier_numero: ch?.numero ?? null,
    chantier_designation: ch?.designation ?? null,
    chantier: row.chantier,
    dossier: row.dossier || '',
    annee: row.annee ?? null,
    gammes: Array.isArray(row.gammes) ? row.gammes : [],
    supports: Array.isArray(row.supports) ? row.supports : [],
    environnements: Array.isArray(row.environnements) ? row.environnements : [],
    types_pose: Array.isArray(row.types_pose) ? row.types_pose : [],
    occultations: Array.isArray(row.occultations) ? row.occultations : [],
    apercu_path: row.apercu_path ?? null,
    notes: row.notes || '',
  };
}

function summarizeBon(bon: any) {
  const modelMap: Record<string, string> = {
    alu: 'Installux',
    calorifloat: 'Calorifloat',
    sovedys: 'Sovedys',
    vit: 'VIT',
  };
  const fournisseur = normalizeFournisseur(modelMap[bon.model] || bon.supplier?.split('\n')[0] || '');
  let article = '';
  if (bon.model === 'divers') {
    const firstLine = String(bon.freeText || '').split('\n').map((s: string) => s.trim()).find(Boolean) || '';
    article = firstLine.slice(0, 90) || 'Commande divers';
  } else if (bon.model === 'alu') {
    const refs = (bon.lines || []).filter((l: any) => l.ref?.trim()).map((l: any) => l.ref.trim());
    article = refs.length ? `Alu (${refs.slice(0, 3).join(', ')}${refs.length > 3 ? '…' : ''})` : 'Alu';
  } else {
    const count = (bon.lines || []).filter((l: any) => l.description?.trim() || l.width?.trim()).length;
    article = count ? `Vitrages (${count} repère${count > 1 ? 's' : ''})` : 'Vitrages';
  }
  return { fournisseur, article };
}

// --- Storage helpers (cache URLs signées) ---
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export async function getSignedUrl(bucket: string, path: string): Promise<string> {
  const key = `${bucket}:${path}`;
  const cached = signedUrlCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message || `Impossible de signer ${bucket}/${path}`);
  }
  signedUrlCache.set(key, { url: data.signedUrl, expiresAt: Date.now() + 45 * 60 * 1000 });
  return data.signedUrl;
}

let bcAssetsCache: OrderAssets | null = null;
export async function downloadBcAssets(): Promise<OrderAssets> {
  if (bcAssetsCache) return bcAssetsCache;
  const { data, error } = await supabase.storage.from('bc-assets').download('order-assets.json');
  if (error || !data) {
    throw new Error(error?.message || 'Modèles Bon de Commande introuvables sur Supabase Storage.');
  }
  const text = await data.text();
  bcAssetsCache = JSON.parse(text) as OrderAssets;
  return bcAssetsCache;
}

export async function listPiecesJointes(
  entityType: 'tache' | 'chantier' | 'dessin',
  entityId: number
): Promise<PieceJointe[]> {
  const data = throwIfError(
    await supabase
      .from('pieces_jointes')
      .select('*')
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .order('created_at', { ascending: false })
  );
  return (data || []) as PieceJointe[];
}

export async function uploadAttachment(
  entityType: 'tache' | 'chantier' | 'dessin',
  entityId: number,
  file: File
): Promise<PieceJointe> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${entityType}s/${entityId}/${Date.now()}-${safeName}`;
  const { error: upErr } = await supabase.storage
    .from('attachments')
    .upload(storagePath, file, { contentType: file.type || 'application/octet-stream', upsert: false });
  if (upErr) throw new Error(upErr.message);

  const inserted = throwIfError(
    await supabase
      .from('pieces_jointes')
      .insert({
        entity_type: entityType,
        entity_id: entityId,
        nom_fichier: file.name,
        storage_path: storagePath,
        mime_type: file.type || '',
        taille_octets: file.size,
      })
      .select('*')
      .single()
  );
  return inserted as PieceJointe;
}

export async function uploadDessinApercu(dessinId: number, file: File): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `dessins/${dessinId}/${Date.now()}-${safeName}`;
  const { error: upErr } = await supabase.storage
    .from('attachments')
    .upload(storagePath, file, { contentType: file.type || 'application/octet-stream', upsert: true });
  if (upErr) throw new Error(upErr.message);

  throwIfError(
    await supabase.from('dessins').update({ apercu_path: storagePath }).eq('id', dessinId)
  );
  return storagePath;
}

export async function deleteAttachment(piece: PieceJointe): Promise<void> {
  await supabase.storage.from('attachments').remove([piece.storage_path]);
  throwIfError(await supabase.from('pieces_jointes').delete().eq('id', piece.id));
}

// --- Dashboard Cockpit ---
export async function getDashboardData(): Promise<DashboardData> {
  const today = todayIso();
  const weekBounds = getWeekBoundsIso();
  const in14 = new Date();
  in14.setDate(in14.getDate() + 14);
  const in14Iso = in14.toISOString().slice(0, 10);

  const [chantiersActifs, cmdIncompleteRes, cmdProchesRes, tachesRes, planRes, deptRes] =
    await Promise.all([
      supabase
        .from('chantiers')
        .select('id, numero, sort_key, designation, etat, montant_marche')
        .eq('statut_archive', 'Actif')
        .order('sort_key', { ascending: false })
        .order('numero', { ascending: true }),
      supabase
        .from('commandes')
        .select('*, chantiers(numero, designation, etat, statut_archive)')
        .neq('statut_livraison', 'Annulé')
        .or('date_livraison.is.null,fournisseur.eq.')
        .order('id', { ascending: false }),
      supabase
        .from('commandes')
        .select('*, chantiers(numero, designation, etat, statut_archive)')
        .not('statut_livraison', 'in', '("Annulé","À commander")')
        .not('date_livraison', 'is', null)
        .gte('date_livraison', today)
        .lte('date_livraison', in14Iso)
        .order('date_livraison', { ascending: true }),
      supabase
        .from('taches')
        .select('*, chantiers(numero, designation, statut_archive)')
        .neq('statut', 'Terminé')
        .order('date_limite', { ascending: true, nullsFirst: false })
        .order('id', { ascending: false }),
      supabase
        .from('planning')
        .select('*, chantiers(numero, designation, statut_archive)')
        .or(
          `date_debut.is.null,date_fin.gte.${weekBounds.mondayIso},date_debut.gte.${weekBounds.mondayIso}`
        )
        .order('date_debut', { ascending: true, nullsFirst: false })
        .limit(200),
      supabase
        .from('dept_chantiers')
        .select('id', { count: 'exact', head: true })
        .in('statut', ['Devis', 'Accepté']),
    ]);

  const actifs = throwIfError(chantiersActifs) || [];
  const etatsMap = new Map<string, number>();
  for (const ch of actifs) {
    etatsMap.set(ch.etat, (etatsMap.get(ch.etat) || 0) + 1);
  }
  const etatsCounts = Array.from(etatsMap.entries()).map(([etat, count]) => ({ etat, count }));

  const chantiersPretAFabriquer = actifs.filter((ch) => ch.etat === 'Prêt à Fabriquer');
  const chantiersPretAPoser = actifs.filter((ch) => ch.etat === 'Prêt à Poser');

  const chantiersIncomplets = actifs
    .filter(
      (ch) =>
        (ch.numero === '' || ch.montant_marche === null) &&
        ch.etat !== 'Facturé' &&
        ch.etat !== 'Dessin'
    )
    .slice(0, 20);

  const commandesIncompletes = (throwIfError(cmdIncompleteRes) || [])
    .filter((c: any) => isChantierNonArchive(c.chantiers))
    .map(enrichCommande)
    .filter((c) => !c.meta.isLivree && (!c.date_livraison || !c.fournisseur))
    .slice(0, 50);

  const allPlanning = (throwIfError(planRes) || [])
    .filter((p: any) => isChantierNonArchive(p.chantiers))
    .map(enrichPlanning);

  const planningAConfirmer = allPlanning
    .filter((p) => p.poste !== 'Bureau' && (!p.date_debut || (p.date_debut >= today && !p.prevenu)))
    .slice(0, 20);

  const planningSemaine = allPlanning
    .filter(
      (p) =>
        p.poste !== 'Bureau' &&
        p.date_debut &&
        ((p.date_fin && p.date_fin >= today) || p.date_debut >= today)
    )
    .slice(0, 25);

  const rdvBureauSemaine = allPlanning
    .filter((p) => {
      if (p.poste !== 'Bureau' || !p.date_debut) return false;
      const end = p.date_fin || p.date_debut;
      return p.date_debut <= weekBounds.sundayIso && end >= weekBounds.mondayIso;
    })
    .sort((a, b) => {
      const dCmp = (a.date_debut || '').localeCompare(b.date_debut || '');
      if (dCmp !== 0) return dCmp;
      return sortPlanningItemsForDay(a, b);
    });

  const tachesUrgentes = (throwIfError(tachesRes) || [])
    .filter((t: any) => isChantierNonArchive(t.chantiers))
    .slice(0, 35)
    .map((t: any) => enrichTache(t, today));

  const livraisonsProches = (throwIfError(cmdProchesRes) || [])
    .filter((c: any) => isChantierNonArchive(c.chantiers))
    .slice(0, 35)
    .map(enrichCommande);

  return {
    today,
    etatsCounts,
    deptActifs: deptRes.count || 0,
    chantiersPretAFabriquer,
    chantiersPretAPoser,
    aCompleter: {
      chantiers: chantiersIncomplets,
      commandes: commandesIncompletes,
      planning: planningAConfirmer,
    },
    tachesUrgentes,
    livraisonsProches,
    planningSemaine,
    rdvBureauSemaine,
    semaineBureauLabel: weekBounds.label,
  };
}

// --- Compteurs globaux sidebar ---
export async function getGlobalSidebarCounts() {
  const today = todayIso();
  const [chRes, cmdRes, tachesRes, archRes, deptRes] = await Promise.all([
    supabase
      .from('chantiers')
      .select('id', { count: 'exact', head: true })
      .eq('statut_archive', 'Actif')
      .neq('etat', 'Dessin'),
    supabase
      .from('commandes')
      .select('id, date_livraison, statut_livraison, chantiers!left(statut_archive)')
      .neq('statut_livraison', 'Annulé'),
    supabase
      .from('taches')
      .select('id, chantiers!left(statut_archive)')
      .neq('statut', 'Terminé'),
    supabase.from('chantiers').select('id', { count: 'exact', head: true }).eq('statut_archive', 'Archivé'),
    supabase
      .from('dept_chantiers')
      .select('id', { count: 'exact', head: true })
      .in('statut', ['Devis', 'Accepté']),
  ]);

  const cmdActives = (cmdRes.data || []).filter(
    (c: any) => isChantierNonArchive(c.chantiers) && !isCommandeLivree(c, today)
  ).length;
  const tachesActives = (tachesRes.data || []).filter((t: any) => isChantierNonArchive(t.chantiers)).length;

  return {
    chantiers: chRes.count || 0,
    archives: archRes.count || 0,
    commandesAttente: cmdActives,
    tachesOuvertes: tachesActives,
    deptActifs: deptRes.count || 0,
  };
}

// --- Chantiers (Actifs / Archivés) ---
export async function listChantiers(opts?: {
  archive?: StatutArchive;
  etat?: string;
  excludeEtats?: string[];
  q?: string;
}): Promise<Chantier[]> {
  let req = supabase
    .from('chantiers')
    .select('*, commandes(*), planning(*), taches(id, statut)')
    .order('sort_key', { ascending: false })
    .order('numero', { ascending: true });

  if (opts?.archive) {
    req = req.eq('statut_archive', opts.archive);
  }
  if (opts?.etat && opts.etat !== 'Tous') {
    req = req.eq('etat', opts.etat);
  } else if (opts?.excludeEtats?.length) {
    for (const etat of opts.excludeEtats) {
      req = req.neq('etat', etat);
    }
  }
  if (opts?.q?.trim()) {
    const q = opts.q.trim();
    req = req.or(`numero.ilike.%${q}%,designation.ilike.%${q}%,commentaire.ilike.%${q}%`);
  }

  const rows = throwIfError(await req) || [];
  return rows.map((ch: any) => {
    const commandes = (ch.commandes || [])
      .map((c: any) =>
        enrichCommande({
          ...c,
          chantier_numero: ch.numero,
          chantier_designation: ch.designation,
          chantier_etat: ch.etat,
          chantier_archive: ch.statut_archive,
        })
      )
      .sort((a: Commande, b: Commande) =>
        (a.date_livraison || '9999-12-31').localeCompare(b.date_livraison || '9999-12-31')
      );
    const planning = (ch.planning || [])
      .map((p: any) =>
        enrichPlanning({
          ...p,
          chantier_numero: ch.numero,
          chantier_designation: ch.designation,
          chantier_etat: ch.etat,
        })
      )
      .sort((a: PlanningItem, b: PlanningItem) =>
        (a.date_debut || '9999-12-31').localeCompare(b.date_debut || '9999-12-31')
      );
    const tachesOuvertes = (ch.taches || []).filter((t: any) => t.statut !== 'Terminé').length;

    return {
      id: ch.id,
      numero: ch.numero || '',
      sort_key: ch.sort_key || '',
      designation: ch.designation,
      etat: ch.etat,
      statut_archive: ch.statut_archive,
      archived_at: ch.archived_at ?? null,
      montant_marche: ch.montant_marche !== null ? Number(ch.montant_marche) : null,
      fourniture_seul: Boolean(ch.fourniture_seul),
      date_chantier: ch.date_chantier ?? null,
      date_facturation: ch.date_facturation ?? null,
      commentaire: ch.commentaire || '',
      jalons_json: ch.jalons_json || {},
      commandes_fab: commandes.filter((c: Commande) => c.destination === 'Fab'),
      commandes_pose: commandes.filter(
        (c: Commande) => c.destination === 'Pose' || c.destination === 'Fourniture Seul'
      ),
      planning,
      taches_ouvertes: tachesOuvertes,
    };
  });
}

function compareCreatedDesc(
  a: { created_at: string | null; id: number },
  b: { created_at: string | null; id: number }
): number {
  const ta = a.created_at ? Date.parse(a.created_at) : 0;
  const tb = b.created_at ? Date.parse(b.created_at) : 0;
  const validA = Number.isFinite(ta) ? ta : 0;
  const validB = Number.isFinite(tb) ? tb : 0;
  if (validA !== validB) return validB - validA;
  return b.id - a.id;
}

export async function getChantierDetail(id: number): Promise<ChantierDetail> {
  const [chRes, pjRes] = await Promise.all([
    supabase
      .from('chantiers')
      .select('*, commandes(*), planning(*), taches(*), dessins(*)')
      .eq('id', id)
      .single(),
    listPiecesJointes('chantier', id),
  ]);

  const ch: any = throwIfError(chRes);
  const today = todayIso();
  const commandes = (ch.commandes || [])
    .map((c: any) =>
      enrichCommande({
        ...c,
        chantier_numero: ch.numero,
        chantier_designation: ch.designation,
        chantier_etat: ch.etat,
        chantier_archive: ch.statut_archive,
      })
    )
    .sort(compareCreatedDesc);

  const planning = (ch.planning || [])
    .map((p: any) =>
      enrichPlanning({
        ...p,
        chantier_numero: ch.numero,
        chantier_designation: ch.designation,
        chantier_etat: ch.etat,
      })
    )
    .sort((a: PlanningItem, b: PlanningItem) =>
      (a.date_debut || '9999-12-31').localeCompare(b.date_debut || '9999-12-31')
    );

  const taches = (ch.taches || [])
    .map((t: any) =>
      enrichTache(
        {
          ...t,
          chantier_numero: ch.numero,
          chantier_designation: ch.designation,
          chantier_archive: ch.statut_archive,
        },
        today
      )
    )
    .sort(compareCreatedDesc);

  const dessins = (ch.dessins || []).map(enrichDessin);

  return {
    id: ch.id,
    numero: ch.numero || '',
    sort_key: ch.sort_key || '',
    designation: ch.designation,
    etat: ch.etat,
    statut_archive: ch.statut_archive,
    archived_at: ch.archived_at ?? null,
    montant_marche: ch.montant_marche !== null ? Number(ch.montant_marche) : null,
    fourniture_seul: Boolean(ch.fourniture_seul),
    date_chantier: ch.date_chantier ?? null,
    date_facturation: ch.date_facturation ?? null,
    commentaire: ch.commentaire || '',
    jalons_json: ch.jalons_json || {},
    commandes,
    planning,
    taches,
    dessins,
    pieces_jointes: pjRes,
  };
}

export async function createChantier(input: Partial<Chantier>): Promise<Chantier> {
  const row = throwIfError(
    await supabase
      .from('chantiers')
      .insert({
        numero: (input.numero || '').trim(),
        designation: (input.designation || '').trim(),
        etat: input.etat || 'Devis accepté',
        statut_archive: input.statut_archive || 'Actif',
        archived_at: input.statut_archive === 'Archivé' ? new Date().toISOString() : null,
        montant_marche: input.montant_marche ?? null,
        fourniture_seul: Boolean(input.fourniture_seul),
        date_chantier: input.date_chantier || null,
        date_facturation: input.date_facturation || null,
        commentaire: input.commentaire || '',
        jalons_json: input.jalons_json || {},
      })
      .select('*')
      .single()
  );
  return row as Chantier;
}

export async function updateChantier(id: number, patch: Partial<Chantier>): Promise<Chantier> {
  const payload: Record<string, any> = { ...patch };
  if (payload.statut_archive === 'Archivé' && !payload.archived_at) {
    payload.archived_at = new Date().toISOString();
  }
  if (payload.statut_archive === 'Actif') {
    payload.archived_at = null;
  }
  const row = throwIfError(
    await supabase.from('chantiers').update(payload).eq('id', id).select('*').single()
  );
  return row as Chantier;
}

export async function deleteChantier(id: number): Promise<void> {
  throwIfError(await supabase.from('chantiers').delete().eq('id', id));
}

// --- Commandes ---
export async function listCommandes(opts?: {
  destination?: string;
  fournisseur?: string;
  statut_livraison?: string;
  q?: string;
}): Promise<Commande[]> {
  let req = supabase
    .from('commandes')
    .select('*, chantiers(numero, designation, etat, statut_archive)')
    .order('date_livraison', { ascending: true, nullsFirst: false })
    .order('id', { ascending: false });

  if (opts?.destination && opts.destination !== 'Toutes') {
    req = req.eq('destination', opts.destination);
  }
  if (opts?.fournisseur && opts.fournisseur !== 'Tous') {
    req = req.eq('fournisseur', opts.fournisseur);
  }

  let list = (throwIfError(await req) || []).map(enrichCommande);

  list = list.filter((c) => c.chantier_archive !== 'Archivé');
  if (opts?.statut_livraison && opts.statut_livraison !== 'Tous') {
    const target = opts.statut_livraison === 'Reçu' ? 'Livré' : opts.statut_livraison;
    list = list.filter((c) => c.meta.effectiveStatut === target);
  }
  if (opts?.q?.trim()) {
    const q = opts.q.trim().toLowerCase();
    list = list.filter(
      (c) =>
        c.article.toLowerCase().includes(q) ||
        c.fournisseur.toLowerCase().includes(q) ||
        (c.chantier_numero || '').toLowerCase().includes(q) ||
        (c.chantier_designation || '').toLowerCase().includes(q)
    );
  }

  const orderWeight: Record<string, number> = {
    'À commander': 0,
    'En attente': 1,
    Livré: 2,
    Annulé: 3,
  };
  return list.sort((a, b) => {
    const wa = orderWeight[a.meta.effectiveStatut] ?? 4;
    const wb = orderWeight[b.meta.effectiveStatut] ?? 4;
    if (wa !== wb) return wa - wb;
    if (a.meta.effectiveStatut === 'Livré') {
      return (b.date_livraison || '').localeCompare(a.date_livraison || '');
    }
    return (a.date_livraison || '9999-12-31').localeCompare(b.date_livraison || '9999-12-31');
  });
}

export async function createCommande(input: {
  chantier_id: number | null;
  article: string;
  fournisseur?: string;
  destination?: string;
  date_commande?: string | null;
  date_livraison?: string | null;
  statut_livraison?: string;
  delai_texte?: string;
  commentaire?: string;
}): Promise<Commande> {
  let chNumero = '';
  if (input.chantier_id) {
    const { data } = await supabase
      .from('chantiers')
      .select('numero')
      .eq('id', input.chantier_id)
      .single();
    chNumero = data?.numero || '';
  }
  const fournisseur = normalizeFournisseur(input.fournisseur || '');
  const statut = normalizeCommandeMode(input.statut_livraison);
  const row = throwIfError(
    await supabase
      .from('commandes')
      .insert({
        chantier_id: input.chantier_id,
        article: input.article.trim(),
        nom_complet: chNumero ? `${chNumero} - ${input.article.trim()}` : input.article.trim(),
        fournisseur,
        destination: input.destination || 'Fab',
        date_commande: input.date_commande || todayIso(),
        date_livraison: input.date_livraison || null,
        statut_livraison: statut,
        recu_le: null,
        delai_texte: input.delai_texte || '',
        commentaire: input.commentaire || '',
      })
      .select('*, chantiers(numero, designation, etat, statut_archive)')
      .single()
  );
  return enrichCommande(row);
}

export async function updateCommande(id: number, patch: Record<string, any>): Promise<Commande> {
  const payload = { ...patch };
  if (payload.fournisseur !== undefined) {
    payload.fournisseur = normalizeFournisseur(payload.fournisseur);
  }
  if (payload.statut_livraison !== undefined) {
    payload.statut_livraison = normalizeCommandeMode(payload.statut_livraison);
  }
  const row = throwIfError(
    await supabase
      .from('commandes')
      .update(payload)
      .eq('id', id)
      .select('*, chantiers(numero, designation, etat, statut_archive)')
      .single()
  );
  return enrichCommande(row);
}

export async function deleteCommande(id: number): Promise<void> {
  throwIfError(await supabase.from('commandes').delete().eq('id', id));
}

export async function saveCommandeFromBon(input: {
  commande_id?: number;
  chantier_id: number | null;
  destination: string;
  article?: string;
  fournisseur?: string;
  date_livraison?: string | null;
  bon: any;
}): Promise<Commande> {
  const summary = summarizeBon(input.bon);
  const article = String(input.article || summary.article).trim();
  const fournisseur = normalizeFournisseur(input.fournisseur || summary.fournisseur);
  let chNumero = '';
  if (input.chantier_id) {
    const { data } = await supabase
      .from('chantiers')
      .select('numero')
      .eq('id', input.chantier_id)
      .single();
    chNumero = data?.numero || '';
  }
  const nomComplet = chNumero ? `${chNumero} - ${article}` : article;

  if (input.commande_id) {
    const row = throwIfError(
      await supabase
        .from('commandes')
        .update({
          chantier_id: input.chantier_id,
          article,
          nom_complet: nomComplet,
          fournisseur,
          destination: input.destination,
          date_commande: input.bon.date || todayIso(),
          date_livraison: input.date_livraison || null,
          delai_texte: String(input.bon.deadline || ''),
          bon_json: input.bon,
        })
        .eq('id', input.commande_id)
        .select('*, chantiers(numero, designation, etat, statut_archive)')
        .single()
    );
    return enrichCommande(row);
  }

  const row = throwIfError(
    await supabase
      .from('commandes')
      .insert({
        chantier_id: input.chantier_id,
        article,
        nom_complet: nomComplet,
        fournisseur,
        destination: input.destination || 'Fab',
        date_commande: input.bon.date || todayIso(),
        date_livraison: input.date_livraison || null,
        statut_livraison: 'En attente',
        delai_texte: String(input.bon.deadline || ''),
        bon_json: input.bon,
      })
      .select('*, chantiers(numero, designation, etat, statut_archive)')
      .single()
  );
  return enrichCommande(row);
}

// --- Planning ---
export async function listPlanning(opts?: { poste?: string; personne?: string }): Promise<PlanningItem[]> {
  let req = supabase
    .from('planning')
    .select('*, chantiers(numero, designation, etat, statut_archive)')
    .order('date_debut', { ascending: true, nullsFirst: false })
    .order('id', { ascending: false });

  if (opts?.poste && opts.poste !== 'Tous') {
    req = req.eq('poste', opts.poste);
  }
  if (opts?.personne && opts.personne !== 'Tous') {
    req = req.contains('equipe', [opts.personne]);
  }
  const rows = throwIfError(await req) || [];
  return rows.map(enrichPlanning);
}

export async function createPlanning(input: {
  chantier_id: number | null;
  nom?: string;
  poste: string;
  date_debut: string | null;
  date_fin: string | null;
  equipe: string[];
  prevenu?: boolean;
  commentaire?: string;
}): Promise<PlanningItem> {
  let nom = (input.nom || '').trim();
  if (!nom && input.chantier_id) {
    const { data } = await supabase
      .from('chantiers')
      .select('numero, designation')
      .eq('id', input.chantier_id)
      .single();
    if (data) nom = data.numero ? `${data.numero} - ${data.designation}` : data.designation;
  }
  const row = throwIfError(
    await supabase
      .from('planning')
      .insert({
        chantier_id: input.chantier_id,
        nom: nom || 'Intervention',
        poste: input.poste || 'Pose',
        equipe: input.equipe || [],
        date_debut: input.date_debut || null,
        date_fin: input.date_fin || input.date_debut || null,
        prevenu: Boolean(input.prevenu),
        commentaire: input.commentaire || '',
      })
      .select('*, chantiers(numero, designation, etat, statut_archive)')
      .single()
  );
  return enrichPlanning(row);
}

export async function updatePlanning(id: number, patch: Record<string, any>): Promise<PlanningItem> {
  const row = throwIfError(
    await supabase
      .from('planning')
      .update(patch)
      .eq('id', id)
      .select('*, chantiers(numero, designation, etat, statut_archive)')
      .single()
  );
  return enrichPlanning(row);
}

export async function deletePlanning(id: number): Promise<void> {
  throwIfError(await supabase.from('planning').delete().eq('id', id));
}

// --- Équipe Fab / Pose (persistée dans bc-assets/equipe.json) ---
const EQUIPE_STORAGE_PATH = 'equipe.json';

export function sanitizeEquipeList(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of list) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed);
  }
  return clean;
}

export async function loadEquipe(): Promise<string[]> {
  try {
    const { data, error } = await supabase.storage
      .from('bc-assets')
      .createSignedUrl(EQUIPE_STORAGE_PATH, 60);
    if (error || !data?.signedUrl) {
      return [...EQUIPE];
    }
    const resp = await fetch(data.signedUrl, { cache: 'no-store' });
    if (!resp.ok) {
      return [...EQUIPE];
    }
    const parsed = await resp.json();
    const rawList = Array.isArray(parsed) ? parsed : parsed?.membres;
    const clean = sanitizeEquipeList(rawList);
    return clean.length > 0 || Array.isArray(rawList) ? clean : [...EQUIPE];
  } catch {
    return [...EQUIPE];
  }
}

export async function saveEquipe(membres: string[]): Promise<string[]> {
  const clean = sanitizeEquipeList(membres);
  const blob = new Blob([JSON.stringify({ membres: clean }, null, 2)], {
    type: 'application/json',
  });
  const { error } = await supabase.storage.from('bc-assets').upload(EQUIPE_STORAGE_PATH, blob, {
    contentType: 'application/json',
    upsert: true,
    cacheControl: '0',
  });
  if (error) throw new Error(error.message);
  return clean;
}

export async function addEquipeMember(current: string[], name: string): Promise<string[]> {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('Le nom de la personne ne peut pas être vide.');
  const exists = current.some((m) => m.trim().toLowerCase() === cleanName.toLowerCase());
  if (exists) throw new Error(`« ${cleanName} » est déjà dans l'équipe.`);
  return saveEquipe([...current, cleanName]);
}

export async function renameEquipeMember(
  current: string[],
  oldName: string,
  newName: string
): Promise<{ equipe: string[]; updatedSlotsCount: number }> {
  const cleanOld = String(oldName || '').trim();
  const cleanNew = String(newName || '').trim();
  if (!cleanNew) throw new Error('Le nom ne peut pas être vide.');

  const duplicate = current.some(
    (m) => m !== oldName && m.trim().toLowerCase() === cleanNew.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`« ${cleanNew} » existe déjà dans l'équipe.`);
  }

  const nextList = current.map((m) => (m === oldName ? cleanNew : m));
  const saved = await saveEquipe(nextList);

  let updatedSlotsCount = 0;
  if (cleanOld && cleanNew !== oldName) {
    const { data: rows, error } = await supabase
      .from('planning')
      .select('id, equipe')
      .contains('equipe', [oldName]);
    if (error) throw new Error(error.message);

    for (const row of rows || []) {
      const currentMembers: string[] = Array.isArray(row.equipe) ? row.equipe : [];
      const updatedMembers = sanitizeEquipeList(
        currentMembers.map((m) => (m === oldName ? cleanNew : m))
      );
      throwIfError(
        await supabase.from('planning').update({ equipe: updatedMembers }).eq('id', row.id)
      );
      updatedSlotsCount += 1;
    }
  }

  return { equipe: saved, updatedSlotsCount };
}

export async function deleteEquipeMember(
  current: string[],
  name: string,
  opts?: { removeFromPlanning?: boolean }
): Promise<{ equipe: string[]; updatedSlotsCount: number }> {
  const nextList = current.filter((m) => m !== name);
  const saved = await saveEquipe(nextList);

  let updatedSlotsCount = 0;
  if (opts?.removeFromPlanning) {
    const { data: rows, error } = await supabase
      .from('planning')
      .select('id, equipe')
      .contains('equipe', [name]);
    if (error) throw new Error(error.message);

    for (const row of rows || []) {
      const currentMembers: string[] = Array.isArray(row.equipe) ? row.equipe : [];
      const updatedMembers = currentMembers.filter((m) => m !== name);
      throwIfError(
        await supabase.from('planning').update({ equipe: updatedMembers }).eq('id', row.id)
      );
      updatedSlotsCount += 1;
    }
  }

  return { equipe: saved, updatedSlotsCount };
}

// --- Fournisseurs commandes (persistés dans bc-assets/fournisseurs.json) ---
const FOURNISSEURS_STORAGE_PATH = 'fournisseurs.json';

export function sanitizeFournisseursList(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of list) {
    const trimmed = normalizeFournisseur(String(raw || ''));
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed);
  }
  return clean;
}

export async function loadFournisseurs(): Promise<string[]> {
  try {
    const { data, error } = await supabase.storage
      .from('bc-assets')
      .createSignedUrl(FOURNISSEURS_STORAGE_PATH, 60);
    if (error || !data?.signedUrl) {
      return [...FOURNISSEURS];
    }
    const resp = await fetch(data.signedUrl, { cache: 'no-store' });
    if (!resp.ok) {
      return [...FOURNISSEURS];
    }
    const parsed = await resp.json();
    const rawList = Array.isArray(parsed) ? parsed : parsed?.fournisseurs;
    const clean = sanitizeFournisseursList(rawList);
    return clean.length > 0 || Array.isArray(rawList) ? clean : [...FOURNISSEURS];
  } catch {
    return [...FOURNISSEURS];
  }
}

export async function saveFournisseurs(fournisseurs: string[]): Promise<string[]> {
  const clean = sanitizeFournisseursList(fournisseurs);
  const blob = new Blob([JSON.stringify({ fournisseurs: clean }, null, 2)], {
    type: 'application/json',
  });
  const { error } = await supabase.storage.from('bc-assets').upload(FOURNISSEURS_STORAGE_PATH, blob, {
    contentType: 'application/json',
    upsert: true,
    cacheControl: '0',
  });
  if (error) throw new Error(error.message);
  return clean;
}

export async function addFournisseur(current: string[], name: string): Promise<string[]> {
  const cleanName = normalizeFournisseur(name);
  if (!cleanName) throw new Error('Le nom du fournisseur ne peut pas être vide.');
  const exists = current.some((f) => f.trim().toLowerCase() === cleanName.toLowerCase());
  if (exists) throw new Error(`« ${cleanName} » existe déjà dans les fournisseurs.`);
  return saveFournisseurs([...current, cleanName]);
}

export async function renameFournisseur(
  current: string[],
  oldName: string,
  newName: string
): Promise<{ fournisseurs: string[]; updatedCommandesCount: number }> {
  const cleanOld = String(oldName || '').trim();
  const cleanNew = normalizeFournisseur(newName);
  if (!cleanNew) throw new Error('Le nom du fournisseur ne peut pas être vide.');

  const duplicate = current.some(
    (f) => f !== oldName && f.trim().toLowerCase() === cleanNew.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`« ${cleanNew} » existe déjà dans les fournisseurs.`);
  }

  const nextList = current.map((f) => (f === oldName ? cleanNew : f));
  const saved = await saveFournisseurs(nextList);

  let updatedCommandesCount = 0;
  if (cleanOld && cleanNew !== oldName) {
    const rows =
      throwIfError(
        await supabase
          .from('commandes')
          .update({ fournisseur: cleanNew })
          .eq('fournisseur', oldName)
          .select('id')
      ) || [];
    updatedCommandesCount = rows.length;
  }

  return { fournisseurs: saved, updatedCommandesCount };
}

export async function deleteFournisseur(
  current: string[],
  name: string,
  opts?: { clearFromCommandes?: boolean }
): Promise<{ fournisseurs: string[]; updatedCommandesCount: number }> {
  const nextList = current.filter((f) => f !== name);
  const saved = await saveFournisseurs(nextList);

  let updatedCommandesCount = 0;
  if (opts?.clearFromCommandes) {
    const rows =
      throwIfError(
        await supabase
          .from('commandes')
          .update({ fournisseur: '' })
          .eq('fournisseur', name)
          .select('id')
      ) || [];
    updatedCommandesCount = rows.length;
  }

  return { fournisseurs: saved, updatedCommandesCount };
}

// --- Tâches ---
export async function listTaches(opts?: {
  statut?: string;
  type?: string;
  q?: string;
  includeTerminees?: boolean;
}): Promise<Tache[]> {
  let req = supabase
    .from('taches')
    .select('*, chantiers(numero, designation, statut_archive)')
    .order('date_limite', { ascending: true, nullsFirst: false })
    .order('id', { ascending: false });

  if (opts?.statut && opts.statut !== 'Tous') {
    req = req.eq('statut', opts.statut);
  } else if (!opts?.includeTerminees) {
    req = req.neq('statut', 'Terminé');
  }
  if (opts?.type && opts.type !== 'Tous') {
    req = req.eq('type', opts.type);
  }
  if (opts?.q?.trim()) {
    const q = opts.q.trim();
    req = req.or(`titre.ilike.%${q}%,commentaire.ilike.%${q}%,contenu_md.ilike.%${q}%`);
  }

  const today = todayIso();
  const rows = throwIfError(await req) || [];
  return rows
    .map((r: any) => enrichTache(r, today))
    .filter((t: Tache) => t.chantier_archive !== 'Archivé');
}

export async function getTache(id: number): Promise<Tache> {
  const row = throwIfError(
    await supabase
      .from('taches')
      .select('*, chantiers(numero, designation, statut_archive)')
      .eq('id', id)
      .single()
  );
  return enrichTache(row);
}

export async function createTache(input: {
  titre: string;
  type?: string;
  chantier_id?: number | null;
  statut?: string;
  priorite?: string;
  date_limite?: string | null;
  commentaire?: string;
  contenu_md?: string;
  checklist_json?: ChecklistItem[];
}): Promise<Tache> {
  const row = throwIfError(
    await supabase
      .from('taches')
      .insert({
        titre: input.titre.trim(),
        type: input.type || '',
        chantier_id: input.chantier_id ?? null,
        statut: input.statut || 'À commencer',
        priorite: input.priorite || 'Normale',
        date_limite: input.date_limite || null,
        commentaire: input.commentaire || '',
        contenu_md: input.contenu_md || '',
        checklist_json: input.checklist_json || [],
      })
      .select('*, chantiers(numero, designation, statut_archive)')
      .single()
  );
  return enrichTache(row);
}

export async function updateTache(id: number, patch: Record<string, any>): Promise<Tache> {
  const row = throwIfError(
    await supabase
      .from('taches')
      .update(patch)
      .eq('id', id)
      .select('*, chantiers(numero, designation, etat, statut_archive)')
      .single()
  );
  const enriched = enrichTache(row);

  if (patch.statut === 'Terminé' && row.chantier_id != null) {
    const ch = extractJoinedChantier(row.chantiers);
    if (ch && ch.statut_archive === 'Actif' && ch.etat === 'Dessin') {
      const [tachesRes, cmdRes, planRes] = await Promise.all([
        supabase
          .from('taches')
          .select('id', { count: 'exact', head: true })
          .eq('chantier_id', row.chantier_id),
        supabase
          .from('commandes')
          .select('id', { count: 'exact', head: true })
          .eq('chantier_id', row.chantier_id)
          .neq('statut_livraison', 'Annulé'),
        supabase
          .from('planning')
          .select('id', { count: 'exact', head: true })
          .eq('chantier_id', row.chantier_id),
      ]);
      if (tachesRes.error) throw new Error(tachesRes.error.message);
      if (cmdRes.error) throw new Error(cmdRes.error.message);
      if (planRes.error) throw new Error(planRes.error.message);

      if ((tachesRes.count ?? 0) === 1 && (cmdRes.count ?? 0) === 0 && (planRes.count ?? 0) === 0) {
        await updateChantier(row.chantier_id, { statut_archive: 'Archivé' });
        return {
          ...enriched,
          chantier_archive: 'Archivé',
          chantier_auto_archived: true,
        };
      }
    }
  }

  return enriched;
}

export async function deleteTache(id: number): Promise<void> {
  throwIfError(await supabase.from('taches').delete().eq('id', id));
}

// --- Dessins ---
export async function listDessins(): Promise<Dessin[]> {
  const rows = throwIfError(
    await supabase
      .from('dessins')
      .select('*, chantiers(numero, designation)')
      .order('annee', { ascending: false, nullsFirst: false })
      .order('id', { ascending: false })
  );
  return (rows || []).map(enrichDessin);
}

export async function createDessin(input: Partial<Dessin>): Promise<Dessin> {
  const row = throwIfError(
    await supabase
      .from('dessins')
      .insert({
        chantier_id: input.chantier_id ?? null,
        chantier: (input.chantier || '').trim(),
        dossier: input.dossier || '',
        annee: input.annee ?? null,
        gammes: input.gammes || [],
        supports: input.supports || [],
        environnements: input.environnements || [],
        types_pose: input.types_pose || [],
        occultations: input.occultations || [],
        apercu_path: input.apercu_path ?? null,
        notes: input.notes || '',
      })
      .select('*, chantiers(numero, designation)')
      .single()
  );
  return enrichDessin(row);
}

export async function updateDessin(id: number, patch: Partial<Dessin>): Promise<Dessin> {
  const row = throwIfError(
    await supabase
      .from('dessins')
      .update(patch)
      .eq('id', id)
      .select('*, chantiers(numero, designation)')
      .single()
  );
  return enrichDessin(row);
}

export async function deleteDessin(id: number): Promise<void> {
  throwIfError(await supabase.from('dessins').delete().eq('id', id));
}

// --- Dr Store ---
export async function listDrStore(): Promise<DrStoreItem[]> {
  const rows = throwIfError(
    await supabase
      .from('dr_store')
      .select('*, chantiers(numero, designation)')
      .order('id', { ascending: false })
  );
  return (rows || []).map((r: any) => ({
    ...r,
    chantier_numero: r.chantiers?.numero ?? null,
    chantier_designation: r.chantiers?.designation ?? null,
    prix_total_ht: r.prix_total_ht !== null ? Number(r.prix_total_ht) : null,
  }));
}

export async function createDrStore(input: Partial<DrStoreItem>): Promise<DrStoreItem> {
  const row = throwIfError(
    await supabase
      .from('dr_store')
      .insert({
        chantier_id: input.chantier_id ?? null,
        reference: (input.reference || '').trim(),
        numero_chantier: input.numero_chantier || '',
        etat: input.etat || 'Devis',
        facturation: input.facturation || '',
        prix_total_ht: input.prix_total_ht ?? null,
        date_livraison: input.date_livraison || null,
        recu: Boolean(input.recu),
      })
      .select('*, chantiers(numero, designation)')
      .single()
  );
  return row as DrStoreItem;
}

export async function updateDrStore(id: number, patch: Partial<DrStoreItem>): Promise<DrStoreItem> {
  const row = throwIfError(
    await supabase
      .from('dr_store')
      .update(patch)
      .eq('id', id)
      .select('*, chantiers(numero, designation)')
      .single()
  );
  return row as DrStoreItem;
}

export async function deleteDrStore(id: number): Promise<void> {
  throwIfError(await supabase.from('dr_store').delete().eq('id', id));
}

// --- Pôle B : Département ---
function formatDeptChantier(dc: any, includeLines = false): DeptChantier {
  const bat = dc.batiments || null;
  const commune = bat?.communes || null;
  const marche = commune?.marches || null;
  const rawLines: any[] = dc.dept_devis_lignes || [];

  let calcMa = 0;
  let calcRoguet = 0;
  const lignes: DeptDevisLigne[] = rawLines
    .slice()
    .sort((a, b) => (a.ordre - b.ordre) || (a.id - b.id))
    .map((l) => {
      const bpu = l.bpu_articles || null;
      const calc = computeDevisLigne(
        l,
        bpu ? { tarif_ma: bpu.tarif_ma, tarif_roguet: bpu.tarif_roguet } : null
      );
      calcMa += calc.total_ma;
      calcRoguet += calc.total_roguet;
      return {
        id: l.id,
        dept_chantier_id: l.dept_chantier_id,
        ordre: l.ordre,
        nom: l.nom || '',
        bpu_id: l.bpu_id ?? null,
        numero_bpu: bpu?.numero_bpu ?? null,
        bpu_type: bpu?.type ?? null,
        bpu_designation: bpu?.designation ?? null,
        bpu_unite: bpu?.unite ?? null,
        bpu_tarif_ma: bpu?.tarif_ma !== undefined ? Number(bpu.tarif_ma) : null,
        bpu_tarif_roguet: bpu?.tarif_roguet !== undefined ? Number(bpu.tarif_roguet) : null,
        bpu_marche_code: bpu?.marche_code ?? null,
        quantite: Number(l.quantite || 0),
        tarif_pour_coef: Number(l.tarif_pour_coef || 0),
        coefficient: Number(l.coefficient || 0),
        ...calc,
      };
    });

  const venteMa =
    dc.vente_ma_override !== null && dc.vente_ma_override !== undefined
      ? Number(dc.vente_ma_override)
      : calcMa;
  const venteRoguet =
    dc.vente_roguet_override !== null && dc.vente_roguet_override !== undefined
      ? Number(dc.vente_roguet_override)
      : calcRoguet;

  const interlocuteurs: Entite[] = (bat?.batiment_entites || [])
    .map((be: any) => be.entites)
    .filter(Boolean)
    .sort((a: Entite, b: Entite) => a.nom_complet.localeCompare(b.nom_complet));

  return {
    id: dc.id,
    chantier_id: dc.chantier_id ?? null,
    chantier_numero: dc.chantiers?.numero ?? null,
    chantier_designation: dc.chantiers?.designation ?? null,
    nom: dc.nom,
    batiment_id: dc.batiment_id ?? null,
    batiment_nom: bat?.nom ?? null,
    batiment_adresse: bat?.adresse ?? null,
    batiment_cp: bat?.code_postal ?? null,
    commune_nom: commune?.nom ?? null,
    marche_id: marche?.id ?? null,
    marche_nom: marche?.nom ?? null,
    statut: dc.statut,
    teinte: dc.teinte || '',
    date_facturation: dc.date_facturation ?? null,
    vente_ma_override: dc.vente_ma_override !== null ? Number(dc.vente_ma_override) : null,
    vente_roguet_override: dc.vente_roguet_override !== null ? Number(dc.vente_roguet_override) : null,
    nb_lignes: rawLines.length,
    interlocuteurs: includeLines ? interlocuteurs : undefined,
    lignes: includeLines ? lignes : undefined,
    totaux: {
      calcule_ma: calcMa,
      calcule_roguet: calcRoguet,
      calcule_marge: calcRoguet - calcMa,
      vente_ma: venteMa,
      vente_roguet: venteRoguet,
      marge_roguet: venteRoguet - venteMa,
    },
  };
}

export async function listDeptChantiers(opts?: {
  statut?: string;
  marche_id?: string;
  q?: string;
}): Promise<DeptChantier[]> {
  let req = supabase
    .from('dept_chantiers')
    .select(
      '*, chantiers(numero, designation), batiments(id, nom, communes(id, nom, marches(id, nom))), dept_devis_lignes(id, ordre, quantite, tarif_pour_coef, coefficient, bpu_id, bpu_articles(tarif_ma, tarif_roguet))'
    )
    .order('id', { ascending: false });

  if (opts?.statut && opts.statut !== 'Tous') {
    req = req.eq('statut', opts.statut);
  }
  const rows = throwIfError(await req) || [];
  let list = rows.map((r: any) => formatDeptChantier(r, false));

  if (opts?.marche_id && opts.marche_id !== 'Tous') {
    list = list.filter((d) => String(d.marche_id) === String(opts.marche_id));
  }
  if (opts?.q?.trim()) {
    const q = opts.q.trim().toLowerCase();
    list = list.filter(
      (d) =>
        d.nom.toLowerCase().includes(q) ||
        (d.batiment_nom || '').toLowerCase().includes(q) ||
        (d.commune_nom || '').toLowerCase().includes(q)
    );
  }
  return list;
}

export async function getDeptChantier(id: number): Promise<DeptChantier> {
  const row = throwIfError(
    await supabase
      .from('dept_chantiers')
      .select(
        '*, chantiers(numero, designation), batiments(id, nom, adresse, code_postal, communes(id, nom, marches(id, nom)), batiment_entites(entites(*))), dept_devis_lignes(*, bpu_articles(*))'
      )
      .eq('id', id)
      .single()
  );
  return formatDeptChantier(row, true);
}

export async function createDeptChantier(input: {
  nom: string;
  batiment_id: number | null;
  statut: string;
  teinte: string;
  chantier_id?: number | null;
}): Promise<DeptChantier> {
  const row = throwIfError(
    await supabase
      .from('dept_chantiers')
      .insert({
        nom: input.nom.trim(),
        batiment_id: input.batiment_id,
        statut: input.statut || 'Devis',
        teinte: input.teinte || '',
        chantier_id: input.chantier_id ?? null,
      })
      .select('id')
      .single()
  );
  if (!row) throw new Error('Création du dossier Département échouée');
  return getDeptChantier(row.id);
}

export async function updateDeptChantier(id: number, patch: Record<string, any>): Promise<DeptChantier> {
  throwIfError(await supabase.from('dept_chantiers').update(patch).eq('id', id));
  return getDeptChantier(id);
}

export async function deleteDeptChantier(id: number): Promise<void> {
  throwIfError(await supabase.from('dept_chantiers').delete().eq('id', id));
}

export async function convertDeptToChantier(dept: DeptChantier): Promise<{ chantier: Chantier; dept: DeptChantier }> {
  const created = await createChantier({
    designation: `${dept.batiment_nom ? `${dept.batiment_nom} — ` : ''}${dept.nom}`,
    etat: 'Devis accepté',
    statut_archive: 'Actif',
    montant_marche: Number(dept.totaux.vente_roguet.toFixed(2)),
    commentaire: `Issu du dossier Département #${dept.id}${dept.teinte ? ` · Teinte ${dept.teinte}` : ''}`,
  });
  const updatedDept = await updateDeptChantier(dept.id, { chantier_id: created.id });
  return { chantier: created, dept: updatedDept };
}

export async function addDeptLigne(
  deptChantierId: number,
  input: { nom: string; bpu_id: number | null; quantite: number; tarif_pour_coef: number; coefficient: number }
): Promise<DeptChantier> {
  const { data: existing } = await supabase
    .from('dept_devis_lignes')
    .select('ordre')
    .eq('dept_chantier_id', deptChantierId)
    .order('ordre', { ascending: false })
    .limit(1);
  const nextOrdre = ((existing && existing[0]?.ordre) || 0) + 1;

  throwIfError(
    await supabase.from('dept_devis_lignes').insert({
      dept_chantier_id: deptChantierId,
      ordre: nextOrdre,
      nom: input.nom || '',
      bpu_id: input.bpu_id,
      quantite: input.quantite || 0,
      tarif_pour_coef: input.tarif_pour_coef || 0,
      coefficient: input.coefficient || 0,
    })
  );
  return getDeptChantier(deptChantierId);
}

export async function updateDeptLigne(
  deptChantierId: number,
  lineId: number,
  patch: Record<string, any>
): Promise<DeptChantier> {
  throwIfError(
    await supabase
      .from('dept_devis_lignes')
      .update(patch)
      .eq('id', lineId)
      .eq('dept_chantier_id', deptChantierId)
  );
  return getDeptChantier(deptChantierId);
}

export async function deleteDeptLigne(deptChantierId: number, lineId: number): Promise<DeptChantier> {
  throwIfError(
    await supabase
      .from('dept_devis_lignes')
      .delete()
      .eq('id', lineId)
      .eq('dept_chantier_id', deptChantierId)
  );
  return getDeptChantier(deptChantierId);
}

export async function reorderDeptLignes(
  deptChantierId: number,
  orderedLineIds: number[]
): Promise<DeptChantier> {
  const results = await Promise.all(
    orderedLineIds.map((lineId, idx) =>
      supabase
        .from('dept_devis_lignes')
        .update({ ordre: idx + 1 })
        .eq('id', lineId)
        .eq('dept_chantier_id', deptChantierId)
    )
  );
  for (const res of results) {
    if (res.error) throw new Error(res.error.message);
  }
  return getDeptChantier(deptChantierId);
}

// --- BPU & Référentiel ---
export async function listBpu(opts?: { marche_code?: string; q?: string }): Promise<BpuArticle[]> {
  let req = supabase
    .from('bpu_articles')
    .select('*')
    .order('marche_code', { ascending: true })
    .order('numero_bpu', { ascending: true });

  if (opts?.marche_code && opts.marche_code !== 'Tous') {
    req = req.eq('marche_code', opts.marche_code);
  }
  if (opts?.q?.trim()) {
    const q = opts.q.trim();
    req = req.or(`numero_bpu.ilike.%${q}%,designation.ilike.%${q}%,type.ilike.%${q}%`);
  }
  const rows = throwIfError(await req) || [];
  return rows.map((b: any) => ({
    ...b,
    tarif_ma: Number(b.tarif_ma || 0),
    tarif_ma_remise: Number(b.tarif_ma || 0) * 0.97,
    tarif_roguet: Number(b.tarif_roguet || 0),
  }));
}

export async function createBpu(input: Partial<BpuArticle>): Promise<BpuArticle> {
  const row = throwIfError(
    await supabase
      .from('bpu_articles')
      .insert({
        marche_code: input.marche_code || 'BC',
        numero_bpu: input.numero_bpu || '',
        type: input.type || '',
        designation: input.designation || '',
        unite: input.unite || 'U',
        tarif_ma: input.tarif_ma || 0,
        tarif_roguet: input.tarif_roguet || 0,
      })
      .select('*')
      .single()
  );
  return {
    ...row,
    tarif_ma: Number(row.tarif_ma),
    tarif_ma_remise: Number(row.tarif_ma) * 0.97,
    tarif_roguet: Number(row.tarif_roguet),
  } as BpuArticle;
}

export async function deleteBpu(id: number): Promise<void> {
  throwIfError(await supabase.from('bpu_articles').delete().eq('id', id));
}

export async function listMarches(): Promise<Marche[]> {
  return throwIfError(await supabase.from('marches').select('*').order('nom')) || [];
}

function formatCommune(c: any): Commune {
  return {
    id: c.id,
    nom: c.nom,
    marche_id: c.marche_id ?? null,
    marche_nom: c.marches?.nom || '',
  };
}

export async function listCommunes(): Promise<Commune[]> {
  const rows = throwIfError(
    await supabase.from('communes').select('*, marches(nom)').order('nom')
  );
  return (rows || []).map(formatCommune);
}

export async function createCommune(input: {
  nom: string;
  marche_id: number | null;
}): Promise<Commune> {
  const row = throwIfError(
    await supabase
      .from('communes')
      .insert({
        nom: input.nom.trim(),
        marche_id: input.marche_id ?? null,
      })
      .select('*, marches(nom)')
      .single()
  );
  return formatCommune(row);
}

export async function updateCommune(
  id: number,
  patch: { nom?: string; marche_id?: number | null }
): Promise<Commune> {
  const payload: Record<string, any> = {};
  if (patch.nom !== undefined) payload.nom = patch.nom.trim();
  if (patch.marche_id !== undefined) payload.marche_id = patch.marche_id;
  const row = throwIfError(
    await supabase.from('communes').update(payload).eq('id', id).select('*, marches(nom)').single()
  );
  return formatCommune(row);
}

const BATIMENT_SELECT = '*, communes(id, nom, marches(id, nom)), batiment_entites(entites(*))';

function formatBatiment(b: any): Batiment {
  const entites: Entite[] = (b.batiment_entites || [])
    .map((be: any) => be.entites)
    .filter(Boolean)
    .sort((a: Entite, c: Entite) => (a.nom_complet || '').localeCompare(c.nom_complet || ''));
  return {
    id: b.id,
    nom: b.nom,
    adresse: b.adresse || '',
    code_postal: b.code_postal ?? null,
    commune_id: b.commune_id ?? null,
    commune_nom: b.communes?.nom ?? null,
    marche_id: b.communes?.marches?.id ?? null,
    marche_nom: b.communes?.marches?.nom ?? null,
    entites,
  };
}

export async function listBatiments(): Promise<Batiment[]> {
  const rows = throwIfError(
    await supabase.from('batiments').select(BATIMENT_SELECT).order('nom')
  );
  return (rows || []).map(formatBatiment);
}

export async function createBatiment(input: {
  nom: string;
  adresse?: string;
  code_postal?: number | null;
  commune_id?: number | null;
}): Promise<Batiment> {
  const row = throwIfError(
    await supabase
      .from('batiments')
      .insert({
        nom: input.nom.trim(),
        adresse: (input.adresse || '').trim(),
        code_postal: input.code_postal ?? null,
        commune_id: input.commune_id ?? null,
      })
      .select(BATIMENT_SELECT)
      .single()
  );
  return formatBatiment(row);
}

export async function updateBatiment(
  id: number,
  patch: {
    nom?: string;
    adresse?: string;
    code_postal?: number | null;
    commune_id?: number | null;
  }
): Promise<Batiment> {
  const payload: Record<string, any> = {};
  if (patch.nom !== undefined) payload.nom = patch.nom.trim();
  if (patch.adresse !== undefined) payload.adresse = patch.adresse.trim();
  if (patch.code_postal !== undefined) payload.code_postal = patch.code_postal;
  if (patch.commune_id !== undefined) payload.commune_id = patch.commune_id;
  const row = throwIfError(
    await supabase.from('batiments').update(payload).eq('id', id).select(BATIMENT_SELECT).single()
  );
  return formatBatiment(row);
}

export async function deleteBatiment(id: number): Promise<void> {
  throwIfError(await supabase.from('batiments').delete().eq('id', id));
}

function formatEntite(e: any): Entite {
  return {
    id: e.id,
    nom_complet: e.nom_complet,
    prenom: e.prenom || '',
    nom: e.nom || '',
    fonction: e.fonction || '',
    telephone: e.telephone || '',
    email: e.email || '',
    batiments: (e.batiment_entites || [])
      .map((be: any) => be.batiments)
      .filter(Boolean)
      .sort((a: { nom: string }, b: { nom: string }) => a.nom.localeCompare(b.nom)),
  };
}

export async function listEntites(): Promise<Entite[]> {
  const rows = throwIfError(
    await supabase
      .from('entites')
      .select('*, batiment_entites(batiments(id, nom))')
      .order('nom_complet')
  );
  return (rows || []).map(formatEntite);
}

export async function createEntite(input: {
  prenom?: string;
  nom: string;
  fonction?: string;
  telephone?: string;
  email?: string;
  batiment_ids?: number[];
}): Promise<Entite> {
  const prenom = (input.prenom || '').trim();
  const nom = (input.nom || '').trim();
  const nomComplet = `${prenom} ${nom}`.trim();
  const inserted = throwIfError(
    await supabase
      .from('entites')
      .insert({
        nom_complet: nomComplet,
        prenom,
        nom,
        fonction: (input.fonction || '').trim(),
        telephone: formatPhoneFr(input.telephone),
        email: (input.email || '').trim(),
      })
      .select('id')
      .single()
  );
  if (!inserted) throw new Error('Création du contact échouée');
  if (input.batiment_ids && input.batiment_ids.length > 0) {
    const uniqueIds = Array.from(new Set(input.batiment_ids));
    throwIfError(
      await supabase
        .from('batiment_entites')
        .upsert(
          uniqueIds.map((batiment_id) => ({ batiment_id, entite_id: inserted.id })),
          { onConflict: 'batiment_id,entite_id' }
        )
    );
  }
  const full = throwIfError(
    await supabase
      .from('entites')
      .select('*, batiment_entites(batiments(id, nom))')
      .eq('id', inserted.id)
      .single()
  );
  return formatEntite(full);
}

export async function updateEntite(
  id: number,
  patch: {
    prenom?: string;
    nom?: string;
    fonction?: string;
    telephone?: string;
    email?: string;
  }
): Promise<Entite> {
  const payload: Record<string, any> = {};
  if (patch.prenom !== undefined) payload.prenom = patch.prenom.trim();
  if (patch.nom !== undefined) payload.nom = patch.nom.trim();
  if (patch.fonction !== undefined) payload.fonction = patch.fonction.trim();
  if (patch.telephone !== undefined) payload.telephone = formatPhoneFr(patch.telephone);
  if (patch.email !== undefined) payload.email = patch.email.trim();
  if (patch.prenom !== undefined || patch.nom !== undefined) {
    let p = payload.prenom;
    let n = payload.nom;
    if (p === undefined || n === undefined) {
      const cur = throwIfError(
        await supabase.from('entites').select('prenom, nom').eq('id', id).single()
      );
      if (p === undefined) p = cur?.prenom || '';
      if (n === undefined) n = cur?.nom || '';
    }
    payload.nom_complet = `${String(p || '').trim()} ${String(n || '').trim()}`.trim();
  }
  const row = throwIfError(
    await supabase
      .from('entites')
      .update(payload)
      .eq('id', id)
      .select('*, batiment_entites(batiments(id, nom))')
      .single()
  );
  return formatEntite(row);
}

export async function deleteEntite(id: number): Promise<void> {
  throwIfError(await supabase.from('entites').delete().eq('id', id));
}

export async function linkBatimentEntite(batimentId: number, entiteId: number): Promise<void> {
  throwIfError(
    await supabase
      .from('batiment_entites')
      .upsert(
        { batiment_id: batimentId, entite_id: entiteId },
        { onConflict: 'batiment_id,entite_id' }
      )
  );
}

export async function unlinkBatimentEntite(batimentId: number, entiteId: number): Promise<void> {
  throwIfError(
    await supabase
      .from('batiment_entites')
      .delete()
      .eq('batiment_id', batimentId)
      .eq('entite_id', entiteId)
  );
}

export async function syncEntiteBatiments(entiteId: number, batimentIds: number[]): Promise<void> {
  const existing = throwIfError(
    await supabase.from('batiment_entites').select('batiment_id').eq('entite_id', entiteId)
  ) || [];
  const currentIds = new Set<number>(existing.map((r: any) => Number(r.batiment_id)));
  const targetIds = new Set<number>(batimentIds);

  const toRemove = Array.from(currentIds).filter((id) => !targetIds.has(id));
  const toAdd = Array.from(targetIds).filter((id) => !currentIds.has(id));

  if (toRemove.length > 0) {
    throwIfError(
      await supabase
        .from('batiment_entites')
        .delete()
        .eq('entite_id', entiteId)
        .in('batiment_id', toRemove)
    );
  }
  if (toAdd.length > 0) {
    throwIfError(
      await supabase
        .from('batiment_entites')
        .upsert(
          toAdd.map((batiment_id) => ({ batiment_id, entite_id: entiteId })),
          { onConflict: 'batiment_id,entite_id' }
        )
    );
  }
}

// --- Recherche Globale ---
export async function globalSearch(q: string) {
  const term = q.trim();
  if (!term) {
    return {
      chantiers: [],
      commandes: [],
      taches: [],
      dessins: [],
      deptChantiers: [],
      bpu: [],
      batiments: [],
    };
  }

  const [chRes, cmdRes, tRes, desRes, deptRes, bpuRes, batRes] = await Promise.all([
    supabase
      .from('chantiers')
      .select('id, numero, designation, etat, statut_archive')
      .or(`numero.ilike.%${term}%,designation.ilike.%${term}%`)
      .order('statut_archive', { ascending: true })
      .order('sort_key', { ascending: false })
      .limit(8),
    supabase
      .from('commandes')
      .select('id, article, fournisseur, destination, chantier_id, chantiers(numero, statut_archive)')
      .or(`article.ilike.%${term}%,fournisseur.ilike.%${term}%`)
      .limit(40),
    supabase
      .from('taches')
      .select('id, titre, statut, type, chantier_id, chantiers(statut_archive)')
      .or(`titre.ilike.%${term}%,commentaire.ilike.%${term}%`)
      .limit(40),
    supabase
      .from('dessins')
      .select('id, chantier, annee, dossier')
      .or(`chantier.ilike.%${term}%,dossier.ilike.%${term}%`)
      .limit(6),
    supabase
      .from('dept_chantiers')
      .select('id, nom, statut, batiments(nom)')
      .ilike('nom', `%${term}%`)
      .limit(8),
    supabase
      .from('bpu_articles')
      .select('id, marche_code, numero_bpu, designation, tarif_ma, tarif_roguet')
      .or(`numero_bpu.ilike.%${term}%,designation.ilike.%${term}%`)
      .limit(8),
    supabase
      .from('batiments')
      .select('id, nom, adresse')
      .or(`nom.ilike.%${term}%,adresse.ilike.%${term}%`)
      .limit(6),
  ]);

  return {
    chantiers: chRes.data || [],
    commandes: (cmdRes.data || [])
      .filter((c: any) => isChantierNonArchive(c.chantiers))
      .slice(0, 8)
      .map((c: any) => ({
        id: c.id,
        article: c.article,
        fournisseur: c.fournisseur,
        destination: c.destination,
        chantier_id: c.chantier_id,
        chantier_numero: extractJoinedChantier(c.chantiers)?.numero || null,
      })),
    taches: (tRes.data || [])
      .filter((t: any) => isChantierNonArchive(t.chantiers))
      .slice(0, 8)
      .map((t: any) => ({
        id: t.id,
        titre: t.titre,
        statut: t.statut,
        type: t.type,
        chantier_id: t.chantier_id,
      })),
    dessins: desRes.data || [],
    deptChantiers: (deptRes.data || []).map((d: any) => ({
      ...d,
      batiment_nom: d.batiments?.nom || null,
    })),
    bpu: bpuRes.data || [],
    batiments: batRes.data || [],
  };
}
