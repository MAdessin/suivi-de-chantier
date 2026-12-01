# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Équipe opérationnelle et direction de **Modern’Alu** (entreprise de menuiserie aluminium, fermetures et stores en Haute-Savoie / Genevois-Arve), authentifiée via comptes individuels Supabase :
- **Au bureau (desktop)** : pilotage global des chantiers actifs, suivi des commandes fournisseurs et émissions de bons de commande PDF, gestion des dossiers marchés publics (Département / BPU) et chiffrage de devis.
- **En atelier et sur chantier (mobile)** : consultation rapide de l’état d’un chantier, d’une livraison attendue, du planning ou d’un contact bâtiment, ainsi que **saisie et mise à jour régulières des tâches directement depuis le terrain**.

## Product Purpose

Centraliser dans une application web métier unique l’ensemble du cycle de vie d’un chantier Modern’Alu — du devis accepté jusqu’à la facturation — afin de savoir à tout instant ce qui bloque, ce qui est prêt à fabriquer ou poser, quelles commandes arrivent et quelles tâches traiter en priorité.
La réussite se mesure à la vitesse de lecture sans défilement superflu sur desktop comme sur mobile, à l’absence totale de bruit marketing, et à la rapidité de saisie/validation des tâches sur le terrain.

## Positioning

Outil métier sur-mesure calibré sur les règles concrètes de Modern’Alu plutôt qu’un tableur ou un espace de notes générique : gestion native des 7 états de chantier, règle métier fournisseur (**Installux = date de départ** vs autres fournisseurs **= date de livraison**), génération directe de Bons de commande PDF synchronisés au chantier, et moteur de devis BPU Département (calcul temps réel Tarif MA -3 %, Tarif Roguet, Marge Roguet et lignes hors-BPU).

## Operating Context

- **Deux pôles opérationnels** :
  - **Pôle A — Opérationnel** : Cockpit, Chantiers actifs, Archives, Commandes, Chronologie & Statuts, Planning Fab/Pose, Tâches, Dessins, Boîte à outils (calculateur volet roulant, Dr Store), recherche globale (`Ctrl+K`) et modal Bon de commande PDF.
  - **Pôle B — Département (BPU)** : Dossiers Département (Genevois-Est / D Arve), éditeur de devis BPU temps réel, Catalogue BPU (590 articles), référentiel Bâtiments & Contacts.
- **Conditions d’usage** : Poste bureautique grand écran pour le pilotage dense et le chiffrage ; smartphone en atelier ou en extérieur/chantier pour la vérification rapide (statuts, livraisons, planning, chantiers) et la création/clôture de tâches à une main.
- **Hébergement & accès** : Application SPA React/Vite connectée à Supabase (authentification requise via `AuthGate`), déployée sur GitHub Pages (`HashRouter`).

## Capabilities and Constraints

- **À préserver intégralement** : Toutes les fonctionnalités existantes des 12 vues, les tiroirs de détail (`CommandeDetailDrawer`, `TacheDetailDrawer`, `DeptDevisEditor`), la modal `BonDeCommandeModal` (PDF via `pdf-lib`), la recherche globale `GlobalSearchModal` (`Ctrl+K`), le routage `HashRouter`, le client Supabase (`src/api/client.ts`) et toutes les règles métier de `src/lib/domain.ts`.
- **Priorités mobile vs desktop** :
  - Desktop : densité d’information élevée, tableaux larges, chiffrage BPU et pilotage multi-chantiers lisibles sans espace perdu.
  - Mobile : compagnon terrain fiable et rapide en consultation (Cockpit, Chantiers, Commandes, Planning, Tâches) avec **parcours de saisie et mise à jour de tâches optimisé pour le terrain**.
- **Anti-patterns proscrits** : Rendu « gadget / marketing », grands vides décoratifs obligeant à scroller inutilement pour voir les chantiers, alertes et statuts.

## Brand Commitments

- **Nom officiel** : **Modern’Alu** (conservé tel quel).
- **Marqueur identitaire contraignant** : Le **jaune/citron identitaire** de Modern’Alu doit être conservé comme marqueur visuel de l’entreprise.
- **Périmètre libre** : Tout le reste du système visuel (palette de surfaces, typographie, navigation, mise en page, composants, responsive mobile et desktop) est entièrement ouvert à la refonte.

## Evidence on Hand

- Codebase complète et fonctionnelle : `src/App.tsx`, `src/components/Layout.tsx`, 12 pages dans `src/pages/`, tiroirs et modales métier dans `src/components/`, règles et référentiels réels (états chantier, fournisseurs, équipe, jalons) dans `src/lib/domain.ts`.
- Aucune maquette externe ni charte graphique PDF séparée fournie ; ne fabriquer aucun chiffre commercial, témoignage ou faux contenu marketing.

## Product Principles

1. **Clarté opérationnelle avant tout** : L’interface sert l’action et la lecture immédiate des statuts, alertes et échéances — jamais le décor.
2. **Densité maîtrisée sans gaspillage** : Montrer l’essentiel dès le premier écran sur desktop comme sur mobile, sans étirer artificiellement les blocs.
3. **Terrain et bureau dans une même grammaire** : Une structure de données robuste sur grand écran qui se réorganise intelligemment sur mobile, avec un accès direct à la saisie de tâches sur chantier.
4. **Identité franche, outil professionnel** : Porter le marqueur jaune/citron Modern’Alu avec précision et autorité métier, jamais comme un gadget.

## Accessibility & Inclusion

- Contraste franc et lisibilité fiable en conditions lumineuses variables (bureau, atelier, extérieur/plein soleil sur mobile).
- Cibles tactiles confortables sur mobile pour la navigation terrain et la saisie/validation rapide des tâches.
- Navigation clavier et indicateurs de focus visibles préservés sur desktop (`Ctrl+K`, formulaires, tiroirs).
