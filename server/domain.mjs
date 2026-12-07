export const ETATS_CHANTIER = [
  'Devis accepté',
  'Dessin',
  'Commandes passées',
  'Prêt à Fabriquer',
  'Prêt à Poser',
  'En pose',
  'A facturer',
  'Facturé',
];

export const DESTINATIONS_COMMANDE = ['Fab', 'Pose', 'Fourniture Seul'];

export const STATUTS_LIVRAISON = [
  'À commander',
  'En attente',
  'Livré',
  'Annulé',
];

export const MODES_COMMANDE = [
  { value: 'En attente', label: 'Suivi auto (date)', shortLabel: 'Suivi auto' },
  { value: 'À commander', label: 'À commander', shortLabel: 'À commander' },
  { value: 'Annulé', label: 'Annulée', shortLabel: 'Annulée' },
];

export function normalizeCommandeMode(statut) {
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
];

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
];

export const TYPES_TACHE = [
  'Bureau',
  'Fabrication',
  'Pose',
  'Devis',
  'Prises de côte',
  'Plans',
  'Commande',
];

export const STATUTS_TACHE = [
  'À commencer',
  'En attente',
  'En progression',
  'En pause',
  'Terminé',
];

export const STATUTS_DEPT = [
  'Devis',
  'Accepté',
  'Annulé',
  'Facturé',
  'Archivé',
];

export function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function normalizeFournisseur(name) {
  if (!name) return '';
  const trimmed = String(name).trim();
  if (trimmed === 'Installu') return 'Installux';
  return trimmed;
}

export function computeSortKey(numero) {
  const n = String(numero || '').trim().toUpperCase();
  if (!n) return '0000';
  const match = n.match(/^([A-Z*]+)(\d{2})(\d{2})(.*)$/);
  if (match) {
    const [, prefix, week, year, rest] = match;
    return `${year}${week}${prefix}${rest}`;
  }
  if (n.includes('SAV')) return `9999${n}`;
  return `0001${n}`;
}

export function diffDaysIso(targetIso, refIso = todayIso()) {
  if (!targetIso) return null;
  const a = new Date(`${targetIso.slice(0, 10)}T00:00:00`);
  const b = new Date(`${refIso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((a.getTime() - b.getTime()) / 86400000);
}

export function formatShortDateFr(iso) {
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
export function isCommandeLivree(cmd, refIso = todayIso()) {
  const mode = normalizeCommandeMode(cmd.statut_livraison);
  if (mode === 'Annulé' || mode === 'À commander') return false;
  const daysDiff = diffDaysIso(cmd.date_livraison, refIso);
  return daysDiff !== null && daysDiff <= 0;
}

export function computeCommandeMeta(cmd, refIso = todayIso()) {
  const fournisseur = normalizeFournisseur(cmd.fournisseur);
  const isInstallux = fournisseur.toLowerCase() === 'installux';
  const daysDiff = diffDaysIso(cmd.date_livraison, refIso);
  const mode = normalizeCommandeMode(cmd.statut_livraison);

  let tone = 'neutral';
  let label = '';
  let isLivree = false;
  let effectiveStatut = 'En attente';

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

/**
 * Calcule une ligne de devis Département (BC ou D) exactement comme les formules Notion :
 * - tarif_ma_unitaire = bpu ? bpu.tarif_ma * 0.97 : 0
 * - si tarif_ma_unitaire == 0 -> hors-BPU : total_ma = qu * tarif_pour_coef * coefficient * 0.97, total_roguet = qu * tarif_pour_coef * coefficient
 * - sinon -> total_ma = qu * bpu.tarif_ma * 0.97, total_roguet = qu * bpu.tarif_roguet
 */
export function computeDevisLigne(ligne, bpu = null) {
  const qu = Number(ligne.quantite) || 0;
  const tarifCoef = Number(ligne.tarif_pour_coef) || 0;
  const coef = Number(ligne.coefficient) || 0;
  const bpuTarifMa = bpu ? Number(bpu.tarif_ma) || 0 : 0;
  const bpuTarifRoguet = bpu ? Number(bpu.tarif_roguet) || 0 : 0;

  const tarifMaRemise = bpuTarifMa * 0.97;
  const totalMa =
    tarifMaRemise === 0
      ? qu * tarifCoef * coef * 0.97
      : qu * tarifMaRemise;
  const totalRoguet =
    tarifMaRemise === 0
      ? qu * tarifCoef * coef
      : qu * bpuTarifRoguet;
  const margeRoguet = totalRoguet - totalMa;

  return {
    tarif_ma_remise: tarifMaRemise,
    tarif_roguet_unitaire: bpuTarifRoguet,
    total_ma: totalMa,
    total_roguet: totalRoguet,
    marge_roguet: margeRoguet,
  };
}

/**
 * Retourne "Semaine W - YYYY" selon la norme ISO 8601.
 */
export function computeWeekLabel(dateIso) {
  if (!dateIso) return 'Sans date';
  const d = new Date(`${dateIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return 'Sans date';
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `Semaine ${weekNo} - ${d.getUTCFullYear()}`;
}

export function extractArticleFromNotionNom(nom, numeroChantier = '') {
  const raw = String(nom || '').trim();
  if (!raw) return '';
  if (numeroChantier) {
    const escaped = numeroChantier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^${escaped}\\s*-\\s*`, 'i');
    if (re.test(raw)) return raw.replace(re, '').trim();
  }
  const generic = raw.match(/^[A-Z*]+\d{4}\*?\s*-\s*(.+)$/i);
  if (generic) return generic[1].trim();
  return raw;
}

export function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
