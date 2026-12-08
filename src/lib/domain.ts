import type { Chantier, Commande, CommandeMeta, PlanningBureauMeta, PlanningItem } from '../types';

export const ETATS_CHANTIER = [
  'Devis accepté',
  'Dessin',
  'Commandes passées',
  'Prêt à Fabriquer',
  'Prêt à Poser',
  'En pose',
  'A facturer',
  'Facturé',
] as const;

export const DESTINATIONS_COMMANDE = ['Fab', 'Pose', 'Fourniture Seul'] as const;

export const POSTES_PLANNING = ['Fabrication', 'Pose', 'Bureau'] as const;

export const STATUTS_LIVRAISON = [
  'À commander',
  'En attente',
  'Livré',
  'Annulé',
] as const;

export const MODES_COMMANDE = [
  { value: 'En attente', label: 'Suivi auto (date)', shortLabel: 'Suivi auto' },
  { value: 'À commander', label: 'À commander', shortLabel: 'À commander' },
  { value: 'Annulé', label: 'Annulée', shortLabel: 'Annulée' },
] as const;

export function normalizeCommandeMode(
  statut?: string | null
): 'En attente' | 'À commander' | 'Annulé' {
  if (statut === 'À commander') return 'À commander';
  if (statut === 'Annulé') return 'Annulé';
  return 'En attente';
}

export const FOURNISSEURS = [
  'Installux',
  'Wicona',
  'VIT',
  'Calorifloat',
  'Sovedys',
  'Alp Verre',
  'Profalux',
  'Griesser',
  'Roma',
  'Foussier',
  'Alb Alu',
  'BVL Serrulac',
  'Sunclear',
  'Bandalux',
  'Almet',
  'Ates MHZ',
  'Kingspan',
  'Dr Store',
] as const;

export const EQUIPE = [
  'Stéphane VEYRES',
  'Loïc',
  'Nicolas SAMUSO',
  'Jonathan HOAREAU',
  'Laurent VEYRES',
  'Willy RICART',
  'Julien DUPRAZ',
  'Djouldé',
  'Salva',
  'Quentin',
  'Dr Store',
] as const;

export const TYPES_TACHE = [
  'Bureau',
  'Fabrication',
  'Pose',
  'Devis',
  'Prises de côte',
  'Plans',
  'Commande',
] as const;

export const STATUTS_TACHE = [
  'À commencer',
  'En attente',
  'En progression',
  'En pause',
  'Terminé',
] as const;

export const PRIORITES_TACHE = ['Basse', 'Normale', 'Haute', 'Urgente'] as const;

export const STATUTS_DEPT = [
  'Devis',
  'Accepté',
  'Annulé',
  'Facturé',
  'Archivé',
] as const;

export const JALONS_CHANTIER = [
  { key: 'prise_cotes', label: 'Prise de cotes effectuée' },
  { key: 'plans_valides', label: 'Plans & dessins validés' },
  { key: 'commandes_recues', label: 'Matières & vitrages reçus' },
  { key: 'fab_ok', label: 'Fabrication atelier terminée' },
  { key: 'pose_ok', label: 'Pose chantier terminée' },
  { key: 'reception', label: 'Réception / Levée des réserves' },
] as const;

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function normalizeFournisseur(name: string | null | undefined): string {
  if (!name) return '';
  const trimmed = String(name).trim();
  if (trimmed === 'Installu') return 'Installux';
  return trimmed;
}

/**
 * Formule Notion exacte : substring(prop("N° Chantiers"), 3) + substring(prop("N° Chantiers"), 1, 3)
 * Exemples : "B4226" -> "2642", "C4124*" -> "24*41", "*SAV" -> "VSA"
 */
export function computeSortKey(numero: string | null | undefined): string {
  const n = String(numero || '').trim();
  return n.substring(3) + n.substring(1, 3);
}

export function diffDaysIso(targetIso: string | null | undefined, refIso = todayIso()): number | null {
  if (!targetIso) return null;
  const a = new Date(`${targetIso.slice(0, 10)}T00:00:00`);
  const b = new Date(`${refIso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((a.getTime() - b.getTime()) / 86400000);
}

export function formatShortDateFr(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

/**
 * Règle métier Modern Alu :
 * - Installux indique une date de "Départ" usine (et non "Livré").
 * - Tous les autres fournisseurs indiquent une date de "Livré".
 * - L'état livré/départ effectué se déduit automatiquement de la date de livraison par rapport au jour J,
 *   sauf si la commande est explicitement "À commander" ou "Annulé".
 */
export function isCommandeLivree(
  cmd: { date_livraison?: string | null; statut_livraison?: string | null },
  refIso = todayIso()
): boolean {
  const mode = normalizeCommandeMode(cmd.statut_livraison);
  if (mode === 'Annulé' || mode === 'À commander') return false;
  const daysDiff = diffDaysIso(cmd.date_livraison, refIso);
  return daysDiff !== null && daysDiff <= 0;
}

export function computeCommandeMeta(
  cmd: { fournisseur?: string | null; date_livraison?: string | null; statut_livraison?: string | null; recu_le?: string | null },
  refIso = todayIso()
): CommandeMeta {
  const fournisseur = normalizeFournisseur(cmd.fournisseur);
  const isInstallux = fournisseur.toLowerCase() === 'installux';
  const daysDiff = diffDaysIso(cmd.date_livraison, refIso);
  const mode = normalizeCommandeMode(cmd.statut_livraison);

  let tone: CommandeMeta['tone'] = 'neutral';
  let label = '';
  let isLivree = false;
  let effectiveStatut: CommandeMeta['effectiveStatut'] = 'En attente';

  if (mode === 'Annulé') {
    effectiveStatut = 'Annulé';
    tone = 'muted';
    label = 'Annulée';
  } else if (mode === 'À commander') {
    effectiveStatut = 'À commander';
    tone = 'amber';
    label = 'À commander';
  } else if (daysDiff === null) {
    effectiveStatut = 'En attente';
    tone = 'amber';
    label = 'Date à déterminer';
  } else if (daysDiff < 0) {
    isLivree = true;
    effectiveStatut = 'Livré';
    tone = 'green';
    label = isInstallux
      ? `Départ depuis ${Math.abs(daysDiff)} j`
      : `Livré depuis ${Math.abs(daysDiff)} j`;
  } else if (daysDiff === 0) {
    isLivree = true;
    effectiveStatut = 'Livré';
    tone = 'green';
    label = isInstallux ? "Départ aujourd'hui" : "Livré aujourd'hui";
  } else {
    effectiveStatut = 'En attente';
    tone = daysDiff <= 3 ? 'blue' : 'neutral';
    const verb = isInstallux ? 'Départ le' : 'Livré le';
    label = `${verb} ${formatShortDateFr(cmd.date_livraison)} (${daysDiff} j)`;
  }

  return {
    fournisseur,
    isInstallux,
    daysDiff,
    isLivree,
    effectiveStatut,
    tone,
    label,
  };
}

export function computeDevisLigne(
  ligne: { quantite?: number | null; tarif_pour_coef?: number | null; coefficient?: number | null },
  bpu: { tarif_ma?: number | null; tarif_roguet?: number | null } | null = null
) {
  const qu = Number(ligne.quantite) || 0;
  const tarifCoef = Number(ligne.tarif_pour_coef) || 0;
  const coef = Number(ligne.coefficient) || 0;
  const bpuTarifMa = bpu ? Number(bpu.tarif_ma) || 0 : 0;
  const bpuTarifRoguet = bpu ? Number(bpu.tarif_roguet) || 0 : 0;

  const tarifMaRemise = bpuTarifMa * 0.97;
  const totalMa = tarifMaRemise === 0 ? qu * tarifCoef * coef * 0.97 : qu * tarifMaRemise;
  const totalRoguet = tarifMaRemise === 0 ? qu * tarifCoef * coef : qu * bpuTarifRoguet;
  const margeRoguet = totalRoguet - totalMa;

  return {
    tarif_ma_remise: tarifMaRemise,
    tarif_roguet_unitaire: bpuTarifRoguet,
    total_ma: totalMa,
    total_roguet: totalRoguet,
    marge_roguet: margeRoguet,
  };
}

export function normalizeSearchText(value: string | null | undefined): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-'’_/]+/g, ' ')
    .toLowerCase()
    .trim();
}

export function matchesSearchTokens(haystack: string, query: string): boolean {
  const qNorm = normalizeSearchText(query);
  if (!qNorm) return true;
  const hNorm = normalizeSearchText(haystack);
  const tokens = qNorm.split(/\s+/).filter(Boolean);
  return tokens.every((t) => hNorm.includes(t));
}

export function getMarcheCodeFromNom(marcheNom: string | null | undefined): 'BC' | 'D' | null {
  const norm = normalizeSearchText(marcheNom);
  if (!norm) return null;
  if (norm.includes('arve') || /^d(\b|\s|-)/.test(norm)) return 'D';
  if (norm.includes('genevois') || /^bc(\b|\s|-)/.test(norm)) return 'BC';
  return null;
}

export function isDevisTextLine(ligne: {
  bpu_id?: number | null;
  quantite?: number | null;
  tarif_pour_coef?: number | null;
  coefficient?: number | null;
}): boolean {
  return (
    !ligne.bpu_id &&
    Number(ligne.quantite || 0) === 0 &&
    Number(ligne.tarif_pour_coef || 0) === 0 &&
    Number(ligne.coefficient || 0) === 0
  );
}

export function getDevisLineCustomNote(ligne: {
  nom?: string | null;
  bpu_designation?: string | null;
}): string {
  const nom = String(ligne.nom || '');
  const official = String(ligne.bpu_designation || '').trim();
  if (official && nom.trim() === official) return '';
  return nom;
}

export function formatPhoneFr(raw: string | null | undefined): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  let compact = trimmed.replace(/[\s.\-()/]+/g, '');
  if (/^(?:\+33|0033)\d{9}$/.test(compact)) {
    compact = '0' + compact.replace(/^(?:\+33|0033)/, '');
  }
  if (/^\d{4,}$/.test(compact)) {
    return compact.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
  }
  return trimmed;
}

export function phoneHref(raw: string | null | undefined): string {
  const formatted = formatPhoneFr(raw);
  return `tel:${formatted.replace(/\s+/g, '')}`;
}

export function computeWeekLabel(dateIso: string | null | undefined): string {
  if (!dateIso) return 'Sans date';
  const d = new Date(`${dateIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return 'Sans date';
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `Semaine ${weekNo} - ${d.getUTCFullYear()}`;
}

function toIsoLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getWeekBoundsIso(refDate = new Date()): {
  mondayIso: string;
  sundayIso: string;
  label: string;
} {
  const monday = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const day = monday.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  monday.setDate(monday.getDate() + diff);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const mondayIso = toIsoLocalDate(monday);
  const sundayIso = toIsoLocalDate(sunday);

  const dUtc = new Date(`${mondayIso}T00:00:00Z`);
  const dayNum = dUtc.getUTCDay() || 7;
  dUtc.setUTCDate(dUtc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dUtc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dUtc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);

  const fmtStart = monday.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
  const fmtEnd = sunday.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
  return {
    mondayIso,
    sundayIso,
    label: `S${weekNo} · ${fmtStart} – ${fmtEnd}`,
  };
}

export function parsePlanningBureauMeta(
  commentaire: string | null | undefined,
  notionId?: string | null
): PlanningBureauMeta {
  const raw = String(commentaire || '').replace(/\r\n/g, '\n');
  const lines = raw.split('\n');
  let isOutlook = Boolean(notionId && String(notionId).startsWith('outlook:'));
  let allDay = false;
  let heureDebut: string | null = null;
  let heureFin: string | null = null;
  let lieu = '';
  let organisateur = '';
  let categories: string[] = [];
  let piecesJointes: string[] = [];
  let calendrier = '';
  const freeLines: string[] = [];

  let inMetaBlock = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === '[OUTLOOK]') {
      isOutlook = true;
      inMetaBlock = true;
      continue;
    }
    if (trimmed === '[RDV]') {
      inMetaBlock = true;
      continue;
    }

    if (inMetaBlock) {
      if (trimmed === '') {
        inMetaBlock = false;
        continue;
      }
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx > 0) {
        const key = trimmed.slice(0, colonIdx).trim().toLowerCase();
        const val = trimmed.slice(colonIdx + 1).trim();
        if (key === 'calendrier') {
          calendrier = val;
          continue;
        }
        if (key === 'all_day') {
          allDay = val.toLowerCase() === 'true' || val === '1' || val.toLowerCase() === 'oui';
          continue;
        }
        if (key === 'heure_debut') {
          heureDebut = val || null;
          continue;
        }
        if (key === 'heure_fin') {
          heureFin = val || null;
          continue;
        }
        if (key === 'lieu') {
          lieu = val;
          continue;
        }
        if (key === 'organisateur') {
          organisateur = val;
          continue;
        }
        if (key === 'categories') {
          categories = val
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean);
          continue;
        }
        if (key === 'pieces_jointes') {
          piecesJointes = val
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean);
          continue;
        }
      }
      inMetaBlock = false;
    }

    if (trimmed || freeLines.length > 0) {
      freeLines.push(line);
    }
  }

  let horaireLabel: string | null = null;
  if (allDay) {
    horaireLabel = 'Journée entière';
  } else if (heureDebut && heureFin && heureFin !== heureDebut) {
    horaireLabel = `${heureDebut} → ${heureFin}`;
  } else if (heureDebut) {
    horaireLabel = heureDebut;
  }

  return {
    isOutlook,
    allDay,
    heureDebut,
    heureFin,
    horaireLabel,
    lieu,
    organisateur,
    categories,
    piecesJointes,
    calendrier,
    notes: freeLines.join('\n').trim(),
  };
}

export function formatPlanningBureauCommentaire(input: {
  allDay?: boolean;
  heureDebut?: string;
  heureFin?: string;
  lieu?: string;
  notes?: string;
}): string {
  const lines = ['[RDV]', `all_day: ${input.allDay ? 'true' : 'false'}`];
  if (!input.allDay) {
    if (input.heureDebut?.trim()) lines.push(`heure_debut: ${input.heureDebut.trim()}`);
    if (input.heureFin?.trim()) lines.push(`heure_fin: ${input.heureFin.trim()}`);
  }
  if (input.lieu?.trim()) {
    lines.push(`lieu: ${input.lieu.trim().replace(/\s+/g, ' ')}`);
  }
  const cleanNotes = (input.notes || '').trim();
  if (cleanNotes) {
    lines.push('');
    lines.push(cleanNotes);
  }
  return lines.join('\n');
}

export function getPosteBadgeClass(poste: string): 'purple' | 'blue' | 'amber' | 'neutral' {
  if (poste === 'Fabrication') return 'purple';
  if (poste === 'Pose') return 'blue';
  if (poste === 'Bureau') return 'amber';
  return 'neutral';
}

export function getCalendarCategoryTone(cat: string): 'red' | 'green' | 'amber' | 'muted' | 'neutral' {
  const norm = normalizeSearchText(cat);
  if (!norm) return 'neutral';
  if (norm.includes('obligatoire') || norm.includes('important') || norm.includes('urgent')) return 'red';
  if (norm.includes('non convoque')) return 'muted';
  if (norm.includes('convoque')) return 'green';
  return 'amber';
}

export function sortPlanningItemsForDay(a: PlanningItem, b: PlanningItem): number {
  const aIsBureau = a.poste === 'Bureau' ? 0 : 1;
  const bIsBureau = b.poste === 'Bureau' ? 0 : 1;
  if (aIsBureau !== bIsBureau) return aIsBureau - bIsBureau;

  if (a.poste === 'Bureau' && b.poste === 'Bureau') {
    const aAllDay = a.bureauMeta?.allDay ? 0 : 1;
    const bAllDay = b.bureauMeta?.allDay ? 0 : 1;
    if (aAllDay !== bAllDay) return aAllDay - bAllDay;
    const aTime = a.bureauMeta?.heureDebut || '99:99';
    const bTime = b.bureauMeta?.heureDebut || '99:99';
    if (aTime !== bTime) return aTime.localeCompare(bTime);
  }

  return a.nom.localeCompare(b.nom, 'fr');
}

export interface LotReadiness {
  totalCount: number;
  receivedCount: number;
  missingDateCount: number;
  lateCount: number;
  allGreen: boolean;
  greenDate: string | null;
  expectedGreenDate: string | null;
  nextPendingDate: string | null;
  status: 'empty' | 'green' | 'late' | 'tbd' | 'pending';
}

export interface ChantierReadiness {
  fab: LotReadiness;
  pose: LotReadiness;
  suggestedEtat: string | null;
  suggestedReason: string | null;
  chronoDate: string | null;
}

export function getCommandeChronoDate(c: Commande): string | null {
  return c.date_livraison || c.recu_le || null;
}

export function computeLotReadiness(commandes: Commande[]): LotReadiness {
  const active = commandes.filter((c) => c.statut_livraison !== 'Annulé');
  if (active.length === 0) {
    return {
      totalCount: 0,
      receivedCount: 0,
      missingDateCount: 0,
      lateCount: 0,
      allGreen: false,
      greenDate: null,
      expectedGreenDate: null,
      nextPendingDate: null,
      status: 'empty',
    };
  }

  const received = active.filter((c) => c.meta.isLivree);
  const pending = active.filter((c) => !c.meta.isLivree);
  const allGreen = pending.length === 0;
  const missingDateCount = pending.filter((c) => !c.date_livraison).length;
  const lateCount = 0;

  let greenDate: string | null = null;
  let expectedGreenDate: string | null = null;
  let nextPendingDate: string | null = null;

  if (allGreen) {
    const dates = active
      .map((c) => c.date_livraison || c.recu_le)
      .filter((d): d is string => Boolean(d))
      .sort();
    greenDate = dates.length > 0 ? dates[dates.length - 1] : null;
  } else {
    const pendingDates = pending
      .map((c) => c.date_livraison)
      .filter((d): d is string => Boolean(d))
      .sort();
    nextPendingDate = pendingDates.length > 0 ? pendingDates[0] : null;

    if (missingDateCount === 0) {
      const allDates = active
        .map((c) => c.date_livraison || c.recu_le)
        .filter((d): d is string => Boolean(d))
        .sort();
      expectedGreenDate = allDates.length > 0 ? allDates[allDates.length - 1] : null;
    }
  }

  const status: LotReadiness['status'] = allGreen
    ? 'green'
    : missingDateCount > 0
      ? 'tbd'
      : 'pending';

  return {
    totalCount: active.length,
    receivedCount: received.length,
    missingDateCount,
    lateCount,
    allGreen,
    greenDate,
    expectedGreenDate,
    nextPendingDate,
    status,
  };
}

export function getChantierChronoDate(
  readiness: Pick<ChantierReadiness, 'fab' | 'pose'>,
  destFilter: 'Toutes' | 'Fab' | 'Pose' = 'Toutes'
): string | null {
  const lots =
    destFilter === 'Fab'
      ? [readiness.fab]
      : destFilter === 'Pose'
        ? [readiness.pose]
        : [readiness.fab, readiness.pose];
  const activeLots = lots.filter((l) => l.totalCount > 0);
  if (activeLots.length === 0) return null;

  if (activeLots.some((l) => l.missingDateCount > 0)) {
    const greenDates = activeLots
      .filter((l) => l.allGreen && l.greenDate)
      .map((l) => l.greenDate as string)
      .sort();
    return greenDates.length > 0 ? greenDates[greenDates.length - 1] : null;
  }

  const dates = activeLots
    .map((l) => (l.allGreen ? l.greenDate : l.expectedGreenDate))
    .filter((d): d is string => Boolean(d))
    .sort();
  return dates.length > 0 ? dates[dates.length - 1] : null;
}

export function computeChantierReadiness(ch: Chantier): ChantierReadiness {
  const fab = computeLotReadiness(ch.commandes_fab || []);
  const pose = computeLotReadiness(ch.commandes_pose || []);

  let suggestedEtat: string | null = null;
  let suggestedReason: string | null = null;

  if (ch.etat === 'Commandes passées' && fab.allGreen) {
    suggestedEtat = 'Prêt à Fabriquer';
    suggestedReason = 'Toutes les commandes Fab sont au vert';
  } else if (ch.etat === 'Commandes passées' && fab.totalCount === 0 && pose.allGreen) {
    suggestedEtat = 'Prêt à Poser';
    suggestedReason = 'Toutes les commandes Pose sont au vert';
  } else if (ch.etat === 'Prêt à Fabriquer' && pose.allGreen) {
    suggestedEtat = 'Prêt à Poser';
    suggestedReason = 'Toutes les commandes Pose sont au vert';
  }

  const chronoDate = getChantierChronoDate({ fab, pose }, 'Toutes');

  return {
    fab,
    pose,
    suggestedEtat,
    suggestedReason,
    chronoDate,
  };
}

const CHANTIER_SUGGEST_STOPWORDS = new Set([
  'dept74',
  'departement',
  '74',
  'college',
  'ecole',
  'lycee',
  'villa',
  'chalet',
  'residence',
  'appart',
  'logement',
  'porte',
  'vitrage',
  'vitrages',
  'verriere',
  'menuiserie',
  'menuiseries',
  'alu',
  'fourniture',
  'seul',
  'sas',
  'accueil',
  'salle',
  'polyvalente',
  'reunion',
  'chantier',
  'rdv',
  'convoque',
  'non',
  'devis',
  'travaux',
  'lot',
  'ets',
  'modern',
  'sci',
  'sav',
  'mr',
  'mme',
  'les',
  'des',
  'aux',
  'pour',
  'avec',
  'sur',
  'dans',
  'par',
  'rue',
  'impasse',
  'avenue',
  'route',
  'chez',
  'fin',
  'matinee',
]);

function hasWordBoundary(haystackNorm: string, needleNorm: string): boolean {
  if (!haystackNorm || !needleNorm) return false;
  const escaped = needleNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(haystackNorm);
}

export function suggestChantierForBureauRdv(
  chantiers: Chantier[],
  input: { nom?: string; lieu?: string; notes?: string }
): Chantier | null {
  const actifs = chantiers.filter((c) => c.statut_archive !== 'Archivé');
  if (actifs.length === 0) return null;

  const nomNorm = normalizeSearchText(input.nom);
  const lieuNorm = normalizeSearchText(input.lieu);
  const notesNorm = normalizeSearchText((input.notes || '').slice(0, 2000));
  const fullNorm = `${nomNorm} ${lieuNorm} ${notesNorm}`.trim();
  if (!fullNorm) return null;

  const numMatches = actifs.filter((c) => {
    const rawNum = String(c.numero || '').trim();
    if (!rawNum || rawNum.toUpperCase() === '*SAV') return false;
    const numNorm = normalizeSearchText(rawNum);
    return numNorm.length >= 4 && /\d/.test(numNorm) && hasWordBoundary(fullNorm, numNorm);
  });
  if (numMatches.length === 1) return numMatches[0];

  const scored: { score: number; ch: Chantier }[] = [];
  for (const ch of actifs) {
    const rawDesig = String(ch.designation || '').trim();
    const desigNorm = normalizeSearchText(rawDesig);
    if (!desigNorm) continue;

    const allTokens = desigNorm.split(/\s+/).filter(Boolean);
    const distinctiveTokens: string[] = [];
    const seen = new Set<string>();
    for (const tok of allTokens) {
      if (tok.length >= 3 && !/^\d+$/.test(tok) && !CHANTIER_SUGGEST_STOPWORDS.has(tok) && !seen.has(tok)) {
        seen.add(tok);
        distinctiveTokens.push(tok);
      }
    }
    if (distinctiveTokens.length === 0) continue;

    const numTokens = allTokens.filter((t) => /^\d+$/.test(t) && t !== '74');

    let score = 0;
    if (hasWordBoundary(nomNorm, desigNorm)) score += 100;
    else if (hasWordBoundary(notesNorm, desigNorm) || hasWordBoundary(lieuNorm, desigNorm)) score += 60;

    let primaryHits = 0;
    let secondaryHits = 0;
    let fullHits = 0;
    for (const tok of distinctiveTokens) {
      const inNom = hasWordBoundary(nomNorm, tok);
      const inNotes = hasWordBoundary(notesNorm, tok);
      const inLieu = hasWordBoundary(lieuNorm, tok);
      if (inNom) {
        score += 22;
        primaryHits += 1;
      } else if (inNotes) {
        score += 8;
        secondaryHits += 1;
      } else if (inLieu) {
        score += 4;
        secondaryHits += 1;
      }
      if (inNom || inNotes || inLieu) fullHits += 1;
    }

    if (primaryHits === 0 && secondaryHits < 2) continue;
    if (primaryHits > 0) score += 35;
    if (fullHits === distinctiveTokens.length && (primaryHits >= 1 || fullHits >= 2)) score += 20;

    for (const numTok of numTokens) {
      if (
        hasWordBoundary(nomNorm, numTok) ||
        hasWordBoundary(fullNorm, `villa ${numTok}`) ||
        hasWordBoundary(fullNorm, `appart ${numTok}`) ||
        hasWordBoundary(fullNorm, `logement ${numTok}`)
      ) {
        score += 25;
        break;
      }
    }

    if (score >= 45) scored.push({ score, ch });
  }

  if (scored.length === 0) return null;
  scored.sort((a, b) => b.score - a.score);
  if (scored.length >= 2 && scored[0].score - scored[1].score < 15) return null;
  return scored[0].ch;
}
