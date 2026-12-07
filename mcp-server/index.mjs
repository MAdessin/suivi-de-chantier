import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { getDb } from '../server/db.mjs';
import {
  computeCommandeMeta,
  computeDevisLigne,
  computeSortKey,
  computeWeekLabel,
  normalizeFournisseur,
  safeJsonParse,
  todayIso,
} from '../server/domain.mjs';

const db = getDb();

const server = new McpServer({
  name: 'modern-alu-suivi',
  version: '1.0.0',
});

function jsonResult(data) {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
  };
}

// 1. lister_chantiers
server.tool(
  'lister_chantiers',
  'Liste les chantiers Modern Alu avec filtrage optionnel par état ou recherche texte.',
  {
    etat: z.string().optional().describe('Ex: Devis accepté, Dessin, Commandes passées, Prêt à Fabriquer, Prêt à Poser, En pose, A facturer, Facturé'),
    recherche: z.string().optional().describe('Recherche dans numéro, désignation ou commentaire'),
  },
  async ({ etat, recherche }) => {
    const where = [];
    const params = [];
    if (etat) {
      where.push('etat = ?');
      params.push(etat);
    }
    if (recherche) {
      const like = `%${recherche.trim()}%`;
      where.push('(numero LIKE ? OR designation LIKE ? OR commentaire LIKE ?)');
      params.push(like, like, like);
    }
    const rows = db
      .prepare(
        `SELECT id, numero, designation, etat, montant_marche, fourniture_seul, date_chantier, date_facturation, commentaire
         FROM chantiers ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
         ORDER BY sort_key DESC, id DESC`
      )
      .all(...params);
    return jsonResult(rows);
  }
);

// 2. detail_chantier
server.tool(
  'detail_chantier',
  'Récupère le détail complet d’un chantier (commandes Fab/Pose avec règle Installux, planning et tâches) par ID ou numéro (ex: A3925).',
  {
    id: z.number().int().optional(),
    numero: z.string().optional().describe('Numéro du chantier, ex: A3925'),
  },
  async ({ id, numero }) => {
    let ch = null;
    if (id !== undefined) {
      ch = db.prepare('SELECT * FROM chantiers WHERE id = ?').get(id);
    } else if (numero) {
      ch = db.prepare('SELECT * FROM chantiers WHERE UPPER(numero) = UPPER(?)').get(numero.trim());
    }
    if (!ch) return jsonResult({ error: 'Chantier introuvable' });

    const commandes = db
      .prepare("SELECT * FROM commandes WHERE chantier_id = ? ORDER BY COALESCE(date_livraison, '9999-12-31') ASC")
      .all(ch.id)
      .map((c) => ({ ...c, meta: computeCommandeMeta(c) }));
    const planning = db
      .prepare("SELECT * FROM planning WHERE chantier_id = ? ORDER BY COALESCE(date_debut, '9999-12-31') ASC")
      .all(ch.id)
      .map((p) => ({
        ...p,
        equipe: safeJsonParse(p.equipe_json, []),
        semaine_label: computeWeekLabel(p.date_debut),
        prevenu: Boolean(p.prevenu),
      }));
    const taches = db.prepare('SELECT * FROM taches WHERE chantier_id = ?').all(ch.id);

    return jsonResult({ ...ch, fourniture_seul: Boolean(ch.fourniture_seul), commandes, planning, taches });
  }
);

// 3. creer_ou_maj_chantier
server.tool(
  'creer_ou_maj_chantier',
  'Crée un nouveau chantier ou met à jour un chantier existant (par id).',
  {
    id: z.number().int().optional(),
    numero: z.string().optional(),
    designation: z.string().optional(),
    etat: z.string().optional(),
    montant_marche: z.number().optional(),
    fourniture_seul: z.boolean().optional(),
    date_facturation: z.string().optional(),
    commentaire: z.string().optional(),
  },
  async (args) => {
    if (args.id !== undefined) {
      const existing = db.prepare('SELECT * FROM chantiers WHERE id = ?').get(args.id);
      if (!existing) return jsonResult({ error: 'Chantier introuvable' });
      const numero = args.numero !== undefined ? args.numero.trim() : existing.numero;
      const updated = db
        .prepare(
          `UPDATE chantiers SET
            numero = ?, sort_key = ?, designation = ?, etat = ?, montant_marche = ?,
            fourniture_seul = ?, date_facturation = ?, commentaire = ?, updated_at = datetime('now')
           WHERE id = ? RETURNING *`
        )
        .get(
          numero,
          computeSortKey(numero),
          args.designation ?? existing.designation,
          args.etat ?? existing.etat,
          args.montant_marche !== undefined ? args.montant_marche : existing.montant_marche,
          args.fourniture_seul !== undefined ? (args.fourniture_seul ? 1 : 0) : existing.fourniture_seul,
          args.date_facturation !== undefined ? args.date_facturation : existing.date_facturation,
          args.commentaire !== undefined ? args.commentaire : existing.commentaire,
          args.id
        );
      return jsonResult(updated);
    }

    if (!args.designation) return jsonResult({ error: 'designation est requis pour créer un chantier' });
    const numero = (args.numero || '').trim();
    const created = db
      .prepare(
        `INSERT INTO chantiers (numero, sort_key, designation, etat, montant_marche, fourniture_seul, date_facturation, commentaire)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
      )
      .get(
        numero,
        computeSortKey(numero),
        args.designation.trim(),
        args.etat || 'Devis accepté',
        args.montant_marche ?? null,
        args.fourniture_seul ? 1 : 0,
        args.date_facturation || null,
        args.commentaire || ''
      );
    return jsonResult(created);
  }
);

// 4. lister_commandes
server.tool(
  'lister_commandes',
  'Liste les commandes fournisseurs avec filtres (chantier_id, destination, fournisseur, statut_livraison, en_retard_seulement).',
  {
    chantier_id: z.number().int().optional(),
    destination: z.string().optional().describe('Fab, Pose, ou Fourniture Seul'),
    fournisseur: z.string().optional(),
    statut_livraison: z.string().optional().describe('À commander, En attente, Livré, Annulé'),
    en_retard_seulement: z.boolean().optional(),
  },
  async ({ chantier_id, destination, fournisseur, statut_livraison, en_retard_seulement }) => {
    const where = [];
    const params = [];
    if (chantier_id !== undefined) {
      where.push('c.chantier_id = ?');
      params.push(chantier_id);
    }
    if (destination) {
      where.push('c.destination = ?');
      params.push(destination);
    }
    if (fournisseur) {
      where.push('c.fournisseur LIKE ?');
      params.push(`%${fournisseur}%`);
    }
    const rows = db
      .prepare(
        `SELECT c.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation
         FROM commandes c LEFT JOIN chantiers ch ON ch.id = c.chantier_id
         ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
         ORDER BY COALESCE(c.date_livraison, '9999-12-31') ASC, c.id DESC`
      )
      .all(...params)
      .map((c) => ({ ...c, meta: computeCommandeMeta(c) }));

    let filtered = rows;
    if (statut_livraison) {
      const target = statut_livraison === 'Reçu' ? 'Livré' : statut_livraison;
      filtered = filtered.filter((r) => r.meta.effectiveStatut === target);
    }
    if (en_retard_seulement) {
      filtered = filtered.filter((r) => r.meta.tone === 'red');
    }
    return jsonResult(filtered);
  }
);

// 5. creer_commande
server.tool(
  'creer_commande',
  'Crée une commande fournisseur liée à un chantier (par chantier_id ou numero_chantier).',
  {
    chantier_id: z.number().int().optional(),
    numero_chantier: z.string().optional(),
    article: z.string(),
    fournisseur: z.string().optional(),
    destination: z.enum(['Fab', 'Pose', 'Fourniture Seul']).default('Fab'),
    date_livraison: z.string().optional().describe('Format YYYY-MM-DD'),
    statut_livraison: z.enum(['À commander', 'En attente', 'Reçu', 'Retard', 'Annulé']).default('En attente'),
    commentaire: z.string().optional(),
  },
  async (args) => {
    let chantier = null;
    if (args.chantier_id !== undefined) {
      chantier = db.prepare('SELECT id, numero FROM chantiers WHERE id = ?').get(args.chantier_id);
    } else if (args.numero_chantier) {
      chantier = db.prepare('SELECT id, numero FROM chantiers WHERE UPPER(numero) = UPPER(?)').get(args.numero_chantier.trim());
    }
    const fournisseur = normalizeFournisseur(args.fournisseur || '');
    const nomComplet = chantier?.numero ? `${chantier.numero} - ${args.article}` : args.article;
    const recuLe = args.statut_livraison === 'Reçu' ? todayIso() : null;
    const row = db
      .prepare(
        `INSERT INTO commandes (chantier_id, article, nom_complet, fournisseur, destination, date_commande, date_livraison, statut_livraison, recu_le, commentaire)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
      )
      .get(
        chantier?.id || null,
        args.article,
        nomComplet,
        fournisseur,
        args.destination,
        todayIso(),
        args.date_livraison || null,
        args.statut_livraison,
        recuLe,
        args.commentaire || ''
      );
    return jsonResult({ ...row, meta: computeCommandeMeta(row) });
  }
);

// 6. maj_commande
server.tool(
  'maj_commande',
  'Met à jour une commande (ex: passer statut_livraison à Reçu, modifier date_livraison ou destination).',
  {
    id: z.number().int(),
    statut_livraison: z.enum(['À commander', 'En attente', 'Reçu', 'Retard', 'Annulé']).optional(),
    date_livraison: z.string().optional(),
    fournisseur: z.string().optional(),
    destination: z.enum(['Fab', 'Pose', 'Fourniture Seul']).optional(),
    commentaire: z.string().optional(),
  },
  async (args) => {
    const existing = db.prepare('SELECT * FROM commandes WHERE id = ?').get(args.id);
    if (!existing) return jsonResult({ error: 'Commande introuvable' });
    const statut = args.statut_livraison ?? existing.statut_livraison;
    const recuLe = statut === 'Reçu' ? existing.recu_le || todayIso() : null;
    const row = db
      .prepare(
        `UPDATE commandes SET
          statut_livraison = ?, date_livraison = ?, fournisseur = ?, destination = ?, recu_le = ?, commentaire = ?, updated_at = datetime('now')
         WHERE id = ? RETURNING *`
      )
      .get(
        statut,
        args.date_livraison !== undefined ? args.date_livraison : existing.date_livraison,
        args.fournisseur !== undefined ? normalizeFournisseur(args.fournisseur) : existing.fournisseur,
        args.destination ?? existing.destination,
        recuLe,
        args.commentaire !== undefined ? args.commentaire : existing.commentaire,
        args.id
      );
    return jsonResult({ ...row, meta: computeCommandeMeta(row) });
  }
);

// 7. lister_taches
server.tool(
  'lister_taches',
  'Liste les tâches avec filtres (statut, type, chantier_id).',
  {
    statut: z.string().optional(),
    type: z.string().optional(),
    chantier_id: z.number().int().optional(),
  },
  async ({ statut, type, chantier_id }) => {
    const where = [];
    const params = [];
    if (statut) {
      where.push('t.statut = ?');
      params.push(statut);
    }
    if (type) {
      where.push('t.type = ?');
      params.push(type);
    }
    if (chantier_id !== undefined) {
      where.push('t.chantier_id = ?');
      params.push(chantier_id);
    }
    const today = todayIso();
    const rows = db
      .prepare(
        `SELECT t.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation
         FROM taches t LEFT JOIN chantiers ch ON ch.id = t.chantier_id
         ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
         ORDER BY CASE WHEN t.statut = 'Terminé' THEN 1 ELSE 0 END, COALESCE(t.date_limite, '9999-12-31') ASC`
      )
      .all(...params)
      .map((t) => ({ ...t, en_retard: Boolean(t.statut !== 'Terminé' && t.date_limite && t.date_limite < today) }));
    return jsonResult(rows);
  }
);

// 8. creer_tache
server.tool(
  'creer_tache',
  'Crée une tâche liée optionnellement à un chantier.',
  {
    titre: z.string(),
    type: z.string().optional().describe('Bureau, Fabrication, Pose, Devis, Prises de côte, Plans, Commande'),
    statut: z.string().default('À commencer'),
    date_limite: z.string().optional().describe('Format YYYY-MM-DD'),
    chantier_id: z.number().int().optional(),
    numero_chantier: z.string().optional(),
    commentaire: z.string().optional(),
  },
  async (args) => {
    let chantierId = args.chantier_id || null;
    if (!chantierId && args.numero_chantier) {
      const ch = db.prepare('SELECT id FROM chantiers WHERE UPPER(numero) = UPPER(?)').get(args.numero_chantier.trim());
      chantierId = ch?.id || null;
    }
    const row = db
      .prepare(
        `INSERT INTO taches (chantier_id, titre, type, statut, date_limite, commentaire)
         VALUES (?, ?, ?, ?, ?, ?) RETURNING *`
      )
      .get(chantierId, args.titre, args.type || '', args.statut, args.date_limite || null, args.commentaire || '');
    return jsonResult(row);
  }
);

// 9. maj_tache
server.tool(
  'maj_tache',
  'Met à jour une tâche existante.',
  {
    id: z.number().int(),
    statut: z.string().optional(),
    titre: z.string().optional(),
    date_limite: z.string().optional(),
    commentaire: z.string().optional(),
  },
  async (args) => {
    const existing = db.prepare('SELECT * FROM taches WHERE id = ?').get(args.id);
    if (!existing) return jsonResult({ error: 'Tâche introuvable' });
    const row = db
      .prepare(
        `UPDATE taches SET statut = ?, titre = ?, date_limite = ?, commentaire = ?, updated_at = datetime('now')
         WHERE id = ? RETURNING *`
      )
      .get(
        args.statut ?? existing.statut,
        args.titre ?? existing.titre,
        args.date_limite !== undefined ? args.date_limite : existing.date_limite,
        args.commentaire !== undefined ? args.commentaire : existing.commentaire,
        args.id
      );
    return jsonResult(row);
  }
);

// 10. lister_planning
server.tool(
  'lister_planning',
  'Liste les créneaux de planning Fabrication, Pose et Bureau.',
  {
    poste: z.enum(['Fabrication', 'Pose', 'Bureau']).optional(),
    personne: z.string().optional(),
  },
  async ({ poste, personne }) => {
    const where = [];
    const params = [];
    if (poste) {
      where.push('p.poste = ?');
      params.push(poste);
    }
    if (personne) {
      where.push('p.equipe_json LIKE ?');
      params.push(`%${personne}%`);
    }
    const rows = db
      .prepare(
        `SELECT p.*, ch.numero AS chantier_numero, ch.designation AS chantier_designation
         FROM planning p LEFT JOIN chantiers ch ON ch.id = p.chantier_id
         ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
         ORDER BY COALESCE(p.date_debut, '9999-12-31') DESC`
      )
      .all(...params)
      .map((p) => ({
        ...p,
        equipe: safeJsonParse(p.equipe_json, []),
        semaine_label: computeWeekLabel(p.date_debut),
        prevenu: Boolean(p.prevenu),
      }));
    return jsonResult(rows);
  }
);

// 11. creer_planning
server.tool(
  'creer_planning',
  'Ajoute un créneau de fabrication, pose ou bureau au planning.',
  {
    chantier_id: z.number().int().optional(),
    numero_chantier: z.string().optional(),
    nom: z.string().optional(),
    poste: z.enum(['Fabrication', 'Pose', 'Bureau']).default('Pose'),
    date_debut: z.string().optional().describe('Format YYYY-MM-DD'),
    date_fin: z.string().optional().describe('Format YYYY-MM-DD'),
    equipe: z.array(z.string()).default([]),
    prevenu: z.boolean().default(false),
  },
  async (args) => {
    let ch = null;
    if (args.chantier_id !== undefined) {
      ch = db.prepare('SELECT id, numero, designation FROM chantiers WHERE id = ?').get(args.chantier_id);
    } else if (args.numero_chantier) {
      ch = db.prepare('SELECT id, numero, designation FROM chantiers WHERE UPPER(numero) = UPPER(?)').get(args.numero_chantier.trim());
    }
    const nom = args.nom || (ch ? `${ch.numero ? ch.numero + ' - ' : ''}${ch.designation}` : 'Créneau');
    const row = db
      .prepare(
        `INSERT INTO planning (chantier_id, nom, poste, equipe_json, date_debut, date_fin, prevenu)
         VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`
      )
      .get(
        ch?.id || null,
        nom,
        args.poste,
        JSON.stringify(args.equipe),
        args.date_debut || null,
        args.date_fin || args.date_debut || null,
        args.prevenu ? 1 : 0
      );
    return jsonResult({ ...row, equipe: args.equipe, semaine_label: computeWeekLabel(row.date_debut), prevenu: Boolean(row.prevenu) });
  }
);

// 12. lister_chantiers_departement
server.tool(
  'lister_chantiers_departement',
  'Liste les dossiers Département (Marchés publics BC / D) avec bâtiment, commune et totaux MA / Roguet.',
  {
    statut: z.string().optional(),
    recherche: z.string().optional(),
  },
  async ({ statut, recherche }) => {
    const where = [];
    const params = [];
    if (statut) {
      where.push('dc.statut = ?');
      params.push(statut);
    }
    if (recherche) {
      const like = `%${recherche.trim()}%`;
      where.push('(dc.nom LIKE ? OR b.nom LIKE ? OR c.nom LIKE ?)');
      params.push(like, like, like);
    }
    const rows = db
      .prepare(
        `SELECT dc.*, b.nom AS batiment_nom, c.nom AS commune_nom, m.nom AS marche_nom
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
        id: r.id,
        nom: r.nom,
        statut: r.statut,
        batiment_nom: r.batiment_nom,
        commune_nom: r.commune_nom,
        marche_nom: r.marche_nom,
        vente_ma: venteMa,
        vente_roguet: venteRoguet,
        marge_roguet: venteRoguet - venteMa,
      };
    });
    return jsonResult(enriched);
  }
);

// 13. rechercher_bpu
server.tool(
  'rechercher_bpu',
  'Recherche des articles dans le catalogue BPU (BC Genevois-Est ou D Arve).',
  {
    recherche: z.string(),
    marche_code: z.enum(['BC', 'D']).optional(),
  },
  async ({ recherche, marche_code }) => {
    const where = ['(numero_bpu LIKE ? OR designation LIKE ? OR type LIKE ?)'];
    const like = `%${recherche.trim()}%`;
    const params = [like, like, like];
    if (marche_code) {
      where.push('marche_code = ?');
      params.push(marche_code);
    }
    const rows = db
      .prepare(
        `SELECT id, marche_code, numero_bpu, type, designation, unite, tarif_ma, (tarif_ma * 0.97) AS tarif_ma_remise, tarif_roguet
         FROM bpu_articles WHERE ${where.join(' AND ')} ORDER BY marche_code ASC, numero_bpu ASC LIMIT 40`
      )
      .all(...params);
    return jsonResult(rows);
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
