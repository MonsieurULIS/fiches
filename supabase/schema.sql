-- =====================================================================
--  « Mes fiches qui parlent » : base de données Supabase
--  À coller en entier dans Supabase > SQL Editor > New query, puis « Run ».
--  On peut le relancer sans risque : il ne supprime aucune donnée.
-- =====================================================================

-- ---------- Tables ----------

-- Les enseignants (un compte = une ligne, créée toute seule à la création du compte)
create table if not exists public.profs (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  nom        text not null default '',
  admin      boolean not null default false,
  created_at timestamptz not null default now()
);

-- Les élèves : le prénom seulement (pas de nom de famille, pas de photo), une couleur et un petit animal
create table if not exists public.eleves (
  id         uuid primary key default gen_random_uuid(),
  prenom     text not null,
  couleur    text not null default '#1565c0',
  embleme    text not null default 'chat',
  image_path text,
  ordre      integer not null default 0,
  actif      boolean not null default true,
  cree_par   uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.eleves add column if not exists cree_par uuid references auth.users(id) on delete set null default auth.uid();

-- Les fiches déposées (une ligne par élève qui la reçoit)
create table if not exists public.fiches (
  id            uuid primary key default gen_random_uuid(),
  eleve_id      uuid not null references public.eleves(id) on delete cascade,
  groupe        uuid not null,                 -- même fiche donnée à plusieurs élèves = même groupe
  rubrique      text not null default 'jour' check (rubrique in ('jour', 'garder')), -- travail du jour / bibliothèque
  jour          date,                          -- pour le travail du jour
  lettre        text not null,
  titre         text not null default '',
  visible       boolean not null default true, -- false = retirée de la tablette mais gardée
  image_path    text,
  vignette_path text,
  pdf_path      text,
  voix          text,
  auteur        uuid references auth.users(id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now()
);
create index if not exists fiches_eleve_idx on public.fiches(eleve_id);
create index if not exists fiches_groupe_idx on public.fiches(groupe);
alter table public.fiches add column if not exists rubrique text not null default 'jour';
alter table public.fiches add column if not exists jour date;
alter table public.fiches add column if not exists page_path text; -- page interactive (.html), ex. un livre audio

-- Les morceaux lus à voix haute (numéros jaunes)
create table if not exists public.morceaux (
  id         uuid primary key default gen_random_uuid(),
  fiche_id   uuid not null references public.fiches(id) on delete cascade,
  numero     integer not null,
  texte      text not null default '',
  x          real,
  y          real,
  audio_path text
);
create index if not exists morceaux_fiche_idx on public.morceaux(fiche_id);

-- ---------- Fonctions d'aide ----------

create or replace function public.est_prof() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profs where user_id = auth.uid());
$$;

create or replace function public.est_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profs where user_id = auth.uid() and admin);
$$;

-- Chaque nouveau compte créé dans Authentication devient un enseignant
create or replace function public.nouveau_prof() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profs (user_id, nom) values (new.id, split_part(new.email, '@', 1))
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists nouveau_prof_trigger on auth.users;
create trigger nouveau_prof_trigger after insert on auth.users
  for each row execute function public.nouveau_prof();

-- Les comptes déjà créés avant ce script deviennent aussi enseignants
insert into public.profs (user_id, nom)
  select id, split_part(email, '@', 1) from auth.users
  on conflict (user_id) do nothing;

-- ---------- Accès par l'API (nécessaire si « Grant API access » n'est pas coché) ----------
grant usage on schema public to anon, authenticated;
grant select on public.eleves, public.fiches, public.morceaux to anon;
grant select, insert, update, delete on public.eleves, public.fiches, public.morceaux, public.profs to authenticated;
grant execute on function public.est_prof(), public.est_admin() to anon, authenticated;

-- ---------- Droits (Row Level Security) ----------

alter table public.profs    enable row level security;
alter table public.eleves   enable row level security;
alter table public.fiches   enable row level security;
alter table public.morceaux enable row level security;

-- profs
drop policy if exists profs_lecture on public.profs;
create policy profs_lecture on public.profs for select to authenticated using (public.est_prof());
drop policy if exists profs_modif on public.profs;
create policy profs_modif on public.profs for update to authenticated
  using (public.est_admin() or user_id = auth.uid())
  with check (public.est_admin() or (user_id = auth.uid() and admin = false));
drop policy if exists profs_suppr on public.profs;
create policy profs_suppr on public.profs for delete to authenticated using (public.est_admin());

-- eleves : la tablette (sans compte) voit les élèves actifs ; seuls les admins modifient
drop policy if exists eleves_tablette on public.eleves;
create policy eleves_tablette on public.eleves for select to anon using (actif);
drop policy if exists eleves_profs on public.eleves;
create policy eleves_profs on public.eleves for select to authenticated using (public.est_prof());
-- chaque enseignant crée et gère ses élèves ; l'admin gère tout
drop policy if exists eleves_admin on public.eleves;
drop policy if exists eleves_ajout on public.eleves;
create policy eleves_ajout on public.eleves for insert to authenticated
  with check (public.est_prof() and cree_par = auth.uid());
drop policy if exists eleves_modif on public.eleves;
create policy eleves_modif on public.eleves for update to authenticated
  using (cree_par = auth.uid() or public.est_admin())
  with check (cree_par = auth.uid() or public.est_admin());
drop policy if exists eleves_suppr on public.eleves;
create policy eleves_suppr on public.eleves for delete to authenticated
  using (cree_par = auth.uid() or public.est_admin());

-- fiches : la tablette voit les fiches visibles ; chacun gère les siennes, l'admin gère tout
drop policy if exists fiches_tablette on public.fiches;
create policy fiches_tablette on public.fiches for select to anon using (visible);
drop policy if exists fiches_profs on public.fiches;
create policy fiches_profs on public.fiches for select to authenticated using (public.est_prof());
drop policy if exists fiches_ajout on public.fiches;
create policy fiches_ajout on public.fiches for insert to authenticated
  with check (public.est_prof() and auteur = auth.uid());
drop policy if exists fiches_modif on public.fiches;
create policy fiches_modif on public.fiches for update to authenticated
  using (auteur = auth.uid() or public.est_admin())
  with check (auteur = auth.uid() or public.est_admin());
drop policy if exists fiches_suppr on public.fiches;
create policy fiches_suppr on public.fiches for delete to authenticated
  using (auteur = auth.uid() or public.est_admin());

-- morceaux
drop policy if exists morceaux_tablette on public.morceaux;
create policy morceaux_tablette on public.morceaux for select to anon
  using (exists (select 1 from public.fiches f where f.id = fiche_id and f.visible));
drop policy if exists morceaux_profs on public.morceaux;
create policy morceaux_profs on public.morceaux for select to authenticated using (public.est_prof());
drop policy if exists morceaux_gestion on public.morceaux;
create policy morceaux_gestion on public.morceaux for all to authenticated
  using (exists (select 1 from public.fiches f where f.id = fiche_id and (f.auteur = auth.uid() or public.est_admin())))
  with check (exists (select 1 from public.fiches f where f.id = fiche_id and (f.auteur = auth.uid() or public.est_admin())));

-- ---------- Stockage des fichiers (pages, PDF, sons, images des héros) ----------

insert into storage.buckets (id, name, public)
  values ('fiches', 'fiches', true)
  on conflict (id) do update set public = true;

drop policy if exists fichiers_lecture_profs on storage.objects;
create policy fichiers_lecture_profs on storage.objects for select to authenticated
  using (bucket_id = 'fiches' and public.est_prof());
drop policy if exists fichiers_ajout_profs on storage.objects;
create policy fichiers_ajout_profs on storage.objects for insert to authenticated
  with check (bucket_id = 'fiches' and public.est_prof());
drop policy if exists fichiers_modif_profs on storage.objects;
create policy fichiers_modif_profs on storage.objects for update to authenticated
  using (bucket_id = 'fiches' and public.est_prof());
drop policy if exists fichiers_suppr_profs on storage.objects;
create policy fichiers_suppr_profs on storage.objects for delete to authenticated
  using (bucket_id = 'fiches' and public.est_prof());

-- =====================================================================
--  DERNIÈRE ÉTAPE (une seule fois) : te donner les droits d'administrateur.
--  Crée d'abord ton propre compte (Authentication > Users > Add user),
--  remplace l'adresse ci-dessous par la tienne, puis lance seulement ces 2 lignes :
--
--  update public.profs set admin = true, nom = 'Lucas'
--    where user_id = (select id from auth.users where email = 'TON.ADRESSE@ac-lille.fr');
-- =====================================================================
