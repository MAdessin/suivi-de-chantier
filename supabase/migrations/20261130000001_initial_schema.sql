-- Schéma initial Modern'Alu — Suivi de chantier (Production Supabase)

-- Fonction générique de mise à jour de updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Base primaire : Chantiers
create table if not exists public.chantiers (
  id bigint generated always as identity primary key,
  notion_id text unique,
  numero text not null default '',
  sort_key text generated always as (substring(trim(numero) from 4) || substring(trim(numero) from 2 for 2)) stored,
  designation text not null,
  etat text not null default 'Devis accepté',
  statut_archive text not null default 'Actif' check (statut_archive in ('Actif', 'Archivé')),
  archived_at timestamptz,
  montant_marche numeric(12, 2),
  fourniture_seul boolean not null default false,
  date_chantier date,
  date_facturation date,
  commentaire text not null default '',
  jalons_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_chantiers_etat on public.chantiers (etat);
create index if not exists idx_chantiers_archive_sort on public.chantiers (statut_archive, sort_key desc, numero asc);
create index if not exists idx_chantiers_numero on public.chantiers (numero);

create trigger trg_chantiers_updated_at
  before update on public.chantiers
  for each row execute function public.set_updated_at();

-- 2. Commandes fournisseurs (liées à chantiers)
create table if not exists public.commandes (
  id bigint generated always as identity primary key,
  notion_id text unique,
  chantier_id bigint references public.chantiers(id) on delete set null,
  article text not null,
  nom_complet text not null default '',
  fournisseur text not null default '',
  destination text not null default 'Fab',
  date_commande date,
  date_livraison date,
  statut_livraison text not null default 'En attente',
  recu_le date,
  delai_texte text not null default '',
  bon_json jsonb,
  commentaire text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_commandes_chantier_id on public.commandes (chantier_id);
create index if not exists idx_commandes_statut on public.commandes (statut_livraison);
create index if not exists idx_commandes_livraison on public.commandes (date_livraison);

create trigger trg_commandes_updated_at
  before update on public.commandes
  for each row execute function public.set_updated_at();

-- 3. Planning Fabrication & Pose (lié à chantiers)
create table if not exists public.planning (
  id bigint generated always as identity primary key,
  notion_id text unique,
  chantier_id bigint references public.chantiers(id) on delete set null,
  nom text not null default '',
  poste text not null default 'Pose',
  equipe text[] not null default '{}',
  date_debut date,
  date_fin date,
  prevenu boolean not null default false,
  commentaire text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_planning_chantier_id on public.planning (chantier_id);
create index if not exists idx_planning_date_debut on public.planning (date_debut);

create trigger trg_planning_updated_at
  before update on public.planning
  for each row execute function public.set_updated_at();

-- 4. Tâches enrichies (liées à chantiers + contenu page Markdown + checklist)
create table if not exists public.taches (
  id bigint generated always as identity primary key,
  notion_id text unique,
  chantier_id bigint references public.chantiers(id) on delete set null,
  titre text not null,
  type text not null default '',
  statut text not null default 'À commencer',
  priorite text not null default 'Normale',
  date_limite date,
  commentaire text not null default '',
  contenu_md text not null default '',
  checklist_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_taches_chantier_id on public.taches (chantier_id);
create index if not exists idx_taches_statut on public.taches (statut);
create index if not exists idx_taches_date_limite on public.taches (date_limite);

create trigger trg_taches_updated_at
  before update on public.taches
  for each row execute function public.set_updated_at();

-- 5. Bibliothèque Dessins (reliée optionnellement à chantiers + 6 critères)
create table if not exists public.dessins (
  id bigint generated always as identity primary key,
  notion_id text unique,
  chantier_id bigint references public.chantiers(id) on delete set null,
  chantier text not null,
  dossier text not null default '',
  annee integer,
  gammes text[] not null default '{}',
  supports text[] not null default '{}',
  environnements text[] not null default '{}',
  types_pose text[] not null default '{}',
  occultations text[] not null default '{}',
  apercu_path text,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_dessins_chantier_id on public.dessins (chantier_id);
create index if not exists idx_dessins_annee on public.dessins (annee);
create index if not exists idx_dessins_gammes on public.dessins using gin (gammes);
create index if not exists idx_dessins_supports on public.dessins using gin (supports);
create index if not exists idx_dessins_env on public.dessins using gin (environnements);
create index if not exists idx_dessins_pose on public.dessins using gin (types_pose);
create index if not exists idx_dessins_occ on public.dessins using gin (occultations);

create trigger trg_dessins_updated_at
  before update on public.dessins
  for each row execute function public.set_updated_at();

-- 6. Dr Store (relié optionnellement à chantiers)
create table if not exists public.dr_store (
  id bigint generated always as identity primary key,
  notion_id text unique,
  chantier_id bigint references public.chantiers(id) on delete set null,
  reference text not null,
  numero_chantier text not null default '',
  etat text not null default 'Devis',
  facturation text not null default '',
  prix_total_ht numeric(12, 2),
  date_livraison date,
  recu boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_dr_store_chantier_id on public.dr_store (chantier_id);

create trigger trg_dr_store_updated_at
  before update on public.dr_store
  for each row execute function public.set_updated_at();

-- 7. Pièces jointes (Tâches, Chantiers, Dessins)
create table if not exists public.pieces_jointes (
  id bigint generated always as identity primary key,
  entity_type text not null check (entity_type in ('tache', 'chantier', 'dessin')),
  entity_id bigint not null,
  nom_fichier text not null,
  storage_path text not null,
  mime_type text not null default '',
  taille_octets bigint,
  created_at timestamptz not null default now()
);

create index if not exists idx_pieces_jointes_entity on public.pieces_jointes (entity_type, entity_id);

-- 8. Pôle B : Département (Marchés Publics / BPU)
create table if not exists public.marches (
  id bigint generated always as identity primary key,
  notion_id text unique,
  nom text not null
);

create table if not exists public.communes (
  id bigint generated always as identity primary key,
  notion_id text unique,
  nom text not null,
  marche_id bigint references public.marches(id) on delete set null
);

create index if not exists idx_communes_marche_id on public.communes (marche_id);

create table if not exists public.batiments (
  id bigint generated always as identity primary key,
  notion_id text unique,
  nom text not null,
  adresse text not null default '',
  code_postal integer,
  commune_id bigint references public.communes(id) on delete set null
);

create index if not exists idx_batiments_commune_id on public.batiments (commune_id);

create table if not exists public.entites (
  id bigint generated always as identity primary key,
  notion_id text unique,
  nom_complet text not null,
  prenom text not null default '',
  nom text not null default '',
  fonction text not null default '',
  telephone text not null default '',
  email text not null default ''
);

create table if not exists public.batiment_entites (
  batiment_id bigint not null references public.batiments(id) on delete cascade,
  entite_id bigint not null references public.entites(id) on delete cascade,
  primary key (batiment_id, entite_id)
);

create index if not exists idx_batiment_entites_entite_id on public.batiment_entites (entite_id);

create table if not exists public.bpu_articles (
  id bigint generated always as identity primary key,
  notion_id text unique,
  marche_code text not null default 'BC',
  numero_bpu text not null,
  type text not null default '',
  designation text not null default '',
  unite text not null default 'U',
  tarif_ma numeric(12, 2) not null default 0,
  tarif_roguet numeric(12, 2) not null default 0
);

create index if not exists idx_bpu_marche on public.bpu_articles (marche_code);
create index if not exists idx_bpu_numero on public.bpu_articles (numero_bpu);

create table if not exists public.dept_chantiers (
  id bigint generated always as identity primary key,
  notion_id text unique,
  chantier_id bigint references public.chantiers(id) on delete set null,
  nom text not null,
  batiment_id bigint references public.batiments(id) on delete set null,
  statut text not null default 'Devis',
  teinte text not null default '',
  date_facturation date,
  vente_ma_override numeric(12, 2),
  vente_roguet_override numeric(12, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_dept_chantiers_chantier_id on public.dept_chantiers (chantier_id);
create index if not exists idx_dept_chantiers_batiment_id on public.dept_chantiers (batiment_id);
create index if not exists idx_dept_chantiers_statut on public.dept_chantiers (statut);

create trigger trg_dept_chantiers_updated_at
  before update on public.dept_chantiers
  for each row execute function public.set_updated_at();

create table if not exists public.dept_devis_lignes (
  id bigint generated always as identity primary key,
  notion_id text unique,
  dept_chantier_id bigint not null references public.dept_chantiers(id) on delete cascade,
  ordre integer not null default 0,
  nom text not null default '',
  bpu_id bigint references public.bpu_articles(id) on delete set null,
  quantite numeric(12, 4) not null default 0,
  tarif_pour_coef numeric(12, 4) not null default 0,
  coefficient numeric(8, 4) not null default 0
);

create index if not exists idx_dept_lignes_chantier on public.dept_devis_lignes (dept_chantier_id);
create index if not exists idx_dept_lignes_bpu on public.dept_devis_lignes (bpu_id);

-- 9. Sécurité RLS : accès strictement réservé aux comptes authentifiés
do $$
declare
  t text;
  tables text[] := array[
    'chantiers', 'commandes', 'planning', 'taches', 'dessins', 'dr_store',
    'pieces_jointes', 'marches', 'communes', 'batiments', 'entites',
    'batiment_entites', 'bpu_articles', 'dept_chantiers', 'dept_devis_lignes'
  ];
begin
  foreach t in array tables loop
    execute format('alter table public.%I enable row level security;', t);
    execute format('alter table public.%I force row level security;', t);
    execute format('drop policy if exists authenticated_full_access on public.%I;', t);
    execute format(
      'create policy authenticated_full_access on public.%I for all to authenticated using ((select auth.uid()) is not null) with check ((select auth.uid()) is not null);',
      t
    );
  end loop;
end $$;

-- 10. Buckets Storage privés (Modèles BC + Pièces jointes)
insert into storage.buckets (id, name, public)
values ('bc-assets', 'bc-assets', false)
on conflict (id) do update set public = false;

insert into storage.buckets (id, name, public)
values ('attachments', 'attachments', false)
on conflict (id) do update set public = false;

drop policy if exists "authenticated_buckets_read" on storage.objects;
create policy "authenticated_buckets_read"
  on storage.objects for select
  to authenticated
  using (bucket_id in ('bc-assets', 'attachments') and (select auth.uid()) is not null);

drop policy if exists "authenticated_buckets_insert" on storage.objects;
create policy "authenticated_buckets_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id in ('bc-assets', 'attachments') and (select auth.uid()) is not null);

drop policy if exists "authenticated_buckets_update" on storage.objects;
create policy "authenticated_buckets_update"
  on storage.objects for update
  to authenticated
  using (bucket_id in ('bc-assets', 'attachments') and (select auth.uid()) is not null)
  with check (bucket_id in ('bc-assets', 'attachments') and (select auth.uid()) is not null);

drop policy if exists "authenticated_buckets_delete" on storage.objects;
create policy "authenticated_buckets_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id in ('bc-assets', 'attachments') and (select auth.uid()) is not null);
