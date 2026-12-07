import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { getDb, ROOT_DIR } from './db.mjs';
import {
  computeCommandeMeta,
  computeDevisLigne,
  computeSortKey,
  computeWeekLabel,
  DESTINATIONS_COMMANDE,
  EQUIPE,
  ETATS_CHANTIER,
  FOURNISSEURS,
  normalizeCommandeMode,
  normalizeFournisseur,
  safeJsonParse,
  STATUTS_DEPT,
  STATUTS_LIVRAISON,
  STATUTS_TACHE,
  todayIso,
  TYPES_TACHE,
} from './domain.mjs';

const PORT = Number(process.env.PORT || 3456);
const MA_BC_DIR =
  process.env.MA_BC_DIR || 'C:\\Users\\jpduheron\\Documents\\Projets\\MA - Bon de Commande';

const db = getDb();
const app = express();

app.use(cors());
app.use(express.json({ limit: '5mb' }));

// --- Pont lecture seule vers MA - Bon de Commande ---
const ALLOWED_BC_ASSETS = {
  'pdf-lib.min.js': 'application/javascript; charset=utf-8',
  'assets.js': 'application/javascript; charset=utf-8',
};

app.get('/ma-bc-assets/:file', (req, res) => {
  const file = req.params.file;
  const contentType = ALLOWED_BC_ASSETS[file];
  if (!contentType) {
    return res.status(404).json({ error: 'Asset non autorisé' });
  }
  const fullPath = path.join(MA_BC_DIR, file);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({
      error: `Fichier introuvable dans MA - Bon de Commande : ${fullPath}`,
    });
  }
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'no-store');
  return res.sendFile(fullPath);
});

app.get('/api/config', (_req, res) => {
  const hasAssets =
    fs.existsSync(path.join(MA_BC_DIR, 'assets.js')) &&
    fs.existsSync(path.join(MA_BC_DIR, 'pdf-lib.min.js'));
  res.json({
    maBcAvailable: hasAssets,
    maBcDir: MA_BC_DIR,
    fournisseurs: FOURNISSEURS,
    equipe: EQUIPE,
    etatsChantier: ETATS_CHANTIER,
    destinationsCommande: DESTINATIONS_COMMANDE,
    statutsLivraison: STATUTS_LIVRAISON,
    typesTache: TYPES_TACHE,
    statutsTache: STATUTS_TACHE,
    statutsDept: STATUTS_DEPT,
  });
});

// --- Helpers d'enrichissement ---
function enrichCommande(row) {
  if (!row) return null;
  const meta = computeCommandeMeta(row);
  return {
    ...row,
    has_bon: Boolean(row.bon_json),
    meta,
  };
}

function enrichPlanning(row) {
  if (!row) return null;
  return {
    ...row,
    equipe: safeJsonParse(row.equipe_json, []),
    semaine_label: computeWeekLabel(row.date_debut),
    prevenu: Boolean(row.prevenu),
  };
}

function enrichDessin(row) {
  if (!row) return null;
  return {
    ...row,
    gammes: safeJsonParse(row.gammes_json, []),
    supports: safeJsonParse(row.supports_json, []),
    environnements: safeJsonParse(row.environnements_json, []),
    types_pose: safeJsonParse(row.types_pose_json, []),
    occultations: safeJsonParse(row.occultations_json, []),
  };
}

function summarizeBon(bon) {
  const modelMap = {
    alu: 'Installux',
    calorifloat: 'Calorifloat',
    sovedys: 'Sovedys',
    vit: 'VIT',
  };
  const fournisseur = normalizeFournisseur(modelMap[bon.model] || bon.supplier?.split('\n')[0] || '');
  let article = '';
  if (bon.model === 'divers') {
    const firstLine = String(bon.freeText || '').split('\n').map((s) => s.trim()).find(Boolean) || '';
    article = firstLine.slice(0, 90) || 'Commande divers';
  } else if (bon.model === 'alu') {
    const refs = (bon.lines || []).filter((l) => l.ref?.trim()).map((l) => l.ref.trim());
    article = refs.length ? `Alu (${refs.slice(0, 3).join(', ')}${refs.length > 3 ? '…' : ''})` : 'Alu';
  } else {
    const count = (bon.lines || []).filter((l) => l.description?.trim() || l.width?.trim()).length;
    article = count ? `Vitrages (${count} repère${count > 1 ? 's' : ''})` : 'Vitrages';
  }
  return { fournisseur, article };
}

// --- Dashboard Cockpit ---
app.get('/api/dashboard', (_req, res) => {
  const today = todayIso();
  const in14DaysDate = new Date();
  in14DaysDate.setDate(in14DaysDate.getDate() + 14);
  const in14Days = in14DaysDate.toISOString().slice(0, 10);

  const etatsCounts = db
    .prepare('SELECT etat, COUNT(*) AS count FROM chantiers GROUP BY etat')
    .all();

  const chantiersIncomplets = db
    .prepare(
      `SELECT id, numero, designation, etat, montant_marche
       FROM chantiers
       WHERE (numero = '' OR montant_marche IS NULL) AND etat != 'Facturé'
       ORDER BY sort_key DESC LIMIT 25`
    )
    .all();

  const commandesIncompletes = db
    .prepare(
      `SELECT c.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation
       FROM commandes c
       LEFT JOIN chantiers ch ON ch.id = c.chantier_id
       WHERE c.statut_livraison != 'Annulé'
         AND (c.date_livraison IS NULL OR c.date_livraison = '' OR c.fournisseur = '')
       ORDER BY c.id DESC LIMIT 50`
    )
    .all()
    .map(enrichCommande)
    .filter((c) => !c.meta.isLivree)
    .slice(0, 25);

  const planningAConfirmer = db
    .prepare(
      `SELECT p.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation
       FROM planning p
       LEFT JOIN chantiers ch ON ch.id = p.chantier_id
       WHERE p.poste != 'Bureau' AND (p.date_debut IS NULL OR p.date_debut = '' OR (p.date_debut >= ? AND p.prevenu = 0))
       ORDER BY COALESCE(p.date_debut, '9999-12-31') ASC LIMIT 25`
    )
    .all(today)
    .map(enrichPlanning);

  const tachesUrgentes = db
    .prepare(
      `SELECT t.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation
       FROM taches t
       LEFT JOIN chantiers ch ON ch.id = t.chantier_id
       WHERE t.statut != 'Terminé'
       ORDER BY CASE WHEN t.date_limite IS NULL THEN 1 ELSE 0 END, t.date_limite ASC, t.id DESC
       LIMIT 30`
    )
    .all()
    .map((t) => ({
      ...t,
      en_retard: Boolean(t.date_limite && t.date_limite < today),
    }));

  const livraisonsProches = db
    .prepare(
      `SELECT c.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation
       FROM commandes c
       LEFT JOIN chantiers ch ON ch.id = c.chantier_id
       WHERE c.statut_livraison NOT IN ('Annulé', 'À commander')
         AND c.date_livraison IS NOT NULL
         AND c.date_livraison >= ?
         AND c.date_livraison <= ?
       ORDER BY c.date_livraison ASC LIMIT 30`
    )
    .all(today, in14Days)
    .map(enrichCommande);

  const planningSemaine = db
    .prepare(
      `SELECT p.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation
       FROM planning p
       LEFT JOIN chantiers ch ON ch.id = p.chantier_id
       WHERE p.date_debut IS NOT NULL AND (p.date_fin >= ? OR p.date_debut >= ?)
       ORDER BY p.date_debut ASC LIMIT 25`
    )
    .all(today, today)
    .map(enrichPlanning);

  const deptActifs = db
    .prepare(
      `SELECT COUNT(*) AS count FROM dept_chantiers WHERE statut IN ('Devis', 'Accepté')`
    )
    .get();

  res.json({
    today,
    etatsCounts,
    deptActifs: deptActifs?.count || 0,
    aCompleter: {
      chantiers: chantiersIncomplets,
      commandes: commandesIncompletes,
      planning: planningAConfirmer,
    },
    tachesUrgentes,
    livraisonsProches,
    planningSemaine,
  });
});

// --- Pôle A : Chantiers ---
app.get('/api/chantiers', (req, res) => {
  const { etat, q } = req.query;
  const where = [];
  const params = [];
  if (etat && etat !== 'Tous') {
    where.push('etat = ?');
    params.push(String(etat));
  }
  if (q) {
    where.push('(numero LIKE ? OR designation LIKE ? OR commentaire LIKE ?)');
    const like = `%${String(q).trim()}%`;
    params.push(like, like, like);
  }
  const sql = `
    SELECT * FROM chantiers
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY sort_key DESC, id DESC
  `;
  const chantiers = db.prepare(sql).all(...params);
  const cmdStmt = db.prepare(
    "SELECT * FROM commandes WHERE chantier_id = ? ORDER BY COALESCE(date_livraison, '9999-12-31') ASC, id ASC"
  );
  const planStmt = db.prepare(
    "SELECT * FROM planning WHERE chantier_id = ? ORDER BY COALESCE(date_debut, '9999-12-31') ASC"
  );
  const tacheCountStmt = db.prepare(
    "SELECT COUNT(*) AS open_count FROM taches WHERE chantier_id = ? AND statut != 'Terminé'"
  );

  const enriched = chantiers.map((ch) => {
    const commandes = cmdStmt.all(ch.id).map(enrichCommande);
    const planning = planStmt.all(ch.id).map(enrichPlanning);
    const { open_count } = tacheCountStmt.get(ch.id);
    const cmdsFab = commandes.filter((c) => c.destination === 'Fab');
    const cmdsPose = commandes.filter((c) => c.destination === 'Pose' || c.destination === 'Fourniture Seul');
    return {
      ...ch,
      fourniture_seul: Boolean(ch.fourniture_seul),
      commandes_fab: cmdsFab,
      commandes_pose: cmdsPose,
      planning,
      taches_ouvertes: open_count,
    };
  });

  res.json(enriched);
});

app.get('/api/chantiers/:id', (req, res) => {
  const ch = db.prepare('SELECT * FROM chantiers WHERE id = ?').get(req.params.id);
  if (!ch) return res.status(404).json({ error: 'Chantier introuvable' });
  const commandes = db
    .prepare('SELECT * FROM commandes WHERE chantier_id = ? ORDER BY created_at DESC, id DESC')
    .all(ch.id)
    .map(enrichCommande);
  const planning = db
    .prepare("SELECT * FROM planning WHERE chantier_id = ? ORDER BY COALESCE(date_debut, '9999-12-31') ASC")
    .all(ch.id)
    .map(enrichPlanning);
  const taches = db
    .prepare('SELECT * FROM taches WHERE chantier_id = ? ORDER BY created_at DESC, id DESC')
    .all(ch.id);
  res.json({
    ...ch,
    fourniture_seul: Boolean(ch.fourniture_seul),
    commandes,
    planning,
    taches,
  });
});

app.post('/api/chantiers', (req, res) => {
  const b = req.body || {};
  const designation = String(b.designation || '').trim();
  if (!designation) return res.status(400).json({ error: 'La désignation est requise.' });
  const numero = String(b.numero || '').trim();
  const row = db
    .prepare(
      `INSERT INTO chantiers (numero, sort_key, designation, etat, montant_marche, fourniture_seul, date_chantier, date_facturation, commentaire)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING *`
    )
    .get(
      numero,
      computeSortKey(numero),
      designation,
      b.etat || 'Devis accepté',
      b.montant_marche !== '' && b.montant_marche !== undefined && b.montant_marche !== null
        ? Number(b.montant_marche)
        : null,
      b.fourniture_seul ? 1 : 0,
      b.date_chantier || null,
      b.date_facturation || null,
      String(b.commentaire || '')
    );
  res.status(201).json({ ...row, fourniture_seul: Boolean(row.fourniture_seul) });
});

app.patch('/api/chantiers/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM chantiers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Chantier introuvable' });
  const b = req.body || {};
  const numero = b.numero !== undefined ? String(b.numero).trim() : existing.numero;
  const updated = db
    .prepare(
      `UPDATE chantiers SET
        numero = ?,
        sort_key = ?,
        designation = ?,
        etat = ?,
        montant_marche = ?,
        fourniture_seul = ?,
        date_chantier = ?,
        date_facturation = ?,
        commentaire = ?,
        updated_at = datetime('now')
       WHERE id = ?
       RETURNING *`
    )
    .get(
      numero,
      computeSortKey(numero),
      b.designation !== undefined ? String(b.designation).trim() : existing.designation,
      b.etat !== undefined ? String(b.etat) : existing.etat,
      b.montant_marche !== undefined
        ? b.montant_marche === '' || b.montant_marche === null
          ? null
          : Number(b.montant_marche)
        : existing.montant_marche,
      b.fourniture_seul !== undefined ? (b.fourniture_seul ? 1 : 0) : existing.fourniture_seul,
      b.date_chantier !== undefined ? b.date_chantier || null : existing.date_chantier,
      b.date_facturation !== undefined ? b.date_facturation || null : existing.date_facturation,
      b.commentaire !== undefined ? String(b.commentaire) : existing.commentaire,
      req.params.id
    );
  res.json({ ...updated, fourniture_seul: Boolean(updated.fourniture_seul) });
});

app.delete('/api/chantiers/:id', (req, res) => {
  db.prepare('DELETE FROM chantiers WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Pôle A : Commandes ---
app.get('/api/commandes', (req, res) => {
  const { chantier_id, destination, fournisseur, statut_livraison, q } = req.query;
  const where = [];
  const params = [];
  if (chantier_id) {
    where.push('c.chantier_id = ?');
    params.push(Number(chantier_id));
  }
  if (destination && destination !== 'Toutes') {
    where.push('c.destination = ?');
    params.push(String(destination));
  }
  if (fournisseur && fournisseur !== 'Tous') {
    where.push('c.fournisseur = ?');
    params.push(String(fournisseur));
  }
  if (q) {
    const like = `%${String(q).trim()}%`;
    where.push('(c.article LIKE ? OR c.nom_complet LIKE ? OR c.fournisseur LIKE ? OR ch.numero LIKE ? OR ch.designation LIKE ?)');
    params.push(like, like, like, like, like);
  }
  const sql = `
    SELECT c.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation, ch.etat AS chantier_etat
    FROM commandes c
    LEFT JOIN chantiers ch ON ch.id = c.chantier_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY COALESCE(c.date_livraison, '9999-12-31') ASC, c.id DESC
  `;
  let list = db.prepare(sql).all(...params).map(enrichCommande);
  if (statut_livraison && statut_livraison !== 'Tous') {
    const target = statut_livraison === 'Reçu' ? 'Livré' : String(statut_livraison);
    list = list.filter((c) => c.meta.effectiveStatut === target);
  }
  const orderWeight = {
    'À commander': 0,
    'En attente': 1,
    Livré: 2,
    Annulé: 3,
  };
  list.sort((a, b) => {
    const wa = orderWeight[a.meta.effectiveStatut] ?? 4;
    const wb = orderWeight[b.meta.effectiveStatut] ?? 4;
    if (wa !== wb) return wa - wb;
    if (a.meta.effectiveStatut === 'Livré') {
      return (b.date_livraison || '').localeCompare(a.date_livraison || '');
    }
    return (a.date_livraison || '9999-12-31').localeCompare(b.date_livraison || '9999-12-31');
  });
  res.json(list);
});

app.post('/api/commandes', (req, res) => {
  const b = req.body || {};
  const article = String(b.article || '').trim();
  if (!article) return res.status(400).json({ error: "L'article est requis." });
  const chantierId = b.chantier_id ? Number(b.chantier_id) : null;
  let chantierNumero = '';
  if (chantierId) {
    const ch = db.prepare('SELECT numero FROM chantiers WHERE id = ?').get(chantierId);
    chantierNumero = ch?.numero || '';
  }
  const fournisseur = normalizeFournisseur(b.fournisseur || '');
  const nomComplet = b.nom_complet || (chantierNumero ? `${chantierNumero} - ${article}` : article);
  const statut = normalizeCommandeMode(b.statut_livraison);
  const recuLe = null;

  const row = db
    .prepare(
      `INSERT INTO commandes (chantier_id, article, nom_complet, fournisseur, destination, date_commande, date_livraison, statut_livraison, recu_le, delai_texte, bon_json, commentaire)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING *`
    )
    .get(
      chantierId,
      article,
      nomComplet,
      fournisseur,
      b.destination || 'Fab',
      b.date_commande || todayIso(),
      b.date_livraison || null,
      statut,
      recuLe,
      String(b.delai_texte || ''),
      b.bon_json ? (typeof b.bon_json === 'string' ? b.bon_json : JSON.stringify(b.bon_json)) : null,
      String(b.commentaire || '')
    );

  const enriched = db
    .prepare(
      `SELECT c.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation, ch.etat AS chantier_etat
       FROM commandes c LEFT JOIN chantiers ch ON ch.id = c.chantier_id WHERE c.id = ?`
    )
    .get(row.id);
  res.status(201).json(enrichCommande(enriched));
});

app.post('/api/commandes/from-bon', (req, res) => {
  const b = req.body || {};
  const bon = b.bon;
  if (!bon || typeof bon !== 'object') {
    return res.status(400).json({ error: 'Objet bon de commande manquant.' });
  }
  const summary = summarizeBon(bon);
  const article = String(b.article || summary.article).trim();
  const fournisseur = normalizeFournisseur(b.fournisseur || summary.fournisseur);
  const chantierId = b.chantier_id ? Number(b.chantier_id) : null;
  let chantierNumero = '';
  if (chantierId) {
    const ch = db.prepare('SELECT numero FROM chantiers WHERE id = ?').get(chantierId);
    chantierNumero = ch?.numero || '';
  }
  const nomComplet = chantierNumero ? `${chantierNumero} - ${article}` : article;
  const bonStr = JSON.stringify(bon);

  if (b.commande_id) {
    const existing = db.prepare('SELECT * FROM commandes WHERE id = ?').get(Number(b.commande_id));
    if (!existing) return res.status(404).json({ error: 'Commande introuvable.' });
    db.prepare(
      `UPDATE commandes SET
        chantier_id = ?,
        article = ?,
        nom_complet = ?,
        fournisseur = ?,
        destination = ?,
        date_commande = ?,
        date_livraison = ?,
        delai_texte = ?,
        bon_json = ?,
        commentaire = ?,
        updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      chantierId,
      article,
      nomComplet,
      fournisseur,
      b.destination || existing.destination,
      bon.date || existing.date_commande,
      b.date_livraison !== undefined ? b.date_livraison || null : existing.date_livraison,
      String(bon.deadline || existing.delai_texte || ''),
      bonStr,
      String(b.commentaire ?? existing.commentaire ?? ''),
      existing.id
    );
    const updated = db
      .prepare(
        `SELECT c.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation, ch.etat AS chantier_etat
         FROM commandes c LEFT JOIN chantiers ch ON ch.id = c.chantier_id WHERE c.id = ?`
      )
      .get(existing.id);
    return res.json(enrichCommande(updated));
  }

  const row = db
    .prepare(
      `INSERT INTO commandes (chantier_id, article, nom_complet, fournisseur, destination, date_commande, date_livraison, statut_livraison, delai_texte, bon_json, commentaire)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id`
    )
    .get(
      chantierId,
      article,
      nomComplet,
      fournisseur,
      b.destination || 'Fab',
      bon.date || todayIso(),
      b.date_livraison || null,
      b.statut_livraison || 'En attente',
      String(bon.deadline || ''),
      bonStr,
      String(b.commentaire || '')
    );

  const created = db
    .prepare(
      `SELECT c.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation, ch.etat AS chantier_etat
       FROM commandes c LEFT JOIN chantiers ch ON ch.id = c.chantier_id WHERE c.id = ?`
    )
    .get(row.id);
  return res.status(201).json(enrichCommande(created));
});

app.patch('/api/commandes/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM commandes WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Commande introuvable' });
  const b = req.body || {};
  const chantierId =
    b.chantier_id !== undefined ? (b.chantier_id ? Number(b.chantier_id) : null) : existing.chantier_id;
  const article = b.article !== undefined ? String(b.article).trim() : existing.article;
  const fournisseur =
    b.fournisseur !== undefined ? normalizeFournisseur(b.fournisseur) : existing.fournisseur;
  const statut =
    b.statut_livraison !== undefined
      ? normalizeCommandeMode(b.statut_livraison)
      : existing.statut_livraison;
  const recuLe = existing.recu_le;

  let nomComplet = b.nom_complet !== undefined ? String(b.nom_complet) : existing.nom_complet;
  if (b.article !== undefined || b.chantier_id !== undefined) {
    const ch = chantierId ? db.prepare('SELECT numero FROM chantiers WHERE id = ?').get(chantierId) : null;
    nomComplet = ch?.numero ? `${ch.numero} - ${article}` : article;
  }

  db.prepare(
    `UPDATE commandes SET
      chantier_id = ?,
      article = ?,
      nom_complet = ?,
      fournisseur = ?,
      destination = ?,
      date_commande = ?,
      date_livraison = ?,
      statut_livraison = ?,
      recu_le = ?,
      delai_texte = ?,
      bon_json = ?,
      commentaire = ?,
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    chantierId,
    article,
    nomComplet,
    fournisseur,
    b.destination !== undefined ? b.destination : existing.destination,
    b.date_commande !== undefined ? b.date_commande || null : existing.date_commande,
    b.date_livraison !== undefined ? b.date_livraison || null : existing.date_livraison,
    statut,
    recuLe,
    b.delai_texte !== undefined ? String(b.delai_texte) : existing.delai_texte,
    b.bon_json !== undefined
      ? b.bon_json
        ? typeof b.bon_json === 'string'
          ? b.bon_json
          : JSON.stringify(b.bon_json)
        : null
      : existing.bon_json,
    b.commentaire !== undefined ? String(b.commentaire) : existing.commentaire,
    req.params.id
  );

  const updated = db
    .prepare(
      `SELECT c.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation, ch.etat AS chantier_etat
       FROM commandes c LEFT JOIN chantiers ch ON ch.id = c.chantier_id WHERE c.id = ?`
    )
    .get(req.params.id);
  res.json(enrichCommande(updated));
});

app.delete('/api/commandes/:id', (req, res) => {
  db.prepare('DELETE FROM commandes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Pôle A : Planning ---
app.get('/api/planning', (req, res) => {
  const { poste, personne } = req.query;
  const where = [];
  const params = [];
  if (poste && poste !== 'Tous') {
    where.push('p.poste = ?');
    params.push(String(poste));
  }
  if (personne && personne !== 'Tous') {
    where.push('p.equipe_json LIKE ?');
    params.push(`%${String(personne)}%`);
  }
  const rows = db
    .prepare(
      `SELECT p.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation, ch.etat AS chantier_etat
       FROM planning p
       LEFT JOIN chantiers ch ON ch.id = p.chantier_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY COALESCE(p.date_debut, '9999-12-31') DESC, p.id DESC`
    )
    .all(...params)
    .map(enrichPlanning);
  res.json(rows);
});

app.post('/api/planning', (req, res) => {
  const b = req.body || {};
  const chantierId = b.chantier_id ? Number(b.chantier_id) : null;
  let nom = String(b.nom || '').trim();
  if (!nom && chantierId) {
    const ch = db.prepare('SELECT numero, designation FROM chantiers WHERE id = ?').get(chantierId);
    if (ch) nom = `${ch.numero ? ch.numero + ' - ' : ''}${ch.designation}`;
  }
  const row = db
    .prepare(
      `INSERT INTO planning (chantier_id, nom, poste, equipe_json, date_debut, date_fin, prevenu, commentaire)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id`
    )
    .get(
      chantierId,
      nom || 'Créneau',
      b.poste || 'Pose',
      JSON.stringify(Array.isArray(b.equipe) ? b.equipe : []),
      b.date_debut || null,
      b.date_fin || b.date_debut || null,
      b.prevenu ? 1 : 0,
      String(b.commentaire || '')
    );
  const full = db
    .prepare(
      `SELECT p.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation, ch.etat AS chantier_etat
       FROM planning p LEFT JOIN chantiers ch ON ch.id = p.chantier_id WHERE p.id = ?`
    )
    .get(row.id);
  res.status(201).json(enrichPlanning(full));
});

app.patch('/api/planning/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM planning WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Créneau introuvable' });
  const b = req.body || {};
  db.prepare(
    `UPDATE planning SET
      chantier_id = ?,
      nom = ?,
      poste = ?,
      equipe_json = ?,
      date_debut = ?,
      date_fin = ?,
      prevenu = ?,
      commentaire = ?
     WHERE id = ?`
  ).run(
    b.chantier_id !== undefined ? (b.chantier_id ? Number(b.chantier_id) : null) : existing.chantier_id,
    b.nom !== undefined ? String(b.nom) : existing.nom,
    b.poste !== undefined ? b.poste : existing.poste,
    b.equipe !== undefined ? JSON.stringify(Array.isArray(b.equipe) ? b.equipe : []) : existing.equipe_json,
    b.date_debut !== undefined ? b.date_debut || null : existing.date_debut,
    b.date_fin !== undefined ? b.date_fin || null : existing.date_fin,
    b.prevenu !== undefined ? (b.prevenu ? 1 : 0) : existing.prevenu,
    b.commentaire !== undefined ? String(b.commentaire) : existing.commentaire,
    req.params.id
  );
  const full = db
    .prepare(
      `SELECT p.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation, ch.etat AS chantier_etat
       FROM planning p LEFT JOIN chantiers ch ON ch.id = p.chantier_id WHERE p.id = ?`
    )
    .get(req.params.id);
  res.json(enrichPlanning(full));
});

app.delete('/api/planning/:id', (req, res) => {
  db.prepare('DELETE FROM planning WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Pôle A : Tâches ---
app.get('/api/taches', (req, res) => {
  const { statut, type, chantier_id, q } = req.query;
  const where = [];
  const params = [];
  if (statut && statut !== 'Tous') {
    where.push('t.statut = ?');
    params.push(String(statut));
  }
  if (type && type !== 'Tous') {
    where.push('t.type = ?');
    params.push(String(type));
  }
  if (chantier_id) {
    where.push('t.chantier_id = ?');
    params.push(Number(chantier_id));
  }
  if (q) {
    const like = `%${String(q).trim()}%`;
    where.push('(t.titre LIKE ? OR t.commentaire LIKE ? OR ch.numero LIKE ? OR ch.designation LIKE ?)');
    params.push(like, like, like, like);
  }
  const today = todayIso();
  const rows = db
    .prepare(
      `SELECT t.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation
       FROM taches t
       LEFT JOIN chantiers ch ON ch.id = t.chantier_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY
         CASE WHEN t.statut = 'Terminé' THEN 1 ELSE 0 END,
         CASE WHEN t.date_limite IS NULL THEN 1 ELSE 0 END,
         t.date_limite ASC,
         t.id DESC`
    )
    .all(...params)
    .map((t) => ({
      ...t,
      en_retard: Boolean(t.statut !== 'Terminé' && t.date_limite && t.date_limite < today),
    }));
  res.json(rows);
});

app.post('/api/taches', (req, res) => {
  const b = req.body || {};
  const titre = String(b.titre || '').trim();
  if (!titre) return res.status(400).json({ error: 'Le titre est requis.' });
  const row = db
    .prepare(
      `INSERT INTO taches (chantier_id, titre, type, statut, date_limite, commentaire)
       VALUES (?, ?, ?, ?, ?, ?)
       RETURNING id`
    )
    .get(
      b.chantier_id ? Number(b.chantier_id) : null,
      titre,
      String(b.type || ''),
      b.statut || 'À commencer',
      b.date_limite || null,
      String(b.commentaire || '')
    );
  const full = db
    .prepare(
      `SELECT t.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation
       FROM taches t LEFT JOIN chantiers ch ON ch.id = t.chantier_id WHERE t.id = ?`
    )
    .get(row.id);
  const today = todayIso();
  res.status(201).json({
    ...full,
    en_retard: Boolean(full.statut !== 'Terminé' && full.date_limite && full.date_limite < today),
  });
});

app.patch('/api/taches/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM taches WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Tâche introuvable' });
  const b = req.body || {};
  db.prepare(
    `UPDATE taches SET
      chantier_id = ?,
      titre = ?,
      type = ?,
      statut = ?,
      date_limite = ?,
      commentaire = ?,
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    b.chantier_id !== undefined ? (b.chantier_id ? Number(b.chantier_id) : null) : existing.chantier_id,
    b.titre !== undefined ? String(b.titre).trim() : existing.titre,
    b.type !== undefined ? String(b.type) : existing.type,
    b.statut !== undefined ? String(b.statut) : existing.statut,
    b.date_limite !== undefined ? b.date_limite || null : existing.date_limite,
    b.commentaire !== undefined ? String(b.commentaire) : existing.commentaire,
    req.params.id
  );
  const full = db
    .prepare(
      `SELECT t.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation
       FROM taches t LEFT JOIN chantiers ch ON ch.id = t.chantier_id WHERE t.id = ?`
    )
    .get(req.params.id);
  const today = todayIso();
  res.json({
    ...full,
    en_retard: Boolean(full.statut !== 'Terminé' && full.date_limite && full.date_limite < today),
  });
});

app.delete('/api/taches/:id', (req, res) => {
  db.prepare('DELETE FROM taches WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Satellites : Dessins & Dr Store ---
app.get('/api/dessins', (req, res) => {
  const { q } = req.query;
  const where = q ? 'WHERE chantier LIKE ? OR dossier LIKE ?' : '';
  const params = q ? [`%${q}%`, `%${q}%`] : [];
  const rows = db
    .prepare(`SELECT * FROM dessins ${where} ORDER BY COALESCE(annee, 0) DESC, chantier ASC`)
    .all(...params)
    .map(enrichDessin);
  res.json(rows);
});

app.post('/api/dessins', (req, res) => {
  const b = req.body || {};
  const chantier = String(b.chantier || '').trim();
  if (!chantier) return res.status(400).json({ error: 'Le nom du chantier est requis.' });
  const row = db
    .prepare(
      `INSERT INTO dessins (chantier, dossier, annee, gammes_json, supports_json, environnements_json, types_pose_json, occultations_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING *`
    )
    .get(
      chantier,
      String(b.dossier || ''),
      b.annee ? Number(b.annee) : null,
      JSON.stringify(b.gammes || []),
      JSON.stringify(b.supports || []),
      JSON.stringify(b.environnements || []),
      JSON.stringify(b.types_pose || []),
      JSON.stringify(b.occultations || [])
    );
  res.status(201).json(enrichDessin(row));
});

app.patch('/api/dessins/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM dessins WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Dessin introuvable' });
  const b = req.body || {};
  const row = db
    .prepare(
      `UPDATE dessins SET
        chantier = ?, dossier = ?, annee = ?,
        gammes_json = ?, supports_json = ?, environnements_json = ?, types_pose_json = ?, occultations_json = ?
       WHERE id = ? RETURNING *`
    )
    .get(
      b.chantier !== undefined ? String(b.chantier) : existing.chantier,
      b.dossier !== undefined ? String(b.dossier) : existing.dossier,
      b.annee !== undefined ? (b.annee ? Number(b.annee) : null) : existing.annee,
      b.gammes !== undefined ? JSON.stringify(b.gammes) : existing.gammes_json,
      b.supports !== undefined ? JSON.stringify(b.supports) : existing.supports_json,
      b.environnements !== undefined ? JSON.stringify(b.environnements) : existing.environnements_json,
      b.types_pose !== undefined ? JSON.stringify(b.types_pose) : existing.types_pose_json,
      b.occultations !== undefined ? JSON.stringify(b.occultations) : existing.occultations_json,
      req.params.id
    );
  res.json(enrichDessin(row));
});

app.delete('/api/dessins/:id', (req, res) => {
  db.prepare('DELETE FROM dessins WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.get('/api/dr-store', (_req, res) => {
  const rows = db.prepare('SELECT * FROM dr_store ORDER BY id DESC').all().map((r) => ({
    ...r,
    recu: Boolean(r.recu),
  }));
  res.json(rows);
});

app.post('/api/dr-store', (req, res) => {
  const b = req.body || {};
  const reference = String(b.reference || '').trim();
  if (!reference) return res.status(400).json({ error: 'La référence est requise.' });
  const row = db
    .prepare(
      `INSERT INTO dr_store (reference, numero_chantier, etat, facturation, prix_total_ht, date_livraison, recu)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`
    )
    .get(
      reference,
      String(b.numero_chantier || ''),
      b.etat || 'Devis',
      String(b.facturation || ''),
      b.prix_total_ht !== '' && b.prix_total_ht !== undefined && b.prix_total_ht !== null ? Number(b.prix_total_ht) : null,
      b.date_livraison || null,
      b.recu ? 1 : 0
    );
  res.status(201).json({ ...row, recu: Boolean(row.recu) });
});

app.patch('/api/dr-store/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM dr_store WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Dossier Dr Store introuvable' });
  const b = req.body || {};
  const row = db
    .prepare(
      `UPDATE dr_store SET
        reference = ?, numero_chantier = ?, etat = ?, facturation = ?,
        prix_total_ht = ?, date_livraison = ?, recu = ?
       WHERE id = ? RETURNING *`
    )
    .get(
      b.reference !== undefined ? String(b.reference) : existing.reference,
      b.numero_chantier !== undefined ? String(b.numero_chantier) : existing.numero_chantier,
      b.etat !== undefined ? String(b.etat) : existing.etat,
      b.facturation !== undefined ? String(b.facturation) : existing.facturation,
      b.prix_total_ht !== undefined
        ? b.prix_total_ht === '' || b.prix_total_ht === null
          ? null
          : Number(b.prix_total_ht)
        : existing.prix_total_ht,
      b.date_livraison !== undefined ? b.date_livraison || null : existing.date_livraison,
      b.recu !== undefined ? (b.recu ? 1 : 0) : existing.recu,
      req.params.id
    );
  res.json({ ...row, recu: Boolean(row.recu) });
});

app.delete('/api/dr-store/:id', (req, res) => {
  db.prepare('DELETE FROM dr_store WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Pôle B : Département ---
function getDeptChantierFull(id) {
  const dc = db
    .prepare(
      `SELECT dc.*,
              b.nom AS batiment_nom, b.adresse AS batiment_adresse, b.code_postal AS batiment_cp,
              c.id AS commune_id, c.nom AS commune_nom,
              m.id AS marche_id, m.nom AS marche_nom
       FROM dept_chantiers dc
       LEFT JOIN batiments b ON b.id = dc.batiment_id
       LEFT JOIN communes c ON c.id = b.commune_id
       LEFT JOIN marches m ON m.id = c.marche_id
       WHERE dc.id = ?`
    )
    .get(id);
  if (!dc) return null;

  const interlocuteurs = dc.batiment_id
    ? db
        .prepare(
          `SELECT e.* FROM entites e
           JOIN batiment_entites be ON be.entite_id = e.id
           WHERE be.batiment_id = ?
           ORDER BY e.nom_complet ASC`
        )
        .all(dc.batiment_id)
    : [];

  const rawLines = db
    .prepare(
      `SELECT l.*, b.numero_bpu, b.type AS bpu_type, b.designation AS bpu_designation,
              b.unite AS bpu_unite, b.tarif_ma AS bpu_tarif_ma, b.tarif_roguet AS bpu_tarif_roguet,
              b.marche_code AS bpu_marche_code
       FROM dept_devis_lignes l
       LEFT JOIN bpu_articles b ON b.id = l.bpu_id
       WHERE l.dept_chantier_id = ?
       ORDER BY l.ordre ASC, l.id ASC`
    )
    .all(dc.id);

  let calcMa = 0;
  let calcRoguet = 0;
  const lignes = rawLines.map((l) => {
    const calc = computeDevisLigne(
      l,
      l.bpu_id ? { tarif_ma: l.bpu_tarif_ma, tarif_roguet: l.bpu_tarif_roguet } : null
    );
    calcMa += calc.total_ma;
    calcRoguet += calc.total_roguet;
    return { ...l, ...calc };
  });

  const venteMa = dc.vente_ma_override !== null && dc.vente_ma_override !== undefined ? dc.vente_ma_override : calcMa;
  const venteRoguet =
    dc.vente_roguet_override !== null && dc.vente_roguet_override !== undefined
      ? dc.vente_roguet_override
      : calcRoguet;

  return {
    ...dc,
    interlocuteurs,
    lignes,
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

app.get('/api/dept/chantiers', (req, res) => {
  const { statut, marche_id, q } = req.query;
  const where = [];
  const params = [];
  if (statut && statut !== 'Tous') {
    where.push('dc.statut = ?');
    params.push(String(statut));
  }
  if (marche_id && marche_id !== 'Tous') {
    where.push('m.id = ?');
    params.push(Number(marche_id));
  }
  if (q) {
    const like = `%${String(q).trim()}%`;
    where.push('(dc.nom LIKE ? OR b.nom LIKE ? OR c.nom LIKE ?)');
    params.push(like, like, like);
  }
  const rows = db
    .prepare(
      `SELECT dc.*,
              b.nom AS batiment_nom,
              c.nom AS commune_nom,
              m.id AS marche_id, m.nom AS marche_nom,
              (SELECT COUNT(*) FROM dept_devis_lignes l WHERE l.dept_chantier_id = dc.id) AS nb_lignes
       FROM dept_chantiers dc
       LEFT JOIN batiments b ON b.id = dc.batiment_id
       LEFT JOIN communes c ON c.id = b.commune_id
       LEFT JOIN marches m ON m.id = c.marche_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY dc.id DESC`
    )
    .all(...params);

  const linesStmt = db.prepare(
    `SELECT l.quantite, l.tarif_pour_coef, l.coefficient, l.bpu_id, b.tarif_ma, b.tarif_roguet
     FROM dept_devis_lignes l LEFT JOIN bpu_articles b ON b.id = l.bpu_id
     WHERE l.dept_chantier_id = ?`
  );

  const enriched = rows.map((r) => {
    let calcMa = 0;
    let calcRoguet = 0;
    for (const l of linesStmt.all(r.id)) {
      const c = computeDevisLigne(l, l.bpu_id ? { tarif_ma: l.tarif_ma, tarif_roguet: l.tarif_roguet } : null);
      calcMa += c.total_ma;
      calcRoguet += c.total_roguet;
    }
    const venteMa = r.vente_ma_override !== null ? r.vente_ma_override : calcMa;
    const venteRoguet = r.vente_roguet_override !== null ? r.vente_roguet_override : calcRoguet;
    return {
      ...r,
      totaux: {
        calcule_ma: calcMa,
        calcule_roguet: calcRoguet,
        vente_ma: venteMa,
        vente_roguet: venteRoguet,
        marge_roguet: venteRoguet - venteMa,
      },
    };
  });
  res.json(enriched);
});

app.get('/api/dept/chantiers/:id', (req, res) => {
  const full = getDeptChantierFull(Number(req.params.id));
  if (!full) return res.status(404).json({ error: 'Dossier Département introuvable' });
  res.json(full);
});

app.post('/api/dept/chantiers', (req, res) => {
  const b = req.body || {};
  const nom = String(b.nom || '').trim();
  if (!nom) return res.status(400).json({ error: 'Le nom est requis.' });
  const row = db
    .prepare(
      `INSERT INTO dept_chantiers (nom, batiment_id, statut, teinte, date_facturation)
       VALUES (?, ?, ?, ?, ?) RETURNING id`
    )
    .get(
      nom,
      b.batiment_id ? Number(b.batiment_id) : null,
      b.statut || 'Devis',
      String(b.teinte || ''),
      b.date_facturation || null
    );
  res.status(201).json(getDeptChantierFull(row.id));
});

app.patch('/api/dept/chantiers/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM dept_chantiers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Dossier introuvable' });
  const b = req.body || {};
  db.prepare(
    `UPDATE dept_chantiers SET
      nom = ?, batiment_id = ?, statut = ?, teinte = ?, date_facturation = ?,
      vente_ma_override = ?, vente_roguet_override = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    b.nom !== undefined ? String(b.nom).trim() : existing.nom,
    b.batiment_id !== undefined ? (b.batiment_id ? Number(b.batiment_id) : null) : existing.batiment_id,
    b.statut !== undefined ? String(b.statut) : existing.statut,
    b.teinte !== undefined ? String(b.teinte) : existing.teinte,
    b.date_facturation !== undefined ? b.date_facturation || null : existing.date_facturation,
    b.vente_ma_override !== undefined
      ? b.vente_ma_override === null || b.vente_ma_override === ''
        ? null
        : Number(b.vente_ma_override)
      : existing.vente_ma_override,
    b.vente_roguet_override !== undefined
      ? b.vente_roguet_override === null || b.vente_roguet_override === ''
        ? null
        : Number(b.vente_roguet_override)
      : existing.vente_roguet_override,
    req.params.id
  );
  res.json(getDeptChantierFull(Number(req.params.id)));
});

app.delete('/api/dept/chantiers/:id', (req, res) => {
  db.prepare('DELETE FROM dept_chantiers WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Lignes de devis Département
app.post('/api/dept/chantiers/:id/lignes', (req, res) => {
  const dcId = Number(req.params.id);
  const dc = db.prepare('SELECT id FROM dept_chantiers WHERE id = ?').get(dcId);
  if (!dc) return res.status(404).json({ error: 'Dossier introuvable' });
  const b = req.body || {};
  const maxRow = db
    .prepare('SELECT COALESCE(MAX(ordre), 0) AS m FROM dept_devis_lignes WHERE dept_chantier_id = ?')
    .get(dcId);
  db.prepare(
    `INSERT INTO dept_devis_lignes (dept_chantier_id, ordre, nom, bpu_id, quantite, tarif_pour_coef, coefficient)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    dcId,
    b.ordre !== undefined ? Number(b.ordre) : (maxRow?.m || 0) + 1,
    String(b.nom || ''),
    b.bpu_id ? Number(b.bpu_id) : null,
    Number(b.quantite) || 0,
    Number(b.tarif_pour_coef) || 0,
    Number(b.coefficient) || 0
  );
  // Aligner automatiquement si l'utilisateur édite les lignes (efface l'override figé Notion)
  db.prepare("UPDATE dept_chantiers SET vente_ma_override = NULL, vente_roguet_override = NULL, updated_at = datetime('now') WHERE id = ?").run(dcId);
  res.status(201).json(getDeptChantierFull(dcId));
});

app.patch('/api/dept/chantiers/:id/lignes/:lineId', (req, res) => {
  const dcId = Number(req.params.id);
  const lineId = Number(req.params.lineId);
  const existing = db
    .prepare('SELECT * FROM dept_devis_lignes WHERE id = ? AND dept_chantier_id = ?')
    .get(lineId, dcId);
  if (!existing) return res.status(404).json({ error: 'Ligne introuvable' });
  const b = req.body || {};
  db.prepare(
    `UPDATE dept_devis_lignes SET
      ordre = ?, nom = ?, bpu_id = ?, quantite = ?, tarif_pour_coef = ?, coefficient = ?
     WHERE id = ?`
  ).run(
    b.ordre !== undefined ? Number(b.ordre) : existing.ordre,
    b.nom !== undefined ? String(b.nom) : existing.nom,
    b.bpu_id !== undefined ? (b.bpu_id ? Number(b.bpu_id) : null) : existing.bpu_id,
    b.quantite !== undefined ? Number(b.quantite) || 0 : existing.quantite,
    b.tarif_pour_coef !== undefined ? Number(b.tarif_pour_coef) || 0 : existing.tarif_pour_coef,
    b.coefficient !== undefined ? Number(b.coefficient) || 0 : existing.coefficient,
    lineId
  );
  db.prepare("UPDATE dept_chantiers SET vente_ma_override = NULL, vente_roguet_override = NULL, updated_at = datetime('now') WHERE id = ?").run(dcId);
  res.json(getDeptChantierFull(dcId));
});

app.delete('/api/dept/chantiers/:id/lignes/:lineId', (req, res) => {
  const dcId = Number(req.params.id);
  db.prepare('DELETE FROM dept_devis_lignes WHERE id = ? AND dept_chantier_id = ?').run(
    Number(req.params.lineId),
    dcId
  );
  db.prepare("UPDATE dept_chantiers SET vente_ma_override = NULL, vente_roguet_override = NULL, updated_at = datetime('now') WHERE id = ?").run(dcId);
  res.json(getDeptChantierFull(dcId));
});

// BPU Catalogue
app.get('/api/dept/bpu', (req, res) => {
  const { marche_code, type, q } = req.query;
  const where = [];
  const params = [];
  if (marche_code && marche_code !== 'Tous') {
    where.push('marche_code = ?');
    params.push(String(marche_code));
  }
  if (type && type !== 'Tous') {
    where.push('type = ?');
    params.push(String(type));
  }
  if (q) {
    const like = `%${String(q).trim()}%`;
    where.push('(numero_bpu LIKE ? OR type LIKE ? OR designation LIKE ?)');
    params.push(like, like, like);
  }
  const rows = db
    .prepare(
      `SELECT *, (tarif_ma * 0.97) AS tarif_ma_remise
       FROM bpu_articles
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY marche_code ASC, numero_bpu ASC`
    )
    .all(...params);
  res.json(rows);
});

app.post('/api/dept/bpu', (req, res) => {
  const b = req.body || {};
  const numeroBpu = String(b.numero_bpu || '').trim();
  if (!numeroBpu) return res.status(400).json({ error: 'Le N° BPU est requis.' });
  const row = db
    .prepare(
      `INSERT INTO bpu_articles (marche_code, numero_bpu, type, designation, unite, tarif_ma, tarif_roguet)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *, (tarif_ma * 0.97) AS tarif_ma_remise`
    )
    .get(
      b.marche_code || 'BC',
      numeroBpu,
      String(b.type || ''),
      String(b.designation || ''),
      String(b.unite || 'U'),
      Number(b.tarif_ma) || 0,
      Number(b.tarif_roguet) || 0
    );
  res.status(201).json(row);
});

app.patch('/api/dept/bpu/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM bpu_articles WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Article BPU introuvable' });
  const b = req.body || {};
  const row = db
    .prepare(
      `UPDATE bpu_articles SET
        marche_code = ?, numero_bpu = ?, type = ?, designation = ?, unite = ?, tarif_ma = ?, tarif_roguet = ?
       WHERE id = ? RETURNING *, (tarif_ma * 0.97) AS tarif_ma_remise`
    )
    .get(
      b.marche_code !== undefined ? b.marche_code : existing.marche_code,
      b.numero_bpu !== undefined ? String(b.numero_bpu) : existing.numero_bpu,
      b.type !== undefined ? String(b.type) : existing.type,
      b.designation !== undefined ? String(b.designation) : existing.designation,
      b.unite !== undefined ? String(b.unite) : existing.unite,
      b.tarif_ma !== undefined ? Number(b.tarif_ma) || 0 : existing.tarif_ma,
      b.tarif_roguet !== undefined ? Number(b.tarif_roguet) || 0 : existing.tarif_roguet,
      req.params.id
    );
  res.json(row);
});

app.delete('/api/dept/bpu/:id', (req, res) => {
  db.prepare('DELETE FROM bpu_articles WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Référentiel Département : Marchés, Communes, Bâtiments, Entités
app.get('/api/dept/marches', (_req, res) => {
  res.json(db.prepare('SELECT * FROM marches ORDER BY nom ASC').all());
});

app.post('/api/dept/marches', (req, res) => {
  const nom = String(req.body?.nom || '').trim();
  if (!nom) return res.status(400).json({ error: 'Nom requis' });
  res.status(201).json(db.prepare('INSERT INTO marches (nom) VALUES (?) RETURNING *').get(nom));
});

app.get('/api/dept/communes', (_req, res) => {
  res.json(
    db
      .prepare(
        `SELECT c.*, m.nom AS marche_nom FROM communes c LEFT JOIN marches m ON m.id = c.marche_id ORDER BY c.nom ASC`
      )
      .all()
  );
});

app.post('/api/dept/communes', (req, res) => {
  const b = req.body || {};
  const nom = String(b.nom || '').trim();
  if (!nom) return res.status(400).json({ error: 'Nom requis' });
  const row = db
    .prepare('INSERT INTO communes (nom, marche_id) VALUES (?, ?) RETURNING *')
    .get(nom, b.marche_id ? Number(b.marche_id) : null);
  res.status(201).json(row);
});

app.get('/api/dept/batiments', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT b.*, c.nom AS commune_nom, m.id AS marche_id, m.nom AS marche_nom
       FROM batiments b
       LEFT JOIN communes c ON c.id = b.commune_id
       LEFT JOIN marches m ON m.id = c.marche_id
       ORDER BY b.nom ASC`
    )
    .all();
  const entStmt = db.prepare(
    `SELECT e.* FROM entites e JOIN batiment_entites be ON be.entite_id = e.id WHERE be.batiment_id = ?`
  );
  res.json(rows.map((r) => ({ ...r, entites: entStmt.all(r.id) })));
});

app.post('/api/dept/batiments', (req, res) => {
  const b = req.body || {};
  const nom = String(b.nom || '').trim();
  if (!nom) return res.status(400).json({ error: 'Nom requis' });
  const row = db
    .prepare('INSERT INTO batiments (nom, adresse, code_postal, commune_id) VALUES (?, ?, ?, ?) RETURNING *')
    .get(nom, String(b.adresse || ''), b.code_postal ? Number(b.code_postal) : null, b.commune_id ? Number(b.commune_id) : null);
  res.status(201).json(row);
});

app.patch('/api/dept/batiments/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM batiments WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Bâtiment introuvable' });
  const b = req.body || {};
  const row = db
    .prepare(
      `UPDATE batiments SET nom = ?, adresse = ?, code_postal = ?, commune_id = ? WHERE id = ? RETURNING *`
    )
    .get(
      b.nom !== undefined ? String(b.nom) : existing.nom,
      b.adresse !== undefined ? String(b.adresse) : existing.adresse,
      b.code_postal !== undefined ? (b.code_postal ? Number(b.code_postal) : null) : existing.code_postal,
      b.commune_id !== undefined ? (b.commune_id ? Number(b.commune_id) : null) : existing.commune_id,
      req.params.id
    );
  res.json(row);
});

app.delete('/api/dept/batiments/:id', (req, res) => {
  db.prepare('DELETE FROM batiments WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.get('/api/dept/entites', (_req, res) => {
  const rows = db.prepare('SELECT * FROM entites ORDER BY nom_complet ASC').all();
  const batStmt = db.prepare(
    `SELECT b.id, b.nom FROM batiments b JOIN batiment_entites be ON be.batiment_id = b.id WHERE be.entite_id = ?`
  );
  res.json(rows.map((r) => ({ ...r, batiments: batStmt.all(r.id) })));
});

app.post('/api/dept/entites', (req, res) => {
  const b = req.body || {};
  const prenom = String(b.prenom || '').trim();
  const nom = String(b.nom || '').trim();
  const nomComplet = String(b.nom_complet || `${prenom} ${nom}`).trim();
  if (!nomComplet) return res.status(400).json({ error: 'Nom requis' });
  const row = db
    .prepare(
      `INSERT INTO entites (nom_complet, prenom, nom, fonction, telephone, email)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING *`
    )
    .get(nomComplet, prenom, nom, String(b.fonction || ''), String(b.telephone || ''), String(b.email || ''));
  if (Array.isArray(b.batiment_ids)) {
    const ins = db.prepare('INSERT OR IGNORE INTO batiment_entites (batiment_id, entite_id) VALUES (?, ?)');
    for (const bid of b.batiment_ids) ins.run(Number(bid), row.id);
  }
  res.status(201).json(row);
});

app.patch('/api/dept/entites/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM entites WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Contact introuvable' });
  const b = req.body || {};
  const prenom = b.prenom !== undefined ? String(b.prenom) : existing.prenom;
  const nom = b.nom !== undefined ? String(b.nom) : existing.nom;
  const nomComplet =
    b.nom_complet !== undefined
      ? String(b.nom_complet)
      : b.prenom !== undefined || b.nom !== undefined
        ? `${prenom} ${nom}`.trim()
        : existing.nom_complet;
  const row = db
    .prepare(
      `UPDATE entites SET nom_complet = ?, prenom = ?, nom = ?, fonction = ?, telephone = ?, email = ?
       WHERE id = ? RETURNING *`
    )
    .get(
      nomComplet,
      prenom,
      nom,
      b.fonction !== undefined ? String(b.fonction) : existing.fonction,
      b.telephone !== undefined ? String(b.telephone) : existing.telephone,
      b.email !== undefined ? String(b.email) : existing.email,
      req.params.id
    );
  if (Array.isArray(b.batiment_ids)) {
    db.prepare('DELETE FROM batiment_entites WHERE entite_id = ?').run(row.id);
    const ins = db.prepare('INSERT OR IGNORE INTO batiment_entites (batiment_id, entite_id) VALUES (?, ?)');
    for (const bid of b.batiment_ids) ins.run(Number(bid), row.id);
  }
  res.json(row);
});

app.delete('/api/dept/entites/:id', (req, res) => {
  db.prepare('DELETE FROM entites WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Recherche globale (Ctrl+K) ---
app.get('/api/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    return res.json({ chantiers: [], commandes: [], taches: [], deptChantiers: [], bpu: [], batiments: [] });
  }
  const like = `%${q}%`;
  const chantiers = db
    .prepare('SELECT id, numero, designation, etat FROM chantiers WHERE numero LIKE ? OR designation LIKE ? ORDER BY sort_key DESC LIMIT 8')
    .all(like, like);
  const commandes = db
    .prepare(
      `SELECT c.id, c.article, c.fournisseur, c.destination, c.chantier_id, ch.numero AS chantier_numero
       FROM commandes c LEFT JOIN chantiers ch ON ch.id = c.chantier_id
       WHERE c.article LIKE ? OR c.fournisseur LIKE ? OR ch.numero LIKE ? LIMIT 8`
    )
    .all(like, like, like);
  const taches = db
    .prepare('SELECT id, titre, statut, type, chantier_id FROM taches WHERE titre LIKE ? OR commentaire LIKE ? LIMIT 8')
    .all(like, like);
  const deptChantiers = db
    .prepare(
      `SELECT dc.id, dc.nom, dc.statut, b.nom AS batiment_nom
       FROM dept_chantiers dc LEFT JOIN batiments b ON b.id = dc.batiment_id
       WHERE dc.nom LIKE ? OR b.nom LIKE ? LIMIT 8`
    )
    .all(like, like);
  const bpu = db
    .prepare('SELECT id, marche_code, numero_bpu, designation, tarif_ma, tarif_roguet FROM bpu_articles WHERE numero_bpu LIKE ? OR designation LIKE ? LIMIT 8')
    .all(like, like);
  const batiments = db
    .prepare('SELECT id, nom, adresse FROM batiments WHERE nom LIKE ? OR adresse LIKE ? LIMIT 6')
    .all(like, like);

  res.json({ chantiers, commandes, taches, deptChantiers, bpu, batiments });
});

// --- Production SPA static ---
const distDir = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/ma-bc-assets/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Modern Alu Suivi API écoute sur http://localhost:${PORT}`);
});
