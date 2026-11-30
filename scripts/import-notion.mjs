import fs from 'node:fs';
import path from 'node:path';
import { getDb, ROOT_DIR } from '../server/db.mjs';
import {
  computeDevisLigne,
  computeSortKey,
  extractArticleFromNotionNom,
  normalizeFournisseur,
  todayIso,
} from '../server/domain.mjs';

const DB_IDS = {
  CHANTIERS: '123ed28c-5f74-8092-90b3-d81372ad5dc2',
  COMMANDES: '123ed28c-5f74-8013-8812-ed41c68441da',
  PLANNING: '17eed28c-5f74-80f6-9f73-d6cce8da0cdc',
  TACHES: '127ed28c-5f74-810c-93ac-f6fd66e10ff4',
  DESSINS: '17aed28c-5f74-8073-bf2b-cf1df8adbb49',
  DR_STORE: '11fed28c-5f74-8097-b014-dfc0b9b7d4d8',
  SUIVI_DEPT: '10eed28c-5f74-80fa-80b0-c365cd28832d',
  BPU_BC: '10ded28c-5f74-804f-85e6-e1bcc6447c6c',
  BPU_D: '111ed28c-5f74-807f-b208-c45b82b9292a',
  ENTITES: '111ed28c-5f74-80e1-9273-ee2af1319a2b',
  BATIMENTS: '111ed28c-5f74-80fd-96dd-f2e4e70134ce',
  COMMUNES: '111ed28c-5f74-8080-a0f4-d3fd63f7e90b',
  MARCHES: '111ed28c-5f74-80b8-b6bf-e456d4f2e5d7',
};

function propText(props, name) {
  const p = props?.[name];
  if (!p) return '';
  if (p.type === 'title') return (p.title || []).map((t) => t.plain_text || '').join('').trim();
  if (p.type === 'rich_text') return (p.rich_text || []).map((t) => t.plain_text || '').join('').trim();
  if (p.type === 'select') return p.select?.name?.trim() || '';
  if (p.type === 'status') return p.status?.name?.trim() || '';
  if (p.type === 'phone_number') return p.phone_number || '';
  if (p.type === 'email') return p.email || '';
  return '';
}

function propNumber(props, name) {
  const p = props?.[name];
  if (!p || p.type !== 'number' || p.number === null || p.number === undefined) return null;
  return Number(p.number);
}

function propCheckbox(props, name) {
  return props?.[name]?.checkbox ? 1 : 0;
}

function propDate(props, name) {
  const d = props?.[name]?.date;
  if (!d) return { start: null, end: null };
  return {
    start: d.start ? d.start.slice(0, 10) : null,
    end: d.end ? d.end.slice(0, 10) : null,
  };
}

function propMultiSelect(props, name) {
  return (props?.[name]?.multi_select || []).map((x) => x.name).filter(Boolean);
}

function propRelations(props, name) {
  return (props?.[name]?.relation || []).map((x) => x.id).filter(Boolean);
}

function loadNotionDump(dumpDir) {
  const dsPath = path.join(dumpDir, 'data_sources.json');
  const pagesPath = path.join(dumpDir, 'pages.json');
  if (!fs.existsSync(dsPath) || !fs.existsSync(pagesPath)) {
    throw new Error(`Fichiers introuvables dans ${dumpDir} (data_sources.json et pages.json requis).`);
  }
  return {
    dataSources: JSON.parse(fs.readFileSync(dsPath, 'utf-8')),
    pages: JSON.parse(fs.readFileSync(pagesPath, 'utf-8')),
  };
}

function runImport() {
  const dumpDir = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.join(ROOT_DIR, 'data', 'notion-dump');

  const { dataSources, pages } = loadNotionDump(dumpDir);
  const db = getDb();
  const today = todayIso();

  const byDb = new Map();
  for (const page of pages) {
    if (page.in_trash || page.archived) continue;
    const dbId = page.parent?.database_id;
    if (!dbId) continue;
    if (!byDb.has(dbId)) byDb.set(dbId, []);
    byDb.get(dbId).push(page);
  }

  // Maps notion_id -> local sqlite id
  const idMap = {
    chantiers: new Map(),
    marches: new Map(),
    communes: new Map(),
    batiments: new Map(),
    entites: new Map(),
    bpu: new Map(),
    deptChantiers: new Map(),
  };

  db.exec('BEGIN');
  try {
    // 1. Pôle B Référentiel : Marchés -> Communes -> Bâtiments -> Entités -> BPU
    const upsertMarche = db.prepare(`
      INSERT INTO marches (notion_id, nom) VALUES (?, ?)
      ON CONFLICT(notion_id) DO UPDATE SET nom = excluded.nom
      RETURNING id
    `);
    for (const p of byDb.get(DB_IDS.MARCHES) || []) {
      const nom = propText(p.properties, 'Nom') || 'Sans nom';
      const row = upsertMarche.get(p.id, nom);
      idMap.marches.set(p.id, row.id);
    }

    const upsertCommune = db.prepare(`
      INSERT INTO communes (notion_id, nom, marche_id) VALUES (?, ?, ?)
      ON CONFLICT(notion_id) DO UPDATE SET nom = excluded.nom, marche_id = excluded.marche_id
      RETURNING id
    `);
    for (const p of byDb.get(DB_IDS.COMMUNES) || []) {
      const nom = propText(p.properties, 'Nom') || 'Sans nom';
      const marcheNotionId = propRelations(p.properties, 'Marché')[0];
      const marcheId = marcheNotionId ? idMap.marches.get(marcheNotionId) || null : null;
      const row = upsertCommune.get(p.id, nom, marcheId);
      idMap.communes.set(p.id, row.id);
    }

    const upsertBatiment = db.prepare(`
      INSERT INTO batiments (notion_id, nom, adresse, code_postal, commune_id) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(notion_id) DO UPDATE SET
        nom = excluded.nom,
        adresse = excluded.adresse,
        code_postal = excluded.code_postal,
        commune_id = excluded.commune_id
      RETURNING id
    `);
    for (const p of byDb.get(DB_IDS.BATIMENTS) || []) {
      const nom = propText(p.properties, 'Nom') || 'Sans nom';
      const adresse = propText(p.properties, 'Adresse');
      const cp = propNumber(p.properties, 'Code postal');
      const communeNotionId = propRelations(p.properties, 'Communes')[0];
      const communeId = communeNotionId ? idMap.communes.get(communeNotionId) || null : null;
      const row = upsertBatiment.get(p.id, nom, adresse, cp, communeId);
      idMap.batiments.set(p.id, row.id);
    }

    const upsertEntite = db.prepare(`
      INSERT INTO entites (notion_id, nom_complet, prenom, nom, fonction, telephone, email)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(notion_id) DO UPDATE SET
        nom_complet = excluded.nom_complet,
        prenom = excluded.prenom,
        nom = excluded.nom,
        fonction = excluded.fonction,
        telephone = excluded.telephone,
        email = excluded.email
      RETURNING id
    `);
    const linkBatEnt = db.prepare(`
      INSERT OR IGNORE INTO batiment_entites (batiment_id, entite_id) VALUES (?, ?)
    `);
    for (const p of byDb.get(DB_IDS.ENTITES) || []) {
      const nomComplet = propText(p.properties, 'Nom') || 'Sans nom';
      const prenom = propText(p.properties, 'Prénom');
      const nom = propText(p.properties, 'nom');
      const fonction = propText(p.properties, 'Fonction');
      const tel = propText(p.properties, 'Téléphone (Mobile)');
      const email = propText(p.properties, 'E-mail');
      const row = upsertEntite.get(p.id, nomComplet, prenom, nom, fonction, tel, email);
      idMap.entites.set(p.id, row.id);
      for (const batNotionId of propRelations(p.properties, 'Bâtiment')) {
        const batId = idMap.batiments.get(batNotionId);
        if (batId) linkBatEnt.run(batId, row.id);
      }
    }

    const upsertBpu = db.prepare(`
      INSERT INTO bpu_articles (notion_id, marche_code, numero_bpu, type, designation, unite, tarif_ma, tarif_roguet)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(notion_id) DO UPDATE SET
        marche_code = excluded.marche_code,
        numero_bpu = excluded.numero_bpu,
        type = excluded.type,
        designation = excluded.designation,
        unite = excluded.unite,
        tarif_ma = excluded.tarif_ma,
        tarif_roguet = excluded.tarif_roguet
      RETURNING id
    `);
    for (const [dbId, code] of [[DB_IDS.BPU_BC, 'BC'], [DB_IDS.BPU_D, 'D']]) {
      for (const p of byDb.get(dbId) || []) {
        const num = propText(p.properties, 'N° BPU');
        const type = propText(p.properties, 'Type');
        const des = propText(p.properties, 'Désignation');
        let unite = propText(p.properties, ' Unité de vente') || propText(p.properties, 'Unité de vente') || 'U';
        if (unite === 'm2') unite = 'm²';
        const tarifMa = propNumber(p.properties, 'Tarifs MA') ?? 0;
        const tarifRoguet = propNumber(p.properties, 'Tarifs Roguet') ?? 0;
        const row = upsertBpu.get(p.id, code, num, type, des, unite, tarifMa, tarifRoguet);
        idMap.bpu.set(p.id, row.id);
      }
    }

    // 2. Pôle B Chantiers Département & Lignes de devis inline
    const upsertDeptChantier = db.prepare(`
      INSERT INTO dept_chantiers (notion_id, nom, batiment_id, statut, teinte, date_facturation, vente_ma_override, vente_roguet_override)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(notion_id) DO UPDATE SET
        nom = excluded.nom,
        batiment_id = excluded.batiment_id,
        statut = excluded.statut,
        teinte = excluded.teinte,
        date_facturation = excluded.date_facturation,
        vente_ma_override = excluded.vente_ma_override,
        vente_roguet_override = excluded.vente_roguet_override,
        updated_at = datetime('now')
      RETURNING id
    `);
    for (const p of byDb.get(DB_IDS.SUIVI_DEPT) || []) {
      const nom = propText(p.properties, 'Nom') || 'Sans nom';
      const batNotionId = propRelations(p.properties, 'Bâtiment')[0];
      const batId = batNotionId ? idMap.batiments.get(batNotionId) || null : null;
      const statut = propText(p.properties, 'Status') || 'Devis';
      const teinte = propText(p.properties, 'Teinte');
      const dateFact = propDate(p.properties, 'Date de facturation').start;
      const venteMa = propNumber(p.properties, 'Vente MA');
      const venteRoguet = propNumber(p.properties, 'Vente Roguet');
      const row = upsertDeptChantier.get(p.id, nom, batId, statut, teinte, dateFact, venteMa, venteRoguet);
      idMap.deptChantiers.set(p.id, row.id);
    }

    const upsertDevisLigne = db.prepare(`
      INSERT INTO dept_devis_lignes (notion_id, dept_chantier_id, ordre, nom, bpu_id, quantite, tarif_pour_coef, coefficient)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(notion_id) DO UPDATE SET
        dept_chantier_id = excluded.dept_chantier_id,
        ordre = excluded.ordre,
        nom = excluded.nom,
        bpu_id = excluded.bpu_id,
        quantite = excluded.quantite,
        tarif_pour_coef = excluded.tarif_pour_coef,
        coefficient = excluded.coefficient
    `);

    const devisDsByParent = new Map();
    for (const ds of dataSources) {
      const parentPageId = ds.parent?.page_id;
      if (parentPageId && idMap.deptChantiers.has(parentPageId)) {
        devisDsByParent.set(ds.id, idMap.deptChantiers.get(parentPageId));
      }
    }

    let importedDevisLines = 0;
    for (const [dsId, deptChantierId] of devisDsByParent.entries()) {
      const lines = (byDb.get(dsId) || []).slice().sort((a, b) =>
        (a.created_time || '').localeCompare(b.created_time || '')
      );
      lines.forEach((p, idx) => {
        const nom = propText(p.properties, 'Nom');
        const bpuNotionId =
          propRelations(p.properties, 'Département - BPU')[0] ||
          propRelations(p.properties, 'BPU')[0];
        const bpuId = bpuNotionId ? idMap.bpu.get(bpuNotionId) || null : null;
        const qu = propNumber(p.properties, 'Qu') ?? 0;
        const tarifCoef = propNumber(p.properties, 'Tarif pour Coef') ?? 0;
        const coef = propNumber(p.properties, 'Coefficient') ?? 0;
        upsertDevisLigne.run(p.id, deptChantierId, idx + 1, nom, bpuId, qu, tarifCoef, coef);
        importedDevisLines++;
      });
    }

    // 3. Pôle A : Chantiers -> Commandes, Planning, Tâches
    const upsertChantier = db.prepare(`
      INSERT INTO chantiers (notion_id, numero, sort_key, designation, etat, montant_marche, fourniture_seul, date_chantier, date_facturation, commentaire)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(notion_id) DO UPDATE SET
        numero = excluded.numero,
        sort_key = excluded.sort_key,
        designation = excluded.designation,
        etat = excluded.etat,
        montant_marche = excluded.montant_marche,
        fourniture_seul = excluded.fourniture_seul,
        date_chantier = excluded.date_chantier,
        date_facturation = excluded.date_facturation,
        commentaire = excluded.commentaire,
        updated_at = datetime('now')
      RETURNING id
    `);
    const chantierNumMap = new Map();
    for (const p of byDb.get(DB_IDS.CHANTIERS) || []) {
      const numero = propText(p.properties, 'N° Chantiers');
      const designation = propText(p.properties, 'Désignation') || 'Sans désignation';
      const etat = propText(p.properties, 'Etat') || 'Devis accepté';
      const montant = propNumber(p.properties, 'Montant du marché');
      const fournitureSeul = propCheckbox(p.properties, 'Fourniture seul');
      const dateChantier = propDate(p.properties, 'Date').start;
      const dateFact =
        propDate(p.properties, 'Date de Facturation').start ||
        propDate(p.properties, 'Date de facturation').start;
      const commentaire = propText(p.properties, 'Commentaire');
      const row = upsertChantier.get(
        p.id,
        numero,
        computeSortKey(numero),
        designation,
        etat,
        montant,
        fournitureSeul,
        dateChantier,
        dateFact,
        commentaire
      );
      idMap.chantiers.set(p.id, row.id);
      chantierNumMap.set(p.id, numero);
    }

    const upsertCommande = db.prepare(`
      INSERT INTO commandes (notion_id, chantier_id, article, nom_complet, fournisseur, destination, date_commande, date_livraison, statut_livraison, recu_le)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(notion_id) DO UPDATE SET
        chantier_id = excluded.chantier_id,
        article = excluded.article,
        nom_complet = excluded.nom_complet,
        fournisseur = excluded.fournisseur,
        destination = excluded.destination,
        date_livraison = excluded.date_livraison
    `);
    for (const p of byDb.get(DB_IDS.COMMANDES) || []) {
      const nomComplet = propText(p.properties, 'Nom') || 'Commande';
      const chantierNotionId = propRelations(p.properties, 'Chantiers DB ')[0];
      const chantierId = chantierNotionId ? idMap.chantiers.get(chantierNotionId) || null : null;
      const numero = chantierNotionId ? chantierNumMap.get(chantierNotionId) || '' : '';
      const article = extractArticleFromNotionNom(nomComplet, numero) || nomComplet;
      const fournisseur = normalizeFournisseur(propText(p.properties, 'Fournisseurs'));
      const destination = propText(p.properties, 'Pour :') || 'Fab';
      const dateLiv = propDate(p.properties, 'Date de Livraison').start;
      const dateCmd = p.created_time ? p.created_time.slice(0, 10) : null;
      const isRecu = dateLiv && dateLiv <= today;
      const statutLiv = isRecu ? 'Reçu' : 'En attente';
      const recuLe = isRecu ? dateLiv : null;
      upsertCommande.run(
        p.id,
        chantierId,
        article,
        nomComplet,
        fournisseur,
        destination,
        dateCmd,
        dateLiv,
        statutLiv,
        recuLe
      );
    }

    const upsertPlanning = db.prepare(`
      INSERT INTO planning (notion_id, chantier_id, nom, poste, equipe_json, date_debut, date_fin, prevenu)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(notion_id) DO UPDATE SET
        chantier_id = excluded.chantier_id,
        nom = excluded.nom,
        poste = excluded.poste,
        equipe_json = excluded.equipe_json,
        date_debut = excluded.date_debut,
        date_fin = excluded.date_fin,
        prevenu = excluded.prevenu
    `);
    for (const p of byDb.get(DB_IDS.PLANNING) || []) {
      const nom = propText(p.properties, 'Nom') || '';
      const chantierNotionId = propRelations(p.properties, 'Chantiers DB ')[0];
      const chantierId = chantierNotionId ? idMap.chantiers.get(chantierNotionId) || null : null;
      const poste = propText(p.properties, 'Poste') || 'Pose';
      const equipe = propMultiSelect(p.properties, 'Qui ?');
      const d = propDate(p.properties, 'Date');
      const prevenu = propCheckbox(p.properties, 'Prévenu');
      upsertPlanning.run(
        p.id,
        chantierId,
        nom,
        poste,
        JSON.stringify(equipe),
        d.start,
        d.end || d.start,
        prevenu
      );
    }

    const upsertTache = db.prepare(`
      INSERT INTO taches (notion_id, chantier_id, titre, type, statut, date_limite, commentaire)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(notion_id) DO UPDATE SET
        chantier_id = excluded.chantier_id,
        titre = excluded.titre,
        type = excluded.type,
        statut = excluded.statut,
        date_limite = excluded.date_limite,
        commentaire = excluded.commentaire,
        updated_at = datetime('now')
    `);
    for (const p of byDb.get(DB_IDS.TACHES) || []) {
      const titre = propText(p.properties, 'Name') || 'Tâche sans titre';
      const chantierNotionId = propRelations(p.properties, 'Chantiers')[0];
      const chantierId = chantierNotionId ? idMap.chantiers.get(chantierNotionId) || null : null;
      const type = propText(p.properties, 'Type');
      const statut = propText(p.properties, 'Status') || 'À commencer';
      const dateLimite = propDate(p.properties, 'Date limite').start;
      const commentaire = propText(p.properties, 'Commentaire');
      upsertTache.run(p.id, chantierId, titre, type, statut, dateLimite, commentaire);
    }

    // 4. Satellites : Dessins & Dr Store
    const upsertDessin = db.prepare(`
      INSERT INTO dessins (notion_id, chantier, dossier, annee, gammes_json, supports_json, environnements_json, types_pose_json, occultations_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(notion_id) DO UPDATE SET
        chantier = excluded.chantier,
        dossier = excluded.dossier,
        annee = excluded.annee,
        gammes_json = excluded.gammes_json,
        supports_json = excluded.supports_json,
        environnements_json = excluded.environnements_json,
        types_pose_json = excluded.types_pose_json,
        occultations_json = excluded.occultations_json
    `);
    for (const p of byDb.get(DB_IDS.DESSINS) || []) {
      const chantier = propText(p.properties, 'Chantier') || 'Sans nom';
      const dossier = propText(p.properties, 'Dossier');
      const annee = propNumber(p.properties, 'Année');
      upsertDessin.run(
        p.id,
        chantier,
        dossier,
        annee,
        JSON.stringify(propMultiSelect(p.properties, 'Gamme')),
        JSON.stringify(propMultiSelect(p.properties, 'Support')),
        JSON.stringify(propMultiSelect(p.properties, 'Environnement')),
        JSON.stringify(propMultiSelect(p.properties, 'Type de pose')),
        JSON.stringify(propMultiSelect(p.properties, 'Occultations'))
      );
    }

    const upsertDrStore = db.prepare(`
      INSERT INTO dr_store (notion_id, reference, numero_chantier, etat, facturation, prix_total_ht, date_livraison, recu)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(notion_id) DO UPDATE SET
        reference = excluded.reference,
        numero_chantier = excluded.numero_chantier,
        etat = excluded.etat,
        facturation = excluded.facturation,
        prix_total_ht = excluded.prix_total_ht,
        date_livraison = excluded.date_livraison,
        recu = excluded.recu
    `);
    for (const p of byDb.get(DB_IDS.DR_STORE) || []) {
      const reference = propText(p.properties, 'Référence') || 'Sans référence';
      const num = propText(p.properties, 'N° Chantier');
      const etat = propText(p.properties, 'État') || 'Devis';
      const fact = propText(p.properties, 'Facturation');
      const prix = propNumber(p.properties, 'Prix Total (HT)');
      const dateLiv = propDate(p.properties, 'Date de livraison').start;
      const recu = dateLiv && dateLiv <= today ? 1 : 0;
      upsertDrStore.run(p.id, reference, num, etat, fact, prix, dateLiv, recu);
    }

    db.exec('COMMIT');

    // Vérification compteurs + écarts devis BPU
    const tables = [
      'chantiers',
      'commandes',
      'planning',
      'taches',
      'dessins',
      'dr_store',
      'marches',
      'communes',
      'batiments',
      'entites',
      'bpu_articles',
      'dept_chantiers',
      'dept_devis_lignes',
    ];
    console.log('=== Import Notion terminé ===');
    for (const t of tables) {
      const { c } = db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get();
      console.log(`  ${t.padEnd(20)}: ${c}`);
    }
    console.log(`  (devis_lignes importées dans cette passe: ${importedDevisLines})`);

    // Vérifier la cohérence des formules de devis Département vs Notion
    const deptRows = db.prepare('SELECT id, nom, vente_ma_override, vente_roguet_override FROM dept_chantiers').all();
    const getLines = db.prepare(`
      SELECT l.*, b.tarif_ma, b.tarif_roguet
      FROM dept_devis_lignes l
      LEFT JOIN bpu_articles b ON b.id = l.bpu_id
      WHERE l.dept_chantier_id = ?
    `);
    let checked = 0;
    let mismatches = 0;
    for (const dc of deptRows) {
      const lines = getLines.all(dc.id);
      if (!lines.length) continue;
      let sumMa = 0;
      let sumRoguet = 0;
      for (const l of lines) {
        const calc = computeDevisLigne(l, l.bpu_id ? { tarif_ma: l.tarif_ma, tarif_roguet: l.tarif_roguet } : null);
        sumMa += calc.total_ma;
        sumRoguet += calc.total_roguet;
      }
      checked++;
      if (dc.vente_ma_override !== null && Math.abs(sumMa - dc.vente_ma_override) > 0.05) {
        mismatches++;
        console.log(`  [Écart MA] ${dc.nom}: calculé=${sumMa.toFixed(2)} vs Notion=${dc.vente_ma_override.toFixed(2)}`);
      }
      if (dc.vente_roguet_override !== null && Math.abs(sumRoguet - dc.vente_roguet_override) > 0.05) {
        mismatches++;
        console.log(`  [Écart Roguet] ${dc.nom}: calculé=${sumRoguet.toFixed(2)} vs Notion=${dc.vente_roguet_override.toFixed(2)}`);
      }
    }
    console.log(`Vérification formules Devis BPU : ${checked} dossiers avec lignes vérifiés, ${mismatches} écart(s) > 0,05 €.`);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

runImport();
