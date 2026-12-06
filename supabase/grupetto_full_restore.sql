
-- =========================================================
-- Grupetto : schéma complet (multi-courses) + données de test
-- À coller tel quel dans Supabase > SQL Editor > Run
-- =========================================================

create table public.giro_races (
  id text primary key, name text not null, short text not null,
  discipline text not null check (discipline in ('road','cx')),
  kind text not null check (kind in ('stage_race','one_day')),
  series text, location text, tz text not null default 'Europe/Rome',
  accent text not null, accent_soft text not null,
  first_start timestamptz not null, start_time_confirmed boolean not null default true
);

create table public.giro_stages (
  race_id text not null references public.giro_races(id) on delete cascade,
  n int not null, date date not null, start_time timestamptz not null,
  start_city text not null, finish_city text not null, km numeric, elev_m int,
  type text not null check (type in ('flat','hilly','mountain','itt','cx')),
  finale text not null, climbs jsonb default '[]',
  primary key (race_id, n)
);

create table public.giro_riders (
  race_id text not null references public.giro_races(id) on delete cascade,
  slug text not null, first_name text not null, last_name text not null,
  team text not null, team_slug text not null, nat text, dob date, bib int,
  photo_url text, photo_page text, photo_author text, photo_license text,
  primary key (race_id, slug)
);

create table public.giro_suggestions (
  race_id text not null, target text not null, rank int not null, rider_slug text not null, score numeric,
  primary key (race_id, target, rank),
  foreign key (race_id, rider_slug) references public.giro_riders(race_id, slug) on delete cascade
);

create table public.giro_results (
  race_id text not null, target text not null, rider_slug text not null,
  primary key (race_id, target),
  foreign key (race_id, rider_slug) references public.giro_riders(race_id, slug)
);

create table public.giro_leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique not null default upper(substr(md5(random()::text),1,6)),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz default now()
);

create table public.giro_members (
  league_id uuid references public.giro_leagues(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade default auth.uid(),
  display_name text not null,
  primary key (league_id, user_id)
);

create table public.giro_bets (
  user_id uuid references auth.users(id) on delete cascade default auth.uid(),
  race_id text not null, target text not null, rider_slug text not null,
  updated_at timestamptz default now(),
  primary key (user_id, race_id, target),
  foreign key (race_id, rider_slug) references public.giro_riders(race_id, slug)
);

-- Fenêtres : étape / course d'un jour = J-1 00:00 (fuseau de la course) → départ ; maillots = J-7 → 1er départ
create or replace function public.giro_window(p_race text, p_target text)
returns table(opens_at timestamptz, closes_at timestamptz)
language sql stable security definer set search_path = public as $$
  select ((s.date - 1)::timestamp at time zone r.tz), s.start_time
    from giro_stages s join giro_races r on r.id = s.race_id
   where p_target like 'stage:%' and s.race_id = p_race and s.n = split_part(p_target, ':', 2)::int
  union all
  select ((r.first_start at time zone r.tz)::date - 7)::timestamp at time zone r.tz, r.first_start
    from giro_races r
   where p_target in ('rose','cyclamen','azzurra','bianca') and r.id = p_race and r.kind = 'stage_race';
$$;
create or replace function public.giro_is_open(p_race text, p_target text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select now() >= opens_at and now() < closes_at from giro_window(p_race, p_target)), false);
$$;
create or replace function public.giro_is_locked(p_race text, p_target text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select now() >= closes_at from giro_window(p_race, p_target)), false);
$$;
create or replace function public.giro_in_league_with(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from giro_members a join giro_members b using (league_id)
                  where a.user_id = auth.uid() and b.user_id = p_user);
$$;
create or replace function public.giro_join_league(p_code text, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from giro_leagues where code = upper(trim(p_code));
  if v is null then raise exception 'Code inconnu'; end if;
  insert into giro_members(league_id, user_id, display_name) values (v, auth.uid(), p_name)
  on conflict (league_id, user_id) do update set display_name = excluded.display_name;
  return v;
end $$;
-- Barème : étape 10, course d'un jour 20, rosa 50, autres maillots 30
create or replace function public.giro_points2(p_race text, p_target text) returns int language sql stable set search_path = public as $$
  select case when p_target like 'stage:%' then (case when (select kind from giro_races where id = p_race) = 'one_day' then 20 else 10 end)
              when p_target = 'rose' then 50 else 30 end;
$$;
create or replace function public.giro_leaderboard(p_league uuid, p_race text default null)
returns table(user_id uuid, display_name text, points bigint, good_picks bigint)
language sql stable security definer set search_path = public as $$
  select m.user_id, m.display_name,
         coalesce(sum(giro_points2(b.race_id, b.target)) filter (where r.rider_slug = b.rider_slug), 0),
         count(*) filter (where r.rider_slug = b.rider_slug)
    from giro_members m
    left join giro_bets b on b.user_id = m.user_id and (p_race is null or b.race_id = p_race)
    left join giro_results r on r.race_id = b.race_id and r.target = b.target
   where m.league_id = p_league
     and exists (select 1 from giro_members me where me.league_id = p_league and me.user_id = auth.uid())
   group by m.user_id, m.display_name
   order by 3 desc, 4 desc;
$$;

alter table public.giro_races enable row level security;
alter table public.giro_stages enable row level security;
alter table public.giro_riders enable row level security;
alter table public.giro_suggestions enable row level security;
alter table public.giro_results enable row level security;
alter table public.giro_leagues enable row level security;
alter table public.giro_members enable row level security;
alter table public.giro_bets enable row level security;

create policy "lecture" on public.giro_races for select to authenticated using (true);
create policy "lecture" on public.giro_stages for select to authenticated using (true);
create policy "lecture" on public.giro_riders for select to authenticated using (true);
create policy "lecture" on public.giro_suggestions for select to authenticated using (true);
create policy "lecture" on public.giro_results for select to authenticated using (true);
create policy "voir ses ligues" on public.giro_leagues for select to authenticated
  using (owner = auth.uid() or exists (select 1 from giro_members m where m.league_id = id and m.user_id = auth.uid()));
create policy "creer ligue" on public.giro_leagues for insert to authenticated with check (owner = auth.uid());
create policy "voir membres" on public.giro_members for select to authenticated
  using (user_id = auth.uid() or giro_in_league_with(user_id));
create policy "rejoindre" on public.giro_members for insert to authenticated with check (user_id = auth.uid());
create policy "quitter" on public.giro_members for delete to authenticated using (user_id = auth.uid());
create policy "voir paris" on public.giro_bets for select to authenticated
  using (user_id = auth.uid() or (giro_is_locked(race_id, target) and giro_in_league_with(user_id)));
create policy "parier" on public.giro_bets for insert to authenticated
  with check (user_id = auth.uid() and giro_is_open(race_id, target));
create policy "modifier pari" on public.giro_bets for update to authenticated
  using (user_id = auth.uid() and giro_is_open(race_id, target))
  with check (user_id = auth.uid() and giro_is_open(race_id, target));
create policy "annuler pari" on public.giro_bets for delete to authenticated
  using (user_id = auth.uid() and giro_is_open(race_id, target));

-- ====================== Données ======================
insert into giro_races values
 ('giro-2027','Giro d''Italia 2027','GIR','road','stage_race','Grand Tour','Italie','Europe/Rome','#F5A3C7','#FCE3EE','2027-05-08 13:00 Europe/Rome',false),
 ('ruddervoorde-2026','Superprestige Ruddervoorde','CX','cx','one_day','Superprestige 5/8','Ruddervoorde (BEL)','Europe/Brussels','#A8D672','#E6F4D6','2026-12-06 15:00 Europe/Brussels',false);


insert into giro_stages(race_id,n,date,start_time,start_city,finish_city,km,elev_m,type,finale,climbs) values
('giro-2027',1,'2027-05-08','2027-05-08 13:00 Europe/Rome','Trieste','Trieste',172,'2400','hilly','punchy','["Preneberg"]'::jsonb),
('giro-2027',2,'2027-05-09','2027-05-09 13:00 Europe/Rome','Ljubljana','Koper',166,'2200','hilly','sprint','["Srgasi"]'::jsonb),
('giro-2027',3,'2027-05-10','2027-05-10 13:00 Europe/Rome','Cervignano del Friuli','Possagno',163,'1450','hilly','sprint','[]'::jsonb),
('giro-2027',4,'2027-05-11','2027-05-11 13:00 Europe/Rome','Argenta','Misano Adriatico',151,null,'flat','sprint','[]'::jsonb),
('giro-2027',5,'2027-05-12','2027-05-12 13:00 Europe/Rome','Filottrano','Sarnano-Sassotetto',139,null,'mountain','summit','["Sassotetto (13,1 km à 7,4 %)"]'::jsonb),
('giro-2027',6,'2027-05-13','2027-05-13 13:00 Europe/Rome','Alba Adriatica','Lanciano',148,null,'hilly','punchy','["Ripa Teatina", "Chieti"]'::jsonb),
('giro-2027',7,'2027-05-14','2027-05-14 14:00 Europe/Rome','Sulmona','Campo di Giove',19.6,null,'itt','uphill_itt','[]'::jsonb),
('giro-2027',8,'2027-05-15','2027-05-15 13:00 Europe/Rome','Trasacco','Napoli',219,null,'hilly','sprint','["Monte di Procida"]'::jsonb),
('giro-2027',9,'2027-05-16','2027-05-16 13:00 Europe/Rome','Itri','Subiaco-Monte Livata',180,null,'mountain','summit','["Monte Livata (13,9 km à 6,9 %, max 17 %)"]'::jsonb),
('giro-2027',10,'2027-05-18','2027-05-18 13:00 Europe/Rome','Palombara Sabina','Norcia',218,null,'hilly','breakaway','[]'::jsonb),
('giro-2027',11,'2027-05-19','2027-05-19 13:00 Europe/Rome','Gualdo Tadino','Scarperia (Mugello)',220,null,'hilly','sprint','[]'::jsonb),
('giro-2027',12,'2027-05-20','2027-05-20 13:00 Europe/Rome','Montecatini Terme','Zeri',173,null,'mountain','summit','["Zum Zeri / Passo dei Due Santi"]'::jsonb),
('giro-2027',13,'2027-05-21','2027-05-21 13:00 Europe/Rome','Borgo Val di Taro','Reggio Emilia',176,null,'flat','sprint','[]'::jsonb),
('giro-2027',14,'2027-05-22','2027-05-22 13:00 Europe/Rome','Cantù','Piani di Bobbio',187,null,'mountain','summit','["Madonna del Ghisallo", "Culmine San Pietro", "Miragolo San Salvatore", "Piani di Bobbio (10,1 km à 9 %, max 18 %)"]'::jsonb),
('giro-2027',15,'2027-05-23','2027-05-23 14:00 Europe/Rome','Monza','Milano',37.3,null,'itt','flat_itt','[]'::jsonb),
('giro-2027',16,'2027-05-25','2027-05-25 13:00 Europe/Rome','Sondrio','Aprica',192,'5700','mountain','descent','["Mortirolo", "Gavia (Cima Coppi)", "Mortirolo"]'::jsonb),
('giro-2027',17,'2027-05-26','2027-05-26 13:00 Europe/Rome','Chiari','Vo''',194,null,'hilly','sprint','[]'::jsonb),
('giro-2027',18,'2027-05-27','2027-05-27 13:00 Europe/Rome','Rovereto','Madonna di Campiglio',154,null,'mountain','summit','["Passo Ballino", "Passo Durone", "Passo Daone", "Madonna di Campiglio"]'::jsonb),
('giro-2027',19,'2027-05-28','2027-05-28 13:00 Europe/Rome','Rovereto','Sacile',199,null,'flat','sprint','[]'::jsonb),
('giro-2027',20,'2027-05-29','2027-05-29 13:00 Europe/Rome','Pordenone','Monte Zoncolan',180,null,'mountain','summit','["Duron", "Sella Valcalda", "Monte Zoncolan"]'::jsonb),
('giro-2027',21,'2027-05-30','2027-05-30 13:00 Europe/Rome','Roma','Roma',131,null,'flat','sprint','[]'::jsonb),
('ruddervoorde-2026',1,'2026-12-06','2026-12-06 15:00 Europe/Brussels','Ruddervoorde','Ruddervoorde',null,null,'cx','cx','[]'::jsonb);

insert into giro_riders(race_id,slug,first_name,last_name,team,team_slug,nat,dob,photo_url,photo_page,photo_author,photo_license) values
('giro-2027','groves-kaden','Kaden','Groves','ALPECIN-PREMIER TECH','alpecin-premier-tech','AUS','1998-12-23','https://commons.wikimedia.org/wiki/Special:FilePath/Kaden_Groves_(Rund_um_Köln_2022).jpg?width=300','https://commons.wikimedia.org/wiki/File:Kaden_Groves_(Rund_um_Köln_2022).jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','bayer-tobias','Tobias','Bayer','ALPECIN-PREMIER TECH','alpecin-premier-tech','AUT','1999-11-17','https://commons.wikimedia.org/wiki/Special:FilePath/Tobias_Bayer_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Tobias_Bayer_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','busatto-francesco','Francesco','Busatto','ALPECIN-PREMIER TECH','alpecin-premier-tech','ITA','2002-11-01','https://commons.wikimedia.org/wiki/Special:FilePath/Francesco_Busatto_-_2023_UCI_Road_World_Championships_(Men''s_under-23_road_race).jpg?width=300','https://commons.wikimedia.org/wiki/File:Francesco_Busatto_-_2023_UCI_Road_World_Championships_(Men''s_under-23_road_race).jpg','Cs-wolves','CC BY-SA 4.0'),
('giro-2027','geens-jonas','Jonas','Geens','ALPECIN-PREMIER TECH','alpecin-premier-tech','BEL','1999-01-04','https://commons.wikimedia.org/wiki/Special:FilePath/Jonas_Geens_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Jonas_Geens_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','planckaert-edward','Edward','Planckaert','ALPECIN-PREMIER TECH','alpecin-premier-tech','BEL','1995-02-01','https://commons.wikimedia.org/wiki/Special:FilePath/Rund_um_Köln_2022_004.jpg?width=300','https://commons.wikimedia.org/wiki/File:Rund_um_Köln_2022_004.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','plowright-jensen','Jensen','Plowright','ALPECIN-PREMIER TECH','alpecin-premier-tech','AUS','2000-05-15','https://commons.wikimedia.org/wiki/Special:FilePath/Rund_um_Köln_2023_86.jpg?width=300','https://commons.wikimedia.org/wiki/File:Rund_um_Köln_2023_86.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','price-pejtersen-johan','Johan','Price-Pejtersen','ALPECIN-PREMIER TECH','alpecin-premier-tech','DEN','1999-05-26','https://commons.wikimedia.org/wiki/Special:FilePath/Johan_Price-Pejtersen_2018_WCh.jpg?width=300','https://commons.wikimedia.org/wiki/File:Johan_Price-Pejtersen_2018_WCh.jpg','Granada','CC BY-SA 4.0'),
('giro-2027','vergallito-luca','Luca','Vergallito','ALPECIN-PREMIER TECH','alpecin-premier-tech','ITA','1997-09-14','https://commons.wikimedia.org/wiki/Special:FilePath/Luca_Vergallito_at_the_rider_presentation_of_Itzulia_Basque_Country_2024.jpg?width=300','https://commons.wikimedia.org/wiki/File:Luca_Vergallito_at_the_rider_presentation_of_Itzulia_Basque_Country_2024.jpg','Hugo LUC','CC BY-SA 4.0'),
('giro-2027','buitrago-santiago','Santiago','Buitrago','BAHRAIN VICTORIOUS','bahrain-victorious','COL','1999-09-26','https://commons.wikimedia.org/wiki/Special:FilePath/2020_Fleche_Wallonne_Santiago_Buitrago.jpg?width=300','https://commons.wikimedia.org/wiki/File:2020_Fleche_Wallonne_Santiago_Buitrago.jpg','Hoebele','CC BY-SA 4.0'),
('giro-2027','caruso-damiano','Damiano','Caruso','BAHRAIN VICTORIOUS','bahrain-victorious','ITA','1987-10-12','https://commons.wikimedia.org/wiki/Special:FilePath/Damiano_Caruso.jpg?width=300','https://commons.wikimedia.org/wiki/File:Damiano_Caruso.jpg','Goldmund100','CC BY-SA 3.0'),
('giro-2027','miholjevic-fran','Fran','Miholjevic','BAHRAIN VICTORIOUS','bahrain-victorious','CRO','2002-08-02','https://commons.wikimedia.org/wiki/Special:FilePath/-136_Fran_Miholjević_(53934755703)_(cropped).jpg?width=300','https://commons.wikimedia.org/wiki/File:-136_Fran_Miholjević_(53934755703)_(cropped).jpg','_morgado','CC BY 2.0'),
('giro-2027','eulalio-afonso-oliveira','Afonso Oliveira','Eulalio','BAHRAIN VICTORIOUS','bahrain-victorious','POR','2001-09-30','https://commons.wikimedia.org/wiki/Special:FilePath/Giro_2025_-_Afonso_Eulálio.jpg?width=300','https://commons.wikimedia.org/wiki/File:Giro_2025_-_Afonso_Eulálio.jpg','filip bossuyt','CC BY 2.0'),
('giro-2027','paasschens-mathijs','Mathijs','Paasschens','BAHRAIN VICTORIOUS','bahrain-victorious','NED','1996-03-18','https://commons.wikimedia.org/wiki/Special:FilePath/2019_Tour_of_Austria_–_3rd_stage_20190608_(07).jpg?width=300','https://commons.wikimedia.org/wiki/File:2019_Tour_of_Austria_–_3rd_stage_20190608_(07).jpg','--Steindy (talk) 15:39, 4 August 2019 (UTC)','CC BY-SA 4.0'),
('giro-2027','segaert-alec','Alec','Segaert','BAHRAIN VICTORIOUS','bahrain-victorious','BEL','2003-01-16','https://commons.wikimedia.org/wiki/Special:FilePath/2024_UCI_Road_World_Championships_Zurich_Men_U23_Road_Race_94_(Alec_Segaert).jpg?width=300','https://commons.wikimedia.org/wiki/File:2024_UCI_Road_World_Championships_Zurich_Men_U23_Road_Race_94_(Alec_Segaert).jpg','Albinfo','CC BY-SA 4.0'),
('giro-2027','stannard-robert','Robert','Stannard','BAHRAIN VICTORIOUS','bahrain-victorious','AUS','1998-09-16','https://commons.wikimedia.org/wiki/Special:FilePath/Robert_Stannard_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Robert_Stannard_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','zambanini-edoardo','Edoardo','Zambanini','BAHRAIN VICTORIOUS','bahrain-victorious','ITA','2001-04-21','https://commons.wikimedia.org/wiki/Special:FilePath/2019_UCI_Juniors_Track_World_Championships_336.jpg?width=300','https://commons.wikimedia.org/wiki/File:2019_UCI_Juniors_Track_World_Championships_336.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','magli-filippo','Filippo','Magli','BARDIANI CSF 7 SABER','bardiani-csf-7-saber','ITA','1999-04-29','https://commons.wikimedia.org/wiki/Special:FilePath/Saint-Amand-les-Eaux_-_Paris-Roubaix_juniors,_9_avril_2017,_départ_(A67).JPG?width=300','https://commons.wikimedia.org/wiki/File:Saint-Amand-les-Eaux_-_Paris-Roubaix_juniors,_9_avril_2017,_départ_(A67).JPG','Jérémy-Günther-Heinz Jähnick','CC BY-SA 3.0'),
('giro-2027','marcellusi-martin','Martin','Marcellusi','BARDIANI CSF 7 SABER','bardiani-csf-7-saber','ITA','2000-04-05','https://commons.wikimedia.org/wiki/Special:FilePath/Martin_Marcellusi,_Giro_d''Italia_2023.jpg?width=300','https://commons.wikimedia.org/wiki/File:Martin_Marcellusi,_Giro_d''Italia_2023.jpg','Martino Photos','CC BY-SA 2.0'),
('giro-2027','paletti-luca','Luca','Paletti','BARDIANI CSF 7 SABER','bardiani-csf-7-saber','ITA','2004-06-05','https://commons.wikimedia.org/wiki/Special:FilePath/Memorial_Marco_Pantani_2026_-_Luca_Paletti.jpg?width=300','https://commons.wikimedia.org/wiki/File:Memorial_Marco_Pantani_2026_-_Luca_Paletti.jpg','Melange','CC BY-SA 4.0'),
('giro-2027','rojas-naranjo-vicente-rodrigo','Vicente Rodrigo','Rojas Naranjo','BARDIANI CSF 7 SABER','bardiani-csf-7-saber','CHI','2002-04-30','https://commons.wikimedia.org/wiki/Special:FilePath/Vicente_Rojas_-_2023_UCI_Road_World_Championships_(Men''s_under-23_road_race).jpg?width=300','https://commons.wikimedia.org/wiki/File:Vicente_Rojas_-_2023_UCI_Road_World_Championships_(Men''s_under-23_road_race).jpg','Cs-wolves','CC BY-SA 4.0'),
('giro-2027','tarozzi-manuele','Manuele','Tarozzi','BARDIANI CSF 7 SABER','bardiani-csf-7-saber','ITA','1998-06-20','https://commons.wikimedia.org/wiki/Special:FilePath/Ci2021Imola-iner-2.jpg?width=300','https://commons.wikimedia.org/wiki/File:Ci2021Imola-iner-2.jpg','Mmarans','CC BY-SA 4.0'),
('giro-2027','tsvetkov-nikita','Nikita','Tsvetkov','BARDIANI CSF 7 SABER','bardiani-csf-7-saber','UZB','2005-02-14','https://commons.wikimedia.org/wiki/Special:FilePath/Paris2024_-_Men''s_Road_Race_-_10_-_Tsvetkov.jpg?width=300','https://commons.wikimedia.org/wiki/File:Paris2024_-_Men''s_Road_Race_-_10_-_Tsvetkov.jpg','Rz98','CC BY-SA 4.0'),
('giro-2027','turconi-filippo','Filippo','Turconi','BARDIANI CSF 7 SABER','bardiani-csf-7-saber','ITA','2005-10-20','https://commons.wikimedia.org/wiki/Special:FilePath/Memorial_Marco_Pantani_2026_-_Filippo_Turconi.jpg?width=300','https://commons.wikimedia.org/wiki/File:Memorial_Marco_Pantani_2026_-_Filippo_Turconi.jpg','Melange','CC BY-SA 4.0'),
('giro-2027','zanoncello-enrico','Enrico','Zanoncello','BARDIANI CSF 7 SABER','bardiani-csf-7-saber','ITA','1997-08-02','https://commons.wikimedia.org/wiki/Special:FilePath/Enrico_Zanoncello_at_Tour_of_Norway_2023.JPG?width=300','https://commons.wikimedia.org/wiki/File:Enrico_Zanoncello_at_Tour_of_Norway_2023.JPG','Løken (User:Løken)','CC BY-SA 4.0'),
('giro-2027','gall-felix','Felix','Gall','DECATHLON CMA CGM TEAM','decathlon-cma-cgm-team','AUT','1998-02-27','https://commons.wikimedia.org/wiki/Special:FilePath/Rund_um_Köln_2019_102.jpg?width=300','https://commons.wikimedia.org/wiki/File:Rund_um_Köln_2019_102.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','lund-andresen-tobias','Tobias','Lund Andresen','DECATHLON CMA CGM TEAM','decathlon-cma-cgm-team','DEN','2002-08-20','https://commons.wikimedia.org/wiki/Special:FilePath/Tobias_Lund_Andresen_(2024-08-18).jpeg?width=300','https://commons.wikimedia.org/wiki/File:Tobias_Lund_Andresen_(2024-08-18).jpeg','Leif Jørgensen','CC BY-SA 4.0'),
('giro-2027','gudmestad-tord','Tord','Gudmestad','DECATHLON CMA CGM TEAM','decathlon-cma-cgm-team','NOR','2001-05-08','https://commons.wikimedia.org/wiki/Special:FilePath/Tord_Gudmestad_-_2023_UCI_Road_World_Championships_(Men''s_under-23_road_race).jpg?width=300','https://commons.wikimedia.org/wiki/File:Tord_Gudmestad_-_2023_UCI_Road_World_Championships_(Men''s_under-23_road_race).jpg','Cs-wolves','CC BY-SA 4.0'),
('giro-2027','muhlberger-gregor','Gregor','Muhlberger','DECATHLON CMA CGM TEAM','decathlon-cma-cgm-team','AUT','1994-04-04','https://commons.wikimedia.org/wiki/Special:FilePath/Oudenaarde_-_Ronde_van_Vlaanderen_Beloften,_11_april_2015_(B100).JPG?width=300','https://commons.wikimedia.org/wiki/File:Oudenaarde_-_Ronde_van_Vlaanderen_Beloften,_11_april_2015_(B100).JPG','Jérémy-Günther-Heinz Jähnick','CC BY-SA 3.0'),
('giro-2027','naesen-oliver','Oliver','Naesen','DECATHLON CMA CGM TEAM','decathlon-cma-cgm-team','BEL','1990-09-16','https://commons.wikimedia.org/wiki/Special:FilePath/Oliver_Naesen_(2020).jpg?width=300','https://commons.wikimedia.org/wiki/File:Oliver_Naesen_(2020).jpg','Joost Pauwels','CC0'),
('giro-2027','pedersen-rasmus-sojberg','Rasmus Søjberg','Pedersen','DECATHLON CMA CGM TEAM','decathlon-cma-cgm-team','DEN','2002-07-09','https://commons.wikimedia.org/wiki/Special:FilePath/TBL2025-05_Rasmus_Søjberg.jpg?width=300','https://commons.wikimedia.org/wiki/File:TBL2025-05_Rasmus_Søjberg.jpg','MFonzatti','CC BY-SA 4.0'),
('giro-2027','scotson-callum','Callum','Scotson','DECATHLON CMA CGM TEAM','decathlon-cma-cgm-team','AUS','1996-08-10','https://commons.wikimedia.org/wiki/Special:FilePath/UCI_Track_World_Championships_2018_112.jpg?width=300','https://commons.wikimedia.org/wiki/File:UCI_Track_World_Championships_2018_112.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','staune-mittet-johannes','Johannes','Staune-Mittet','DECATHLON CMA CGM TEAM','decathlon-cma-cgm-team','NOR','2002-01-18','https://commons.wikimedia.org/wiki/Special:FilePath/Johannes_Staune-Mittet_at_Tour_of_Norway_2023.JPG?width=300','https://commons.wikimedia.org/wiki/File:Johannes_Staune-Mittet_at_Tour_of_Norway_2023.JPG','Løken (User:Løken)','CC BY-SA 4.0'),
('giro-2027','cepeda-jefferson-alexander','Jefferson Alexander','Cepeda','EF EDUCATION - EASYPOST','ef-education-easypost','ECU','1998-06-16','https://commons.wikimedia.org/wiki/Special:FilePath/Podium_Étape_3_Tour_Ain_2024_-_Alexander_Cepeda.jpg?width=300','https://commons.wikimedia.org/wiki/File:Podium_Étape_3_Tour_Ain_2024_-_Alexander_Cepeda.jpg','Chabe01','CC BY-SA 4.0'),
('giro-2027','battistella-samuele','Samuele','Battistella','EF EDUCATION - EASYPOST','ef-education-easypost','ITA','1998-11-14','https://commons.wikimedia.org/wiki/Special:FilePath/2020_Fleche_Wallonne_Samuele_Battistella.jpg?width=300','https://commons.wikimedia.org/wiki/File:2020_Fleche_Wallonne_Samuele_Battistella.jpg','Hoebele','CC BY-SA 4.0'),
('giro-2027','beloki-fernandez-markel','Markel','Beloki Fernandez','EF EDUCATION - EASYPOST','ef-education-easypost','ESP','2005-07-27','https://commons.wikimedia.org/wiki/Special:FilePath/2024_UCI_Road_World_Championships_Zurich_Men_U23_ITT_98.jpg?width=300','https://commons.wikimedia.org/wiki/File:2024_UCI_Road_World_Championships_Zurich_Men_U23_ITT_98.jpg','Albinfo','CC BY-SA 4.0'),
('giro-2027','mihkels-madis','Madis','Mihkels','EF EDUCATION - EASYPOST','ef-education-easypost','EST','2003-05-31','https://commons.wikimedia.org/wiki/Special:FilePath/Rund_um_Köln_2023_81.jpg?width=300','https://commons.wikimedia.org/wiki/File:Rund_um_Köln_2023_81.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','rafferty-darren','Darren','Rafferty','EF EDUCATION - EASYPOST','ef-education-easypost','IRL','2003-07-01','https://commons.wikimedia.org/wiki/Special:FilePath/2024_UCI_Road_World_Championships_Zurich_Men_U23_ITT_88.jpg?width=300','https://commons.wikimedia.org/wiki/File:2024_UCI_Road_World_Championships_Zurich_Men_U23_ITT_88.jpg','Albinfo','CC BY-SA 4.0'),
('giro-2027','shaw-james','James','Shaw','EF EDUCATION - EASYPOST','ef-education-easypost','GBR','1996-06-13','https://commons.wikimedia.org/wiki/Special:FilePath/James_Shaw_-_2019_Tour_of_Britain_(stage_8).jpg?width=300','https://commons.wikimedia.org/wiki/File:James_Shaw_-_2019_Tour_of_Britain_(stage_8).jpg','Cs-wolves','CC BY-SA 4.0'),
('giro-2027','valgren-hundahl-andersen-michael','Michael','Valgren Hundahl (Andersen)','EF EDUCATION - EASYPOST','ef-education-easypost','DEN','1992-02-07','https://commons.wikimedia.org/wiki/Special:FilePath/Michael_Valgren_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Michael_Valgren_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','van-der-lee-jardi-christiaan','Jardi Christiaan','Van der Lee','EF EDUCATION - EASYPOST','ef-education-easypost','NED','2001-08-06',null,null,null,null),
('giro-2027','cavagna-remi','Rémi','Cavagna','GROUPAMA-FDJ UNITED','groupama-fdj-united','FRA','1995-08-10','https://commons.wikimedia.org/wiki/Special:FilePath/2020_Fleche_Wallonne_Remi_Cavagna.jpg?width=300','https://commons.wikimedia.org/wiki/File:2020_Fleche_Wallonne_Remi_Cavagna.jpg','Hoebele','CC BY-SA 4.0'),
('giro-2027','barthe-cyril','Cyril','Barthe','GROUPAMA-FDJ UNITED','groupama-fdj-united','FRA','1996-02-14','https://commons.wikimedia.org/wiki/Special:FilePath/BARTHE_Cyril.jpg?width=300','https://commons.wikimedia.org/wiki/File:BARTHE_Cyril.jpg','FGphotographic','CC BY-SA 4.0'),
('giro-2027','huens-axel','Axel','Huens','GROUPAMA-FDJ UNITED','groupama-fdj-united','FRA','2001-09-05','https://commons.wikimedia.org/wiki/Special:FilePath/Axel_Huens_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Axel_Huens_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','jacobs-johan','Johan','Jacobs','GROUPAMA-FDJ UNITED','groupama-fdj-united','SUI','1997-03-01','https://commons.wikimedia.org/wiki/Special:FilePath/Johan_Jacobs_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Johan_Jacobs_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','kench-joshua','Joshua','Kench','GROUPAMA-FDJ UNITED','groupama-fdj-united','NZL','2001-05-06',null,null,null,null),
('giro-2027','penhoet-paul','Paul','Penhoet','GROUPAMA-FDJ UNITED','groupama-fdj-united','FRA','2001-12-28','https://commons.wikimedia.org/wiki/Special:FilePath/Saint-Amand-les-Eaux_-_Paris-Roubaix_juniors,_14_avril_2019,_départ_(A109).JPG?width=300','https://commons.wikimedia.org/wiki/File:Saint-Amand-les-Eaux_-_Paris-Roubaix_juniors,_14_avril_2019,_départ_(A109).JPG','Jérémy-Günther-Heinz Jähnick','CC BY-SA 3.0'),
('giro-2027','rochas-remy','Remy','Rochas','GROUPAMA-FDJ UNITED','groupama-fdj-united','FRA','1996-05-18','https://commons.wikimedia.org/wiki/Special:FilePath/Rémy_Rochas_au_matin_de_la_troisième_étape_du_Tour_de_l''Ain_2021.jpg?width=300','https://commons.wikimedia.org/wiki/File:Rémy_Rochas_au_matin_de_la_troisième_étape_du_Tour_de_l''Ain_2021.jpg','Benoît Prieur','CC0'),
('giro-2027','rolland-brieuc','Brieuc','Rolland','GROUPAMA-FDJ UNITED','groupama-fdj-united','FRA','2003-08-13','https://commons.wikimedia.org/wiki/Special:FilePath/TDA2024_Brieuc_Rolland.jpg?width=300','https://commons.wikimedia.org/wiki/File:TDA2024_Brieuc_Rolland.jpg','MFonzatti','CC BY-SA 4.0'),
('giro-2027','ciccone-giulio','Giulio','Ciccone','LIDL-TREK','lidl-trek','ITA','1994-12-20','https://commons.wikimedia.org/wiki/Special:FilePath/CICCONE_Giulio.jpg?width=300','https://commons.wikimedia.org/wiki/File:CICCONE_Giulio.jpg','FGphotographic','CC BY-SA 4.0'),
('giro-2027','consonni-simone','Simone','Consonni','LIDL-TREK','lidl-trek','ITA','1994-09-12','https://commons.wikimedia.org/wiki/Special:FilePath/2015_UEC_Track_Elite_European_Championships_219.JPG?width=300','https://commons.wikimedia.org/wiki/File:2015_UEC_Track_Elite_European_Championships_219.JPG','Nicola','CC BY-SA 4.0'),
('giro-2027','gee-derek','Derek','Gee','LIDL-TREK','lidl-trek','CAN','1997-08-03','https://commons.wikimedia.org/wiki/Special:FilePath/UCI_Track_World_Championships_2018_129.jpg?width=300','https://commons.wikimedia.org/wiki/File:UCI_Track_World_Championships_2018_129.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','ghebreigzabhier-amanuel','Amanuel','Ghebreigzabhier','LIDL-TREK','lidl-trek','ERI','1994-08-17','https://commons.wikimedia.org/wiki/Special:FilePath/Vuelta_a_España_2023_Contrarreloj_Valladolid-50.jpg?width=300','https://commons.wikimedia.org/wiki/File:Vuelta_a_España_2023_Contrarreloj_Valladolid-50.jpg','Foveon producciones','CC BY-SA 4.0'),
('giro-2027','milan-jonathan','Jonathan','Milan','LIDL-TREK','lidl-trek','ITA','2000-10-01','https://commons.wikimedia.org/wiki/Special:FilePath/Jonathan_Milan_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Jonathan_Milan_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','sobrero-matteo','Matteo','Sobrero','LIDL-TREK','lidl-trek','ITA','1997-05-14','https://commons.wikimedia.org/wiki/Special:FilePath/Stage_20_Tour_de_France_2024_Col_de_la_Couillole_38.jpg?width=300','https://commons.wikimedia.org/wiki/File:Stage_20_Tour_de_France_2024_Col_de_la_Couillole_38.jpg','kallerna','CC BY-SA 4.0'),
('giro-2027','teutenberg-tim-torn','Tim Torn','Teutenberg','LIDL-TREK','lidl-trek','GER','2002-06-19','https://commons.wikimedia.org/wiki/Special:FilePath/2024_UEC_Track_Elite_European_Championships_033.jpg?width=300','https://commons.wikimedia.org/wiki/File:2024_UEC_Track_Elite_European_Championships_033.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','walscheid-maximilian-richard','Maximilian Richard','Walscheid','LIDL-TREK','lidl-trek','GER','1993-06-13','https://commons.wikimedia.org/wiki/Special:FilePath/Rund_um_Köln_2022_016.jpg?width=300','https://commons.wikimedia.org/wiki/File:Rund_um_Köln_2022_016.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','de-lie-arnaud','Arnaud','De Lie','LOTTO INTERMARCHÉ','lotto-intermarche','BEL','2002-03-16','https://commons.wikimedia.org/wiki/Special:FilePath/Arnaud_De_Lie_(2023).jpg?width=300','https://commons.wikimedia.org/wiki/File:Arnaud_De_Lie_(2023).jpg','Joost Pauwels','CC0'),
('giro-2027','aerts-toon','Toon','Aerts','LOTTO INTERMARCHÉ','lotto-intermarche','BEL','1993-10-19','https://commons.wikimedia.org/wiki/Special:FilePath/Tongeren_-_Ronde_van_Limburg,_15_juni_2014_(B029).JPG?width=300','https://commons.wikimedia.org/wiki/File:Tongeren_-_Ronde_van_Limburg,_15_juni_2014_(B029).JPG','Jérémy-Günther-Heinz Jähnick','CC BY-SA 3.0'),
('giro-2027','giddings-joshua','Joshua','Giddings','LOTTO INTERMARCHÉ','lotto-intermarche','GBR','2003-07-20','https://commons.wikimedia.org/wiki/Special:FilePath/2021_UEC_Track_Jun_&_U23_European_Championships_036.jpg?width=300','https://commons.wikimedia.org/wiki/File:2021_UEC_Track_Jun_&_U23_European_Championships_036.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','gualdi-simone','Simone','Gualdi','LOTTO INTERMARCHÉ','lotto-intermarche','ITA','2005-04-16',null,null,null,null),
('giro-2027','menten-milan','Milan','Menten','LOTTO INTERMARCHÉ','lotto-intermarche','BEL','1996-10-31','https://commons.wikimedia.org/wiki/Special:FilePath/Rund_um_Köln_2023_77.jpg?width=300','https://commons.wikimedia.org/wiki/File:Rund_um_Köln_2023_77.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','rota-lorenzo','Lorenzo','Rota','LOTTO INTERMARCHÉ','lotto-intermarche','ITA','1995-05-23','https://commons.wikimedia.org/wiki/Special:FilePath/Baugy_081_peloton-5,_Lorenzo_Rota.jpg?width=300','https://commons.wikimedia.org/wiki/File:Baugy_081_peloton-5,_Lorenzo_Rota.jpg','Cjp24','CC BY-SA 4.0'),
('giro-2027','rutsch-jonas','Jonas','Rutsch','LOTTO INTERMARCHÉ','lotto-intermarche','GER','1998-01-24','https://commons.wikimedia.org/wiki/Special:FilePath/Rund_um_Köln_2018_047.jpg?width=300','https://commons.wikimedia.org/wiki/File:Rund_um_Köln_2018_047.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','van-eetvelt-lennert','Lennert','Van Eetvelt','LOTTO INTERMARCHÉ','lotto-intermarche','BEL','2001-07-17','https://commons.wikimedia.org/wiki/Special:FilePath/2021-07-25_0713_Lennert_van_Eetvelt_(Tour_Alsace).jpg?width=300','https://commons.wikimedia.org/wiki/File:2021-07-25_0713_Lennert_van_Eetvelt_(Tour_Alsace).jpg','Robin Krahl','CC BY-SA 4.0'),
('giro-2027','mas-enric','Enric','Mas','MOVISTAR TEAM','movistar-team','ESP','1995-01-07','https://commons.wikimedia.org/wiki/Special:FilePath/Enric_Mas_Tour_de_France_2024_Stage_17.jpg?width=300','https://commons.wikimedia.org/wiki/File:Enric_Mas_Tour_de_France_2024_Stage_17.jpg','Wompratte','CC0'),
('giro-2027','aular-sanabria-orluis-alberto','Orluis Alberto','Aular Sanabria','MOVISTAR TEAM','movistar-team','VEN','1996-11-05','https://commons.wikimedia.org/wiki/Special:FilePath/Vuelta_a_España_2023_Contrarreloj_Valladolid-46.jpg?width=300','https://commons.wikimedia.org/wiki/File:Vuelta_a_España_2023_Contrarreloj_Valladolid-46.jpg','Foveon producciones','CC BY-SA 4.0'),
('giro-2027','garcia-cortina-ivan','Ivan','Garcia Cortina','MOVISTAR TEAM','movistar-team','ESP','1995-11-20','https://commons.wikimedia.org/wiki/Special:FilePath/Iván_García_Cortina_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Iván_García_Cortina_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','lopez-perez-juan-pedro','Juan Pedro','Lopez Perez','MOVISTAR TEAM','movistar-team','ESP','1997-07-31','https://commons.wikimedia.org/wiki/Special:FilePath/Juan_pedro_lopez_giro_22.jpg?width=300','https://commons.wikimedia.org/wiki/File:Juan_pedro_lopez_giro_22.jpg','Nathanielrose','CC BY-SA 4.0'),
('giro-2027','milesi-lorenzo','Lorenzo','Milesi','MOVISTAR TEAM','movistar-team','ITA','2002-03-19','https://commons.wikimedia.org/wiki/Special:FilePath/Lorenzo_Milesi_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Lorenzo_Milesi_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','oliveira-nelson','Nélson','Oliveira','MOVISTAR TEAM','movistar-team','POR','1989-03-06','https://commons.wikimedia.org/wiki/Special:FilePath/Zottegem_-_Driedaagse_van_De_Panne-Koksijde,_etappe_2,_1_april_2015,_vertrek_(A106).JPG?width=300','https://commons.wikimedia.org/wiki/File:Zottegem_-_Driedaagse_van_De_Panne-Koksijde,_etappe_2,_1_april_2015,_vertrek_(A106).JPG','Jérémy-Günther-Heinz Jähnick','CC BY-SA 3.0'),
('giro-2027','romo-oliver-javier','Javier','Romo Oliver','MOVISTAR TEAM','movistar-team','ESP','1999-01-06',null,null,null,null),
('giro-2027','rubio-einer','Einer','Rubio','MOVISTAR TEAM','movistar-team','COL','1998-02-22','https://commons.wikimedia.org/wiki/Special:FilePath/Einer_Rubio,_Giro_d''Italia_2023.jpg?width=300','https://commons.wikimedia.org/wiki/File:Einer_Rubio,_Giro_d''Italia_2023.jpg','Martino Photos','CC BY-SA 2.0'),
('giro-2027','bernal-egan','Egan','Bernal','NETCOMPANY INEOS CYCLING TEAM','netcompany-ineos-cycling-team','COL','1997-01-13','https://commons.wikimedia.org/wiki/Special:FilePath/Egan_Bernal_KOERS_2019_uitsnede.jpg?width=300','https://commons.wikimedia.org/wiki/File:Egan_Bernal_KOERS_2019_uitsnede.jpg','Stefaan Beel','CC BY-SA 4.0'),
('giro-2027','arensman-thymen','Thymen','Arensman','NETCOMPANY INEOS CYCLING TEAM','netcompany-ineos-cycling-team','NED','1999-12-04','https://commons.wikimedia.org/wiki/Special:FilePath/2020_Fleche_Wallonne_ThymenArensman.jpg?width=300','https://commons.wikimedia.org/wiki/File:2020_Fleche_Wallonne_ThymenArensman.jpg','Hoebele','CC BY-SA 4.0'),
('giro-2027','ganna-filippo','Filippo','Ganna','NETCOMPANY INEOS CYCLING TEAM','netcompany-ineos-cycling-team','ITA','1996-07-25','https://commons.wikimedia.org/wiki/Special:FilePath/2022-08-17_European_Championships_2022_–_Road_Cycling_Men''s_Time_Trial_by_Sandro_Halank–103.jpg?width=300','https://commons.wikimedia.org/wiki/File:2022-08-17_European_Championships_2022_–_Road_Cycling_Men''s_Time_Trial_by_Sandro_Halank–103.jpg','Sandro Halank, Wikimedia Commons','CC BY-SA 4.0'),
('giro-2027','haig-jack','Jack','Haig','NETCOMPANY INEOS CYCLING TEAM','netcompany-ineos-cycling-team','AUS','1993-09-06','https://commons.wikimedia.org/wiki/Special:FilePath/Jack_Haig,_2023_Paris-Nice.jpg?width=300','https://commons.wikimedia.org/wiki/File:Jack_Haig,_2023_Paris-Nice.jpg','Martino Photos','CC BY-SA 2.0'),
('giro-2027','sheffield-magnus','Magnus','Sheffield','NETCOMPANY INEOS CYCLING TEAM','netcompany-ineos-cycling-team','USA','2002-04-19','https://commons.wikimedia.org/wiki/Special:FilePath/Magnus_Sheffield_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Magnus_Sheffield_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','svestad-baardseng-embret','Embret','Svestad-Baardseng','NETCOMPANY INEOS CYCLING TEAM','netcompany-ineos-cycling-team','NOR',null,null,null,null,null),
('giro-2027','swift-connor','Connor','Swift','NETCOMPANY INEOS CYCLING TEAM','netcompany-ineos-cycling-team','GBR','1995-10-30','https://commons.wikimedia.org/wiki/Special:FilePath/Connor_Swift_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Connor_Swift_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','turner-benjamin','Benjamin','Turner','NETCOMPANY INEOS CYCLING TEAM','netcompany-ineos-cycling-team','GBR',null,null,null,null,null),
('giro-2027','pinarello-alessandro','Alessandro','Pinarello','NSN CYCLING TEAM','nsn-cycling-team','ITA','2003-07-12',null,null,null,null),
('giro-2027','hirt-jan','Jan','Hirt','NSN CYCLING TEAM','nsn-cycling-team','CZE','1991-01-21','https://commons.wikimedia.org/wiki/Special:FilePath/Boussu_-_Grand_Prix_Criquielion,_17_mai_2014,_départ_(B147).JPG?width=300','https://commons.wikimedia.org/wiki/File:Boussu_-_Grand_Prix_Criquielion,_17_mai_2014,_départ_(B147).JPG','Jérémy-Günther-Heinz Jähnick','CC BY-SA 3.0'),
('giro-2027','mullen-ryan','Ryan','Mullen','NSN CYCLING TEAM','nsn-cycling-team','IRL','1994-08-07','https://commons.wikimedia.org/wiki/Special:FilePath/Ryan_Mullen_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Ryan_Mullen_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','schultz-nicholas','Nicholas','Schultz','NSN CYCLING TEAM','nsn-cycling-team','AUS','1994-09-13','https://commons.wikimedia.org/wiki/Special:FilePath/TdB_2015_-_Nick_Schultz.JPG?width=300','https://commons.wikimedia.org/wiki/File:TdB_2015_-_Nick_Schultz.JPG','Petro','CC BY-SA 4.0'),
('giro-2027','smith-dion','Dion','Smith','NSN CYCLING TEAM','nsn-cycling-team','NZL','1993-03-03','https://commons.wikimedia.org/wiki/Special:FilePath/2021_AGR_finish_Dion_Smith.jpg?width=300','https://commons.wikimedia.org/wiki/File:2021_AGR_finish_Dion_Smith.jpg','Hoebele','CC BY-SA 4.0'),
('giro-2027','stewart-jake','Jake','Stewart','NSN CYCLING TEAM','nsn-cycling-team','GBR','1999-10-02','https://commons.wikimedia.org/wiki/Special:FilePath/Jake_Stewart_(2023).jpg?width=300','https://commons.wikimedia.org/wiki/File:Jake_Stewart_(2023).jpg','Joost Pauwels','CC0'),
('giro-2027','strong-corbin','Corbin','Strong','NSN CYCLING TEAM','nsn-cycling-team','NZL','2000-04-30','https://commons.wikimedia.org/wiki/Special:FilePath/UCI_Track_World_Championships_2020_027.jpg?width=300','https://commons.wikimedia.org/wiki/File:UCI_Track_World_Championships_2020_027.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','vernon-ethan','Ethan','Vernon','NSN CYCLING TEAM','nsn-cycling-team','GBR','2000-08-26','https://commons.wikimedia.org/wiki/Special:FilePath/2024_UEC_Track_Elite_European_Championships_079.jpg?width=300','https://commons.wikimedia.org/wiki/File:2024_UEC_Track_Elite_European_Championships_079.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','bax-sjoerd','Sjoerd','Bax','PINARELLO-Q36.5 PRO CYCLING TEAM','pinarello-q36-5-pro-cycling-team','NED','1996-01-06','https://commons.wikimedia.org/wiki/Special:FilePath/Sjoerd_Bax_(2023).jpg?width=300','https://commons.wikimedia.org/wiki/File:Sjoerd_Bax_(2023).jpg','Joost Pauwels','CC0'),
('giro-2027','christen-fabio','Fabio','Christen','PINARELLO-Q36.5 PRO CYCLING TEAM','pinarello-q36-5-pro-cycling-team','SUI','2002-06-29','https://commons.wikimedia.org/wiki/Special:FilePath/Rund_um_Köln_2023_059.jpg?width=300','https://commons.wikimedia.org/wiki/File:Rund_um_Köln_2023_059.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','de-la-cruz-david','David','De la Cruz','PINARELLO-Q36.5 PRO CYCLING TEAM','pinarello-q36-5-pro-cycling-team','ESP','1989-05-06','https://commons.wikimedia.org/wiki/Special:FilePath/GI220032_de_la_cruz_(52123251953).jpg?width=300','https://commons.wikimedia.org/wiki/File:GI220032_de_la_cruz_(52123251953).jpg','filip bossuyt from Kortrijk, Belgium','CC BY 2.0'),
('giro-2027','donovan-mark','Mark','Donovan','PINARELLO-Q36.5 PRO CYCLING TEAM','pinarello-q36-5-pro-cycling-team','GBR','1999-04-03','https://commons.wikimedia.org/wiki/Special:FilePath/2023_ToB_stage_7_-_111_Mark_Donovan.JPG?width=300','https://commons.wikimedia.org/wiki/File:2023_ToB_stage_7_-_111_Mark_Donovan.JPG','Geof Sheppard','CC BY-SA 4.0'),
('giro-2027','gonzalez-lopez-david','David','Gonzalez Lopez','PINARELLO-Q36.5 PRO CYCLING TEAM','pinarello-q36-5-pro-cycling-team','ESP','1996-02-21',null,null,null,null),
('giro-2027','harper-chris','Chris','Harper','PINARELLO-Q36.5 PRO CYCLING TEAM','pinarello-q36-5-pro-cycling-team','AUS','1994-11-23','https://commons.wikimedia.org/wiki/Special:FilePath/Chris_Harper_won_the_overall_young_rider_classification_of_2019_Tour_of_Japan_P5269037.jpg?width=300','https://commons.wikimedia.org/wiki/File:Chris_Harper_won_the_overall_young_rider_classification_of_2019_Tour_of_Japan_P5269037.jpg','Fukumoto','CC BY-SA 4.0'),
('giro-2027','moschetti-matteo','Matteo','Moschetti','PINARELLO-Q36.5 PRO CYCLING TEAM','pinarello-q36-5-pro-cycling-team','ITA','1996-08-14','https://commons.wikimedia.org/wiki/Special:FilePath/Wiki_mosketi_(cropped).jpg?width=300','https://commons.wikimedia.org/wiki/File:Wiki_mosketi_(cropped).jpg','FGphotographic','CC BY-SA 4.0'),
('giro-2027','zukowsky-nickolas','Nickolas','Zukowsky','PINARELLO-Q36.5 PRO CYCLING TEAM','pinarello-q36-5-pro-cycling-team','CAN','1998-06-03','https://commons.wikimedia.org/wiki/Special:FilePath/Nickolas_Zukowsky_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Nickolas_Zukowsky_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','hindley-jai','Jai','Hindley','REDBULL - BORA - HANSGROHE','redbull-bora-hansgrohe','AUS','1996-05-05','https://commons.wikimedia.org/wiki/Special:FilePath/Jai_Hindley_in_Marie_Blanque.jpg?width=300','https://commons.wikimedia.org/wiki/File:Jai_Hindley_in_Marie_Blanque.jpg','Shougissime','CC BY-SA 4.0'),
('giro-2027','aleotti-giovanni','Giovanni','Aleotti','REDBULL - BORA - HANSGROHE','redbull-bora-hansgrohe','ITA','1999-05-25','https://commons.wikimedia.org/wiki/Special:FilePath/ALEOTTI_Giovanni.jpg?width=300','https://commons.wikimedia.org/wiki/File:ALEOTTI_Giovanni.jpg','FGphotographic','CC BY-SA 4.0'),
('giro-2027','denz-nico','Nico','Denz','REDBULL - BORA - HANSGROHE','redbull-bora-hansgrohe','GER','1994-02-15','https://commons.wikimedia.org/wiki/Special:FilePath/Nico_Denz_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Nico_Denz_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','moscon-gianni','Gianni','Moscon','REDBULL - BORA - HANSGROHE','redbull-bora-hansgrohe','ITA','1994-04-20','https://commons.wikimedia.org/wiki/Special:FilePath/Deinze_-_Nokere_Koerse,_16_maart_2016,_vertrek_(B55).JPG?width=300','https://commons.wikimedia.org/wiki/File:Deinze_-_Nokere_Koerse,_16_maart_2016,_vertrek_(B55).JPG','Jérémy-Günther-Heinz Jähnick','CC BY-SA 3.0'),
('giro-2027','pellizzari-giulio','Giulio','Pellizzari','REDBULL - BORA - HANSGROHE','redbull-bora-hansgrohe','ITA','2003-11-21','https://commons.wikimedia.org/wiki/Special:FilePath/GIRO8062_Pellizzari_(53750349298).jpg?width=300','https://commons.wikimedia.org/wiki/File:GIRO8062_Pellizzari_(53750349298).jpg','filip bossuyt from Kortrijk, Belgium','CC BY 2.0'),
('giro-2027','van-dijke-mick','Mick','Van Dijke','REDBULL - BORA - HANSGROHE','redbull-bora-hansgrohe','NED','2000-03-15','https://commons.wikimedia.org/wiki/Special:FilePath/Mick_van_Dijke_-_2023_UCI_Road_World_Championships_(Men''s_road_race).jpg?width=300','https://commons.wikimedia.org/wiki/File:Mick_van_Dijke_-_2023_UCI_Road_World_Championships_(Men''s_road_race).jpg','Cs-wolves','CC BY-SA 4.0'),
('giro-2027','vlasov-aleksandr','Aleksandr','Vlasov','REDBULL - BORA - HANSGROHE','redbull-bora-hansgrohe','RUS','1996-04-23','https://commons.wikimedia.org/wiki/Special:FilePath/Aleksandr_Vlasov_-_2022_Fleche_Wallonne_men_podium1_(cropped).jpg?width=300','https://commons.wikimedia.org/wiki/File:Aleksandr_Vlasov_-_2022_Fleche_Wallonne_men_podium1_(cropped).jpg','Hoebele','CC BY-SA 4.0'),
('giro-2027','zwiehoff-ben','Ben','Zwiehoff','REDBULL - BORA - HANSGROHE','redbull-bora-hansgrohe','GER','1994-02-22','https://commons.wikimedia.org/wiki/Special:FilePath/Ben_Zwiehoff_2016.jpg?width=300','https://commons.wikimedia.org/wiki/File:Ben_Zwiehoff_2016.jpg','Lexware Mountainbike Team','CC0'),
('giro-2027','magnier-paul','Paul','Magnier','SOUDAL QUICK-STEP','soudal-quick-step','FRA','2004-04-14','https://commons.wikimedia.org/wiki/Special:FilePath/Paul_Magnier.jpg?width=300','https://commons.wikimedia.org/wiki/File:Paul_Magnier.jpg','MFonzatti','CC BY-SA 4.0'),
('giro-2027','bastiaens-ayco','Ayco','Bastiaens','SOUDAL QUICK-STEP','soudal-quick-step','BEL','1996-06-03','https://commons.wikimedia.org/wiki/Special:FilePath/Ayco_Bastiaens_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Ayco_Bastiaens_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','garofoli-gianmarco','Gianmarco','Garofoli','SOUDAL QUICK-STEP','soudal-quick-step','ITA','2002-10-06','https://commons.wikimedia.org/wiki/Special:FilePath/Gianmarco_Garofoli_at_the_rider_presentation_of_Itzulia_Basque_Country_stage_3.jpg?width=300','https://commons.wikimedia.org/wiki/File:Gianmarco_Garofoli_at_the_rider_presentation_of_Itzulia_Basque_Country_stage_3.jpg','Hugo LUC','CC BY-SA 4.0'),
('giro-2027','raccagni-noviero-andrea','Andrea','Raccagni Noviero','SOUDAL QUICK-STEP','soudal-quick-step','ITA','2004-01-26','https://commons.wikimedia.org/wiki/Special:FilePath/2024_UCI_Road_World_Championships_Zurich_Men_U23_ITT_106.jpg?width=300','https://commons.wikimedia.org/wiki/File:2024_UCI_Road_World_Championships_Zurich_Men_U23_ITT_106.jpg','Albinfo','CC BY-SA 4.0'),
('giro-2027','stuyven-jasper','Jasper','Stuyven','SOUDAL QUICK-STEP','soudal-quick-step','BEL','1992-04-17','https://commons.wikimedia.org/wiki/Special:FilePath/Jasper_Stuyven_(2023).jpg?width=300','https://commons.wikimedia.org/wiki/File:Jasper_Stuyven_(2023).jpg','Joost Pauwels','CC0'),
('giro-2027','van-den-bossche-fabio','Fabio','Van den Bossche','SOUDAL QUICK-STEP','soudal-quick-step','BEL','2000-09-21','https://commons.wikimedia.org/wiki/Special:FilePath/2019_UEC_Track_Elite_European_Championships_005.jpg?width=300','https://commons.wikimedia.org/wiki/File:2019_UEC_Track_Elite_European_Championships_005.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','van-gestel-dries','Dries','Van Gestel','SOUDAL QUICK-STEP','soudal-quick-step','BEL','1994-09-30','https://commons.wikimedia.org/wiki/Special:FilePath/Dries_Van_Gestel_(2022).jpg?width=300','https://commons.wikimedia.org/wiki/File:Dries_Van_Gestel_(2022).jpg','Joost Pauwels','CC0'),
('giro-2027','zana-filippo','Filippo','Zana','SOUDAL QUICK-STEP','soudal-quick-step','ITA','1999-03-18','https://commons.wikimedia.org/wiki/Special:FilePath/GI220034_bardiani_(52123723170).jpg?width=300','https://commons.wikimedia.org/wiki/File:GI220034_bardiani_(52123723170).jpg','filip bossuyt from Kortrijk, Belgium','CC BY 2.0'),
('giro-2027','oconnor-ben','Ben','O’Connor','TEAM JAYCO ALULA','team-jayco-alula','AUS','1995-11-25','https://commons.wikimedia.org/wiki/Special:FilePath/Oudenaarde_-_Ronde_van_Vlaanderen_Beloften,_9_april_2016_(B095).JPG?width=300','https://commons.wikimedia.org/wiki/File:Oudenaarde_-_Ronde_van_Vlaanderen_Beloften,_9_april_2016_(B095).JPG','Jérémy-Günther-Heinz Jähnick','CC BY-SA 3.0'),
('giro-2027','ackermann-pascal','Pascal','Ackermann','TEAM JAYCO ALULA','team-jayco-alula','GER','1994-01-17','https://commons.wikimedia.org/wiki/Special:FilePath/Rund_um_Köln_2024_006.jpg?width=300','https://commons.wikimedia.org/wiki/File:Rund_um_Köln_2024_006.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','bouwman-koen','Koen','Bouwman','TEAM JAYCO ALULA','team-jayco-alula','NED','1993-12-02','https://commons.wikimedia.org/wiki/Special:FilePath/GI220009_bouwman_(52123463599)_(cropped).jpg?width=300','https://commons.wikimedia.org/wiki/File:GI220009_bouwman_(52123463599)_(cropped).jpg','filip bossuyt from Kortrijk, Belgium','CC BY 2.0'),
('giro-2027','donaldson-robert','Robert','Donaldson','TEAM JAYCO ALULA','team-jayco-alula','GBR','2002-04-08','https://commons.wikimedia.org/wiki/Special:FilePath/Bob_Donaldson_-_2023_UCI_Road_World_Championships_(Men''s_under-23_road_race).jpg?width=300','https://commons.wikimedia.org/wiki/File:Bob_Donaldson_-_2023_UCI_Road_World_Championships_(Men''s_under-23_road_race).jpg','Cs-wolves','CC BY-SA 4.0'),
('giro-2027','engelhardt-felix','Felix','Engelhardt','TEAM JAYCO ALULA','team-jayco-alula','GER','2000-08-19','https://commons.wikimedia.org/wiki/Special:FilePath/Omnium_DM_2016_Köln_25.jpg?width=300','https://commons.wikimedia.org/wiki/File:Omnium_DM_2016_Köln_25.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','hatherly-alan','Alan','Hatherly','TEAM JAYCO ALULA','team-jayco-alula','RSA','1996-03-15','https://commons.wikimedia.org/wiki/Special:FilePath/Alan_Hatherly_2024_MSA_World_Cup.jpg?width=300','https://commons.wikimedia.org/wiki/File:Alan_Hatherly_2024_MSA_World_Cup.jpg','Stephen LaBonte','CC BY-SA 4.0'),
('giro-2027','juul-jensen-christopher','Christopher','Juul Jensen','TEAM JAYCO ALULA','team-jayco-alula','DEN','1989-07-06','https://commons.wikimedia.org/wiki/Special:FilePath/Chris_Juul-Jensen_(2023).jpg?width=300','https://commons.wikimedia.org/wiki/File:Chris_Juul-Jensen_(2023).jpg','Joost Pauwels','CC0'),
('giro-2027','vendrame-andrea','Andrea','Vendrame','TEAM JAYCO ALULA','team-jayco-alula','ITA','1994-07-20','https://commons.wikimedia.org/wiki/Special:FilePath/Andrea_Vendrame_(51464989732).jpg?width=300','https://commons.wikimedia.org/wiki/File:Andrea_Vendrame_(51464989732).jpg','Aurelio Merenda from Italia','CC BY 2.0'),
('giro-2027','barguil-warren','Warren','Barguil','TEAM PICNIC POSTNL RAISIN','team-picnic-postnl-raisin','FRA','1991-10-28','https://commons.wikimedia.org/wiki/Special:FilePath/Warren_Barguil_TDF2022.jpg?width=300','https://commons.wikimedia.org/wiki/File:Warren_Barguil_TDF2022.jpg','Kdraw (Clémence LN)','CC BY-SA 4.0'),
('giro-2027','de-jong-timo','Timo','De Jong','TEAM PICNIC POSTNL RAISIN','team-picnic-postnl-raisin','NED','1999-03-28','https://commons.wikimedia.org/wiki/Special:FilePath/2025_ToBM_Team_Picnic_Post_NL.JPG?width=300','https://commons.wikimedia.org/wiki/File:2025_ToBM_Team_Picnic_Post_NL.JPG','Geof Sheppard','CC BY-SA 4.0'),
('giro-2027','flynn-sean','Sean','Flynn','TEAM PICNIC POSTNL RAISIN','team-picnic-postnl-raisin','GBR','2000-03-02','https://commons.wikimedia.org/wiki/Special:FilePath/Sean_Flynn_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Sean_Flynn_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','hamilton-christopher','Christopher','Hamilton','TEAM PICNIC POSTNL RAISIN','team-picnic-postnl-raisin','AUS','1995-05-18','https://commons.wikimedia.org/wiki/Special:FilePath/Christopher_Hamilton_(51466001828).jpg?width=300','https://commons.wikimedia.org/wiki/File:Christopher_Hamilton_(51466001828).jpg','Aurelio Merenda from Italia','CC BY 2.0'),
('giro-2027','leemreize-gijs','Gijs','Leemreize','TEAM PICNIC POSTNL RAISIN','team-picnic-postnl-raisin','NED','1999-10-23','https://commons.wikimedia.org/wiki/Special:FilePath/2023_NK_Wielrennen_-_Gijs_Leemreize_2.jpg?width=300','https://commons.wikimedia.org/wiki/File:2023_NK_Wielrennen_-_Gijs_Leemreize_2.jpg','Hoebele','CC BY-SA 4.0'),
('giro-2027','naberman-tim','Tim','Naberman','TEAM PICNIC POSTNL RAISIN','team-picnic-postnl-raisin','NED','1999-05-11','https://commons.wikimedia.org/wiki/Special:FilePath/Tim_Naberman_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Tim_Naberman_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','van-den-broek-frank','Frank','Van den Broek','TEAM PICNIC POSTNL RAISIN','team-picnic-postnl-raisin','NED','2000-12-28','https://commons.wikimedia.org/wiki/Special:FilePath/Stage_20_Tour_de_France_2024_Col_de_la_Couillole_45.jpg?width=300','https://commons.wikimedia.org/wiki/File:Stage_20_Tour_de_France_2024_Col_de_la_Couillole_45.jpg','kallerna','CC BY-SA 4.0'),
('giro-2027','van-uden-casper','Casper','Van Uden','TEAM PICNIC POSTNL RAISIN','team-picnic-postnl-raisin','NED','2001-07-22','https://commons.wikimedia.org/wiki/Special:FilePath/Rund_um_Köln_2024_023.jpg?width=300','https://commons.wikimedia.org/wiki/File:Rund_um_Köln_2024_023.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','bais-mattia','Mattia','Bais','TEAM POLTI VISITMALTA','team-polti-visitmalta','ITA','1996-10-19','https://commons.wikimedia.org/wiki/Special:FilePath/Mattia_Bais,_Cycling_team_Friuli_ASD_(2019_GP_Adria_Mobil).jpg?width=300','https://commons.wikimedia.org/wiki/File:Mattia_Bais,_Cycling_team_Friuli_ASD_(2019_GP_Adria_Mobil).jpg','PetarM','CC BY 4.0'),
('giro-2027','crescioli-ludovico','Ludovico','Crescioli','TEAM POLTI VISITMALTA','team-polti-visitmalta','ITA','2003-10-20',null,null,null,null),
('giro-2027','lonardi-giovanni','Giovanni','Lonardi','TEAM POLTI VISITMALTA','team-polti-visitmalta','ITA','1996-11-09',null,null,null,null),
('giro-2027','maestri-mirco','Mirco','Maestri','TEAM POLTI VISITMALTA','team-polti-visitmalta','ITA','1991-10-26','https://commons.wikimedia.org/wiki/Special:FilePath/Mirco_Maestri_(2019_Tour_of_Slovenia,_Stage_5).jpg?width=300','https://commons.wikimedia.org/wiki/File:Mirco_Maestri_(2019_Tour_of_Slovenia,_Stage_5).jpg','PetarM','CC BY 4.0'),
('giro-2027','mifsud-andrea','Andrea','Mifsud','TEAM POLTI VISITMALTA','team-polti-visitmalta','MLT','1999-05-28','https://commons.wikimedia.org/wiki/Special:FilePath/Andrea_Mifsud_photo.jpg?width=300','https://commons.wikimedia.org/wiki/File:Andrea_Mifsud_photo.jpg','Maxou06','CC BY-SA 4.0'),
('giro-2027','pesenti-thomas','Thomas','Pesenti','TEAM POLTI VISITMALTA','team-polti-visitmalta','ITA','1999-10-16',null,null,null,null),
('giro-2027','sevilla-lopez-diego-pablo','Diego Pablo','Sevilla Lopez','TEAM POLTI VISITMALTA','team-polti-visitmalta','ESP','1996-03-04','https://commons.wikimedia.org/wiki/Special:FilePath/Oudenaarde_-_Ronde_van_Vlaanderen_Beloften,_9_april_2016_(B059).JPG?width=300','https://commons.wikimedia.org/wiki/File:Oudenaarde_-_Ronde_van_Vlaanderen_Beloften,_9_april_2016_(B059).JPG','Jérémy-Günther-Heinz Jähnick','CC BY-SA 3.0'),
('giro-2027','tonelli-alessandro','Alessandro','Tonelli','TEAM POLTI VISITMALTA','team-polti-visitmalta','ITA','1992-05-29','https://commons.wikimedia.org/wiki/Special:FilePath/2018_Tour_of_Britain_stage_2_-_race_leader_Alessandro_Tonelli.JPG?width=300','https://commons.wikimedia.org/wiki/File:2018_Tour_of_Britain_stage_2_-_race_leader_Alessandro_Tonelli.JPG','Geof Sheppard','CC BY-SA 4.0'),
('giro-2027','vingegaard-jonas','Jonas','Vingegaard','TEAM VISMA | LEASE A BIKE','team-visma-lease-a-bike','DEN','1996-12-10','https://commons.wikimedia.org/wiki/Special:FilePath/Jonas_Vingegaard_-_Vainqueur_du_Tour_de_France_2023.jpg?width=300','https://commons.wikimedia.org/wiki/File:Jonas_Vingegaard_-_Vainqueur_du_Tour_de_France_2023.jpg','René Hourdry','CC BY-SA 4.0'),
('giro-2027','campenaerts-victor','Victor','Campenaerts','TEAM VISMA | LEASE A BIKE','team-visma-lease-a-bike','BEL','1991-10-28','https://commons.wikimedia.org/wiki/Special:FilePath/Victor_Campenaerts_-_Prix_de_la_combativité_du_Tour_de_France_2023_(cropped).jpg?width=300','https://commons.wikimedia.org/wiki/File:Victor_Campenaerts_-_Prix_de_la_combativité_du_Tour_de_France_2023_(cropped).jpg','René Hourdry','CC BY-SA 4.0'),
('giro-2027','kelderman-wilco','Wilco','Kelderman','TEAM VISMA | LEASE A BIKE','team-visma-lease-a-bike','NED','1991-03-25','https://commons.wikimedia.org/wiki/Special:FilePath/20180926_UCI_Road_World_Championships_Innsbruck_Men''s_ITT_Wilco_Kelderman_850_9586.jpg?width=300','https://commons.wikimedia.org/wiki/File:20180926_UCI_Road_World_Championships_Innsbruck_Men''s_ITT_Wilco_Kelderman_850_9586.jpg','Granada','CC BY-SA 4.0'),
('giro-2027','kielich-timo','Timo','Kielich','TEAM VISMA | LEASE A BIKE','team-visma-lease-a-bike','BEL','1999-08-05','https://commons.wikimedia.org/wiki/Special:FilePath/Paris-Roubaix_2024_-_Timo_Kielih_N°3.jpg?width=300','https://commons.wikimedia.org/wiki/File:Paris-Roubaix_2024_-_Timo_Kielih_N°3.jpg','René Hourdry','CC0'),
('giro-2027','kuss-sepp','Sepp','Kuss','TEAM VISMA | LEASE A BIKE','team-visma-lease-a-bike','USA','1994-09-13','https://commons.wikimedia.org/wiki/Special:FilePath/TDF30348_kuss_(52243724704).jpg?width=300','https://commons.wikimedia.org/wiki/File:TDF30348_kuss_(52243724704).jpg','filip bossuyt from Kortrijk, Belgium','CC BY 2.0'),
('giro-2027','lemmen-bart','Bart','Lemmen','TEAM VISMA | LEASE A BIKE','team-visma-lease-a-bike','NED','1995-10-14','https://commons.wikimedia.org/wiki/Special:FilePath/2023_NK_Wielrennen_-_Bart_Lemmen_1.jpg?width=300','https://commons.wikimedia.org/wiki/File:2023_NK_Wielrennen_-_Bart_Lemmen_1.jpg','Hoebele','CC BY-SA 4.0'),
('giro-2027','piganzoli-davide','Davide','Piganzoli','TEAM VISMA | LEASE A BIKE','team-visma-lease-a-bike','ITA','2002-07-08','https://commons.wikimedia.org/wiki/Special:FilePath/Davide_Piganzoli_at_Giro_dell''Emilia_2026.jpg?width=300','https://commons.wikimedia.org/wiki/File:Davide_Piganzoli_at_Giro_dell''Emilia_2026.jpg','Danysan1','CC BY-SA 4.0'),
('giro-2027','rex-tim','Tim','Rex','TEAM VISMA | LEASE A BIKE','team-visma-lease-a-bike','BEL','2004-04-11',null,null,null,null),
('giro-2027','storer-michael','Michael','Storer','TUDOR PRO CYCLING TEAM','tudor-pro-cycling-team','AUS','1997-02-28','https://commons.wikimedia.org/wiki/Special:FilePath/Oudenaarde_-_Ronde_van_Vlaanderen_Beloften,_9_april_2016_(B097).JPG?width=300','https://commons.wikimedia.org/wiki/File:Oudenaarde_-_Ronde_van_Vlaanderen_Beloften,_9_april_2016_(B097).JPG','Jérémy-Günther-Heinz Jähnick','CC BY-SA 3.0'),
('giro-2027','barta-william','William','Barta','TUDOR PRO CYCLING TEAM','tudor-pro-cycling-team','USA','1996-01-04','https://commons.wikimedia.org/wiki/Special:FilePath/Will_Barta_-_2023_UCI_Road_World_Championships_(Men''s_road_race).jpg?width=300','https://commons.wikimedia.org/wiki/File:Will_Barta_-_2023_UCI_Road_World_Championships_(Men''s_road_race).jpg','Cs-wolves','CC BY-SA 4.0'),
('giro-2027','froidevaux-robin','Robin','Froidevaux','TUDOR PRO CYCLING TEAM','tudor-pro-cycling-team','SUI','1998-10-17','https://commons.wikimedia.org/wiki/Special:FilePath/Saint-Amand-les-Eaux_-_Paris-Roubaix_juniors,_10_avril_2016,_départ_(B125).JPG?width=300','https://commons.wikimedia.org/wiki/File:Saint-Amand-les-Eaux_-_Paris-Roubaix_juniors,_10_avril_2016,_départ_(B125).JPG','Jérémy-Günther-Heinz Jähnick','CC BY-SA 3.0'),
('giro-2027','lienhard-fabian','Fabian','Lienhard','TUDOR PRO CYCLING TEAM','tudor-pro-cycling-team','SUI','1993-09-03','https://commons.wikimedia.org/wiki/Special:FilePath/Fabian_Lienhard_(2023).jpg?width=300','https://commons.wikimedia.org/wiki/File:Fabian_Lienhard_(2023).jpg','Joost Pauwels','CC0'),
('giro-2027','mozzato-luca','Luca','Mozzato','TUDOR PRO CYCLING TEAM','tudor-pro-cycling-team','ITA','1998-02-15','https://commons.wikimedia.org/wiki/Special:FilePath/Luca_Mozzato_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Luca_Mozzato_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','rondel-mathys','Mathys','Rondel','TUDOR PRO CYCLING TEAM','tudor-pro-cycling-team','FRA','2003-09-23','https://commons.wikimedia.org/wiki/Special:FilePath/Mathys_Rondel.jpg?width=300','https://commons.wikimedia.org/wiki/File:Mathys_Rondel.jpg','MFonzatti','CC BY-SA 4.0'),
('giro-2027','stork-florian','Florian','Stork','TUDOR PRO CYCLING TEAM','tudor-pro-cycling-team','GER','1997-04-27','https://commons.wikimedia.org/wiki/Special:FilePath/Rund_um_Köln_2017_053.jpg?width=300','https://commons.wikimedia.org/wiki/File:Rund_um_Köln_2017_053.jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','warbasse-larry','Larry','Warbasse','TUDOR PRO CYCLING TEAM','tudor-pro-cycling-team','USA','1990-06-28','https://commons.wikimedia.org/wiki/Special:FilePath/Lawrence_Warbasse,_2023_Paris-Nice.jpg?width=300','https://commons.wikimedia.org/wiki/File:Lawrence_Warbasse,_2023_Paris-Nice.jpg','Martino Photos','CC BY-SA 2.0'),
('giro-2027','yates-adam','Adam','Yates','UAE TEAM EMIRATES XRG','uae-team-emirates-xrg','GBR','1992-08-07','https://commons.wikimedia.org/wiki/Special:FilePath/TDF32019_adam_yates_(53062217834).jpg?width=300','https://commons.wikimedia.org/wiki/File:TDF32019_adam_yates_(53062217834).jpg','filip bossuyt from Kortrijk, Belgium','CC BY 2.0'),
('giro-2027','arrieta-lizarraga-igor','Igor','Arrieta Lizarraga','UAE TEAM EMIRATES XRG','uae-team-emirates-xrg','ESP','2002-12-08','https://commons.wikimedia.org/wiki/Special:FilePath/Igor_Arrieta_-_2023_UCI_Road_World_Championships_(Men''s_under-23_road_race).jpg?width=300','https://commons.wikimedia.org/wiki/File:Igor_Arrieta_-_2023_UCI_Road_World_Championships_(Men''s_under-23_road_race).jpg','Cs-wolves','CC BY-SA 4.0'),
('giro-2027','bjerg-mikkel','Mikkel','Bjerg','UAE TEAM EMIRATES XRG','uae-team-emirates-xrg','DEN','1998-11-03','https://commons.wikimedia.org/wiki/Special:FilePath/Mikkel_Bjerg_-_UCI_Road_World_Championships_Innsbruck_Men_U23_ITT_Award_Ceremony_(2018-09-24).jpg?width=300','https://commons.wikimedia.org/wiki/File:Mikkel_Bjerg_-_UCI_Road_World_Championships_Innsbruck_Men_U23_ITT_Award_Ceremony_(2018-09-24).jpg','Granada','CC BY-SA 4.0'),
('giro-2027','christen-jan','Jan','Christen','UAE TEAM EMIRATES XRG','uae-team-emirates-xrg','SUI','2004-06-26','https://commons.wikimedia.org/wiki/Special:FilePath/2024_UCI_Road_World_Championships_Zurich_Men_U23_ITT_Medal_Ceremony_12.jpg?width=300','https://commons.wikimedia.org/wiki/File:2024_UCI_Road_World_Championships_Zurich_Men_U23_ITT_Medal_Ceremony_12.jpg','Albinfo','CC BY-SA 4.0'),
('giro-2027','narvaez-prado-jhonatan-manuel','Jhonatan Manuel','Narvaez Prado','UAE TEAM EMIRATES XRG','uae-team-emirates-xrg','ECU','1997-03-04','https://commons.wikimedia.org/wiki/Special:FilePath/Jhonatan_Narváez_-_2023_UCI_Road_World_Championships_(Men''s_road_race).jpg?width=300','https://commons.wikimedia.org/wiki/File:Jhonatan_Narváez_-_2023_UCI_Road_World_Championships_(Men''s_road_race).jpg','Cs-wolves','CC BY-SA 4.0'),
('giro-2027','soler-gimenez-marc','Marc','Soler Gimenez','UAE TEAM EMIRATES XRG','uae-team-emirates-xrg','ESP','1993-11-22','https://commons.wikimedia.org/wiki/Special:FilePath/TDF31719_soler_(53062517253).jpg?width=300','https://commons.wikimedia.org/wiki/File:TDF31719_soler_(53062517253).jpg','filip bossuyt from Kortrijk, Belgium','CC BY 2.0'),
('giro-2027','morgado-antonio-tomas','Antonio Tomas','Morgado','UAE TEAM EMIRATES XRG','uae-team-emirates-xrg','POR','2004-01-28','https://commons.wikimedia.org/wiki/Special:FilePath/2024_UCI_Road_World_Championships_Zurich_Men_U23_ITT_44.jpg?width=300','https://commons.wikimedia.org/wiki/File:2024_UCI_Road_World_Championships_Zurich_Men_U23_ITT_44.jpg','Albinfo','CC BY-SA 4.0'),
('giro-2027','vine-jay','Jay','Vine','UAE TEAM EMIRATES XRG','uae-team-emirates-xrg','AUS','1995-11-16','https://commons.wikimedia.org/wiki/Special:FilePath/Étoile_de_Bessèges_2022_-_étape_5_-_Jay_Vine_(cropped).jpg?width=300','https://commons.wikimedia.org/wiki/File:Étoile_de_Bessèges_2022_-_étape_5_-_Jay_Vine_(cropped).jpg','Marianne Casamance','CC BY-SA 4.0'),
('giro-2027','groenewegen-dylan','Dylan','Groenewegen','UNIBET ROSE ROCKETS','unibet-rose-rockets','NED','1993-06-21','https://commons.wikimedia.org/wiki/Special:FilePath/Dylan_Groenewegen_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Dylan_Groenewegen_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','de-vries-hartthijs','Hartthijs','De Vries','UNIBET ROSE ROCKETS','unibet-rose-rockets','NED','1996-07-11','https://commons.wikimedia.org/wiki/Special:FilePath/Hartthijs_de_Vries_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Hartthijs_de_Vries_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','kopecky-matyas','Matyas','Kopecky','UNIBET ROSE ROCKETS','unibet-rose-rockets','CZE','2003-01-19','https://commons.wikimedia.org/wiki/Special:FilePath/Matyáš_Kopecký_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Matyáš_Kopecký_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','kopecky-tomas','Tomas','Kopecky','UNIBET ROSE ROCKETS','unibet-rose-rockets','CZE','2000-04-08','https://commons.wikimedia.org/wiki/Special:FilePath/Tomáš_Kopecký_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Tomáš_Kopecký_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','kubis-lukas','Lukas','Kubis','UNIBET ROSE ROCKETS','unibet-rose-rockets','SVK','2000-01-31','https://commons.wikimedia.org/wiki/Special:FilePath/Lukáš_Kubiš_(2025).jpg?width=300','https://commons.wikimedia.org/wiki/File:Lukáš_Kubiš_(2025).jpg','Joost Pauwels','CC0'),
('giro-2027','larsen-niklas','Niklas','Larsen','UNIBET ROSE ROCKETS','unibet-rose-rockets','DEN','1997-03-22','https://commons.wikimedia.org/wiki/Special:FilePath/Niklas_Larsen_(2024-01-13).jpeg?width=300','https://commons.wikimedia.org/wiki/File:Niklas_Larsen_(2024-01-13).jpeg','Nicola','CC BY-SA 4.0'),
('giro-2027','poels-wout','Wout','Poels','UNIBET ROSE ROCKETS','unibet-rose-rockets','NED','1987-10-01','https://commons.wikimedia.org/wiki/Special:FilePath/Wout_Poels_2016.jpg?width=300','https://commons.wikimedia.org/wiki/File:Wout_Poels_2016.jpg','Cs-wolves','CC BY-SA 4.0'),
('giro-2027','reinders-elmar','Elmar','Reinders','UNIBET ROSE ROCKETS','unibet-rose-rockets','NED','1992-03-14','https://commons.wikimedia.org/wiki/Special:FilePath/Rund_um_Köln_2023_94_(cropped).jpg?width=300','https://commons.wikimedia.org/wiki/File:Rund_um_Köln_2023_94_(cropped).jpg','Nicola','CC BY-SA 4.0'),
('giro-2027','blikra-erlend-jordbrekk','Erlend Jordbrekk','Blikra','UNO-X MOBILITY','uno-x-mobility','NOR','1997-01-11','https://commons.wikimedia.org/wiki/Special:FilePath/Les_4_jours_de_Dunkerque_2025_-_Erlend_Blikra.jpg?width=300','https://commons.wikimedia.org/wiki/File:Les_4_jours_de_Dunkerque_2025_-_Erlend_Blikra.jpg','Renhour48','CC0'),
('giro-2027','hoelgaard-markus','Markus','Hoelgaard','UNO-X MOBILITY','uno-x-mobility','NOR','1994-10-04','https://commons.wikimedia.org/wiki/Special:FilePath/Markus_Hoelgaard_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Markus_Hoelgaard_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','holter-adne','Ådne','Holter','UNO-X MOBILITY','uno-x-mobility','NOR','2000-07-08','https://commons.wikimedia.org/wiki/Special:FilePath/Ådne_Holter_at_Tour_of_Norway_2023.JPG?width=300','https://commons.wikimedia.org/wiki/File:Ådne_Holter_at_Tour_of_Norway_2023.JPG','Løken (User:Løken)','CC BY-SA 4.0'),
('giro-2027','kulset-johannes','Johannes','Kulset','UNO-X MOBILITY','uno-x-mobility','NOR','2004-04-14','https://commons.wikimedia.org/wiki/Special:FilePath/Stage_20_Tour_de_France_2024_Col_de_la_Couillole_33.jpg?width=300','https://commons.wikimedia.org/wiki/File:Stage_20_Tour_de_France_2024_Col_de_la_Couillole_33.jpg','kallerna','CC BY-SA 4.0'),
('giro-2027','dversnes-fredrik','Fredrik','Dversnes','UNO-X MOBILITY','uno-x-mobility','NOR','1997-03-20','https://commons.wikimedia.org/wiki/Special:FilePath/2023_ToB_stage_7_-_152_Fredrik_Dversnes.JPG?width=300','https://commons.wikimedia.org/wiki/File:2023_ToB_stage_7_-_152_Fredrik_Dversnes.JPG','Geof Sheppard','CC BY-SA 4.0'),
('giro-2027','leknessund-andreas','Andreas','Leknessund','UNO-X MOBILITY','uno-x-mobility','NOR','1999-05-21','https://commons.wikimedia.org/wiki/Special:FilePath/2025_LBL_Presentation_-_Andreas_Leknessund.jpg?width=300','https://commons.wikimedia.org/wiki/File:2025_LBL_Presentation_-_Andreas_Leknessund.jpg','Hoebele','CC BY-SA 4.0'),
('giro-2027','loland-sakarias-koller','Sakarias Koller','Løland','UNO-X MOBILITY','uno-x-mobility','NOR','2001-09-20','https://commons.wikimedia.org/wiki/Special:FilePath/Sakarias_Koller_Løland_-_2023_UCI_Road_World_Championships_(Men''s_under-23_road_race).jpg?width=300','https://commons.wikimedia.org/wiki/File:Sakarias_Koller_Løland_-_2023_UCI_Road_World_Championships_(Men''s_under-23_road_race).jpg','Cs-wolves','CC BY-SA 4.0'),
('giro-2027','tjotta-martin','Martin','Tjøtta','UNO-X MOBILITY','uno-x-mobility','NOR','2001-03-27','https://commons.wikimedia.org/wiki/Special:FilePath/NM_landevei_fellesstart_2020_Røyse_-_126_Martin_Andresen_Tjøtta_-_51_Kjetil_Johansen_Anundrud.jpg?width=300','https://commons.wikimedia.org/wiki/File:NM_landevei_fellesstart_2020_Røyse_-_126_Martin_Andresen_Tjøtta_-_51_Kjetil_Johansen_Anundrud.jpg','Ssu','CC BY-SA 4.0'),
('giro-2027','ballerini-davide','Davide','Ballerini','XDS ASTANA TEAM','xds-astana-team','ITA','1994-09-21','https://commons.wikimedia.org/wiki/Special:FilePath/Davide_Ballerini_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Davide_Ballerini_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','bettiol-alberto','Alberto','Bettiol','XDS ASTANA TEAM','xds-astana-team','ITA','1993-10-29','https://commons.wikimedia.org/wiki/Special:FilePath/Alberto_Bettiol_(2025).jpg?width=300','https://commons.wikimedia.org/wiki/File:Alberto_Bettiol_(2025).jpg','Joost Pauwels','CC0'),
('giro-2027','livyns-arjen','Arjen','Livyns','XDS ASTANA TEAM','xds-astana-team','BEL','1994-09-01','https://commons.wikimedia.org/wiki/Special:FilePath/Arjen_Livyns_(2026).jpg?width=300','https://commons.wikimedia.org/wiki/File:Arjen_Livyns_(2026).jpg','Joost Pauwels','CC0'),
('giro-2027','lopez-granizo-harold-martin','Harold Martin','Lopez Granizo','XDS ASTANA TEAM','xds-astana-team','ECU','2000-12-03','https://commons.wikimedia.org/wiki/Special:FilePath/Harold_Martín_López_(2023).jpg?width=300','https://commons.wikimedia.org/wiki/File:Harold_Martín_López_(2023).jpg','Benoît Prieur','CC0'),
('giro-2027','malucelli-matteo','Matteo','Malucelli','XDS ASTANA TEAM','xds-astana-team','ITA','1993-10-20','https://commons.wikimedia.org/wiki/Special:FilePath/2024_Tour_of_Japan_P5261213.jpg?width=300','https://commons.wikimedia.org/wiki/File:2024_Tour_of_Japan_P5261213.jpg','Fukumoto','CC BY-SA 4.0'),
('giro-2027','scaroni-christian','Christian','Scaroni','XDS ASTANA TEAM','xds-astana-team','ITA','1997-10-16','https://commons.wikimedia.org/wiki/Special:FilePath/Deux_coureurs_de_l''équipe_cycliste_Gazprom-RusVelo_au_matin_de_la_première_étape_du_Tour_de_l''Ain_2021_(cropped).jpg?width=300','https://commons.wikimedia.org/wiki/File:Deux_coureurs_de_l''équipe_cycliste_Gazprom-RusVelo_au_matin_de_la_première_étape_du_Tour_de_l''Ain_2021_(cropped).jpg','Benoît Prieur','CC0'),
('giro-2027','silva-coussan-guillermo-thomas','Guillermo Thomas','Silva Coussan','XDS ASTANA TEAM','xds-astana-team','URU','2001-12-30','https://commons.wikimedia.org/wiki/Special:FilePath/Guillermo_Thomas_Silva_at_the_rider_presentation_of_Itzulia_Basque_Country_2024.jpg?width=300','https://commons.wikimedia.org/wiki/File:Guillermo_Thomas_Silva_at_the_rider_presentation_of_Itzulia_Basque_Country_2024.jpg','Hugo LUC','CC BY-SA 4.0'),
('giro-2027','ulissi-diego','Diego','Ulissi','XDS ASTANA TEAM','xds-astana-team','ITA','1989-07-15','https://commons.wikimedia.org/wiki/Special:FilePath/Diego_Ulissi_(2023_Tour_of_Slovenia).jpg?width=300','https://commons.wikimedia.org/wiki/File:Diego_Ulissi_(2023_Tour_of_Slovenia).jpg','Petar Milošević','CC BY-SA 4.0'),
('ruddervoorde-2026','mathieu-van-der-poel','Mathieu','van der Poel','Alpecin-Premier Tech','superprestige','NED',null,null,null,null,null),
('ruddervoorde-2026','michael-vanthourenhout','Michael','Vanthourenhout','—','superprestige','BEL',null,null,null,null,null),
('ruddervoorde-2026','niels-vandeputte','Niels','Vandeputte','—','superprestige','BEL',null,null,null,null,null),
('ruddervoorde-2026','witse-meeussen','Witse','Meeussen','—','superprestige','BEL',null,null,null,null,null),
('ruddervoorde-2026','joris-nieuwenhuis','Joris','Nieuwenhuis','—','superprestige','NED',null,null,null,null,null),
('ruddervoorde-2026','joran-wyseure','Joran','Wyseure','—','superprestige','BEL',null,null,null,null,null),
('ruddervoorde-2026','kevin-kuhn','Kevin','Kuhn','—','superprestige','SUI',null,null,null,null,null),
('ruddervoorde-2026','wout-van-aert','Wout','Van Aert','Visma - Lease a Bike','superprestige','BEL',null,null,null,null,null),
('ruddervoorde-2026','cameron-mason','Cameron','Mason','—','superprestige','GBR',null,null,null,null,null),
('ruddervoorde-2026','toon-vandebosch','Toon','Vandebosch','—','superprestige','BEL',null,null,null,null,null),
('ruddervoorde-2026','jente-michels','Jente','Michels','—','superprestige','BEL',null,null,null,null,null),
('ruddervoorde-2026','laurens-sweeck','Laurens','Sweeck','—','superprestige','BEL',null,null,null,null,null),
('ruddervoorde-2026','emiel-verstrynge','Emiel','Verstrynge','—','superprestige','BEL',null,null,null,null,null);

insert into giro_suggestions(race_id,target,rank,rider_slug,score) values
('giro-2027','stage:1',1,'vingegaard-jonas',79.8),
('giro-2027','stage:1',2,'ciccone-giulio',75.0),
('giro-2027','stage:1',3,'van-eetvelt-lennert',74.7),
('giro-2027','stage:1',4,'yates-adam',73.2),
('giro-2027','stage:1',5,'christen-jan',72.8),
('giro-2027','stage:1',6,'scaroni-christian',72.0),
('giro-2027','stage:1',7,'pellizzari-giulio',71.8),
('giro-2027','stage:1',8,'ulissi-diego',71.5),
('giro-2027','stage:1',9,'hindley-jai',71.3),
('giro-2027','stage:1',10,'de-lie-arnaud',70.6),
('giro-2027','stage:1',11,'narvaez-prado-jhonatan-manuel',70.5),
('giro-2027','stage:1',12,'buitrago-santiago',70.3),
('giro-2027','stage:2',1,'de-lie-arnaud',83.8),
('giro-2027','stage:2',2,'milan-jonathan',80.2),
('giro-2027','stage:2',3,'groves-kaden',80.0),
('giro-2027','stage:2',4,'magnier-paul',78.0),
('giro-2027','stage:2',5,'lund-andresen-tobias',77.2),
('giro-2027','stage:2',6,'aular-sanabria-orluis-alberto',77.2),
('giro-2027','stage:2',7,'stuyven-jasper',70.2),
('giro-2027','stage:2',8,'groenewegen-dylan',70.0),
('giro-2027','stage:2',9,'ackermann-pascal',69.0),
('giro-2027','stage:2',10,'turner-benjamin',68.0),
('giro-2027','stage:2',11,'stewart-jake',68.0),
('giro-2027','stage:2',12,'narvaez-prado-jhonatan-manuel',68.0),
('giro-2027','stage:3',1,'de-lie-arnaud',83.8),
('giro-2027','stage:3',2,'milan-jonathan',80.2),
('giro-2027','stage:3',3,'groves-kaden',80.0),
('giro-2027','stage:3',4,'magnier-paul',78.0),
('giro-2027','stage:3',5,'lund-andresen-tobias',77.2),
('giro-2027','stage:3',6,'aular-sanabria-orluis-alberto',77.2),
('giro-2027','stage:3',7,'stuyven-jasper',70.2),
('giro-2027','stage:3',8,'groenewegen-dylan',70.0),
('giro-2027','stage:3',9,'ackermann-pascal',69.0),
('giro-2027','stage:3',10,'turner-benjamin',68.0),
('giro-2027','stage:3',11,'stewart-jake',68.0),
('giro-2027','stage:3',12,'narvaez-prado-jhonatan-manuel',68.0),
('giro-2027','stage:4',1,'milan-jonathan',97.0),
('giro-2027','stage:4',2,'groves-kaden',90.0),
('giro-2027','stage:4',3,'magnier-paul',90.0),
('giro-2027','stage:4',4,'groenewegen-dylan',90.0),
('giro-2027','stage:4',5,'de-lie-arnaud',85.0),
('giro-2027','stage:4',6,'ackermann-pascal',85.0),
('giro-2027','stage:4',7,'lund-andresen-tobias',82.0),
('giro-2027','stage:4',8,'aular-sanabria-orluis-alberto',82.0),
('giro-2027','stage:4',9,'van-uden-casper',82.0),
('giro-2027','stage:4',10,'moschetti-matteo',80.0),
('giro-2027','stage:4',11,'vernon-ethan',78.0),
('giro-2027','stage:4',12,'malucelli-matteo',78.0),
('giro-2027','stage:5',1,'vingegaard-jonas',98.1),
('giro-2027','stage:5',2,'pellizzari-giulio',86.7),
('giro-2027','stage:5',3,'hindley-jai',84.8),
('giro-2027','stage:5',4,'yates-adam',84.2),
('giro-2027','stage:5',5,'gall-felix',82.0),
('giro-2027','stage:5',6,'mas-enric',82.0),
('giro-2027','stage:5',7,'bernal-egan',82.0),
('giro-2027','stage:5',8,'oconnor-ben',81.8),
('giro-2027','stage:5',9,'kuss-sepp',79.8),
('giro-2027','stage:5',10,'arensman-thymen',79.1),
('giro-2027','stage:5',11,'ciccone-giulio',78.7),
('giro-2027','stage:5',12,'storer-michael',77.2),
('giro-2027','stage:6',1,'vingegaard-jonas',79.8),
('giro-2027','stage:6',2,'ciccone-giulio',75.0),
('giro-2027','stage:6',3,'van-eetvelt-lennert',74.7),
('giro-2027','stage:6',4,'yates-adam',73.2),
('giro-2027','stage:6',5,'christen-jan',72.8),
('giro-2027','stage:6',6,'scaroni-christian',72.0),
('giro-2027','stage:6',7,'pellizzari-giulio',71.8),
('giro-2027','stage:6',8,'ulissi-diego',71.5),
('giro-2027','stage:6',9,'hindley-jai',71.3),
('giro-2027','stage:6',10,'de-lie-arnaud',70.6),
('giro-2027','stage:6',11,'narvaez-prado-jhonatan-manuel',70.5),
('giro-2027','stage:6',12,'buitrago-santiago',70.3),
('giro-2027','stage:7',1,'vingegaard-jonas',95.9),
('giro-2027','stage:7',2,'pellizzari-giulio',80.4),
('giro-2027','stage:7',3,'yates-adam',79.1),
('giro-2027','stage:7',4,'arensman-thymen',79.0),
('giro-2027','stage:7',5,'oconnor-ben',78.2),
('giro-2027','stage:7',6,'hindley-jai',77.0),
('giro-2027','stage:7',7,'vlasov-aleksandr',76.3),
('giro-2027','stage:7',8,'mas-enric',75.8),
('giro-2027','stage:7',9,'bernal-egan',75.8),
('giro-2027','stage:7',10,'vine-jay',75.8),
('giro-2027','stage:7',11,'kelderman-wilco',73.7),
('giro-2027','stage:7',12,'gall-felix',73.5),
('giro-2027','stage:8',1,'de-lie-arnaud',83.8),
('giro-2027','stage:8',2,'milan-jonathan',80.2),
('giro-2027','stage:8',3,'groves-kaden',80.0),
('giro-2027','stage:8',4,'magnier-paul',78.0),
('giro-2027','stage:8',5,'lund-andresen-tobias',77.2),
('giro-2027','stage:8',6,'aular-sanabria-orluis-alberto',77.2),
('giro-2027','stage:8',7,'stuyven-jasper',70.2),
('giro-2027','stage:8',8,'groenewegen-dylan',70.0),
('giro-2027','stage:8',9,'ackermann-pascal',69.0),
('giro-2027','stage:8',10,'turner-benjamin',68.0),
('giro-2027','stage:8',11,'stewart-jake',68.0),
('giro-2027','stage:8',12,'narvaez-prado-jhonatan-manuel',68.0),
('giro-2027','stage:9',1,'vingegaard-jonas',98.1),
('giro-2027','stage:9',2,'pellizzari-giulio',86.7),
('giro-2027','stage:9',3,'hindley-jai',84.8),
('giro-2027','stage:9',4,'yates-adam',84.2),
('giro-2027','stage:9',5,'gall-felix',82.0),
('giro-2027','stage:9',6,'mas-enric',82.0),
('giro-2027','stage:9',7,'bernal-egan',82.0),
('giro-2027','stage:9',8,'oconnor-ben',81.8),
('giro-2027','stage:9',9,'kuss-sepp',79.8),
('giro-2027','stage:9',10,'arensman-thymen',79.1),
('giro-2027','stage:9',11,'ciccone-giulio',78.7),
('giro-2027','stage:9',12,'storer-michael',77.2),
('giro-2027','stage:10',1,'scaroni-christian',68.9),
('giro-2027','stage:10',2,'ulissi-diego',66.5),
('giro-2027','stage:10',3,'vendrame-andrea',66.2),
('giro-2027','stage:10',4,'christen-jan',65.8),
('giro-2027','stage:10',5,'christen-fabio',65.2),
('giro-2027','stage:10',6,'barguil-warren',64.6),
('giro-2027','stage:10',7,'narvaez-prado-jhonatan-manuel',64.1),
('giro-2027','stage:10',8,'rota-lorenzo',62.0),
('giro-2027','stage:10',9,'bouwman-koen',62.0),
('giro-2027','stage:10',10,'van-eetvelt-lennert',61.8),
('giro-2027','stage:10',11,'valgren-hundahl-andersen-michael',61.7),
('giro-2027','stage:10',12,'rochas-remy',60.2),
('giro-2027','stage:11',1,'de-lie-arnaud',83.8),
('giro-2027','stage:11',2,'milan-jonathan',80.2),
('giro-2027','stage:11',3,'groves-kaden',80.0),
('giro-2027','stage:11',4,'magnier-paul',78.0),
('giro-2027','stage:11',5,'lund-andresen-tobias',77.2),
('giro-2027','stage:11',6,'aular-sanabria-orluis-alberto',77.2),
('giro-2027','stage:11',7,'stuyven-jasper',70.2),
('giro-2027','stage:11',8,'groenewegen-dylan',70.0),
('giro-2027','stage:11',9,'ackermann-pascal',69.0),
('giro-2027','stage:11',10,'turner-benjamin',68.0),
('giro-2027','stage:11',11,'stewart-jake',68.0),
('giro-2027','stage:11',12,'narvaez-prado-jhonatan-manuel',68.0),
('giro-2027','stage:12',1,'vingegaard-jonas',98.1),
('giro-2027','stage:12',2,'pellizzari-giulio',86.7),
('giro-2027','stage:12',3,'hindley-jai',84.8),
('giro-2027','stage:12',4,'yates-adam',84.2),
('giro-2027','stage:12',5,'gall-felix',82.0),
('giro-2027','stage:12',6,'mas-enric',82.0),
('giro-2027','stage:12',7,'bernal-egan',82.0),
('giro-2027','stage:12',8,'oconnor-ben',81.8),
('giro-2027','stage:12',9,'kuss-sepp',79.8),
('giro-2027','stage:12',10,'arensman-thymen',79.1),
('giro-2027','stage:12',11,'ciccone-giulio',78.7),
('giro-2027','stage:12',12,'storer-michael',77.2),
('giro-2027','stage:13',1,'milan-jonathan',97.0),
('giro-2027','stage:13',2,'groves-kaden',90.0),
('giro-2027','stage:13',3,'magnier-paul',90.0),
('giro-2027','stage:13',4,'groenewegen-dylan',90.0),
('giro-2027','stage:13',5,'de-lie-arnaud',85.0),
('giro-2027','stage:13',6,'ackermann-pascal',85.0),
('giro-2027','stage:13',7,'lund-andresen-tobias',82.0),
('giro-2027','stage:13',8,'aular-sanabria-orluis-alberto',82.0),
('giro-2027','stage:13',9,'van-uden-casper',82.0),
('giro-2027','stage:13',10,'moschetti-matteo',80.0),
('giro-2027','stage:13',11,'vernon-ethan',78.0),
('giro-2027','stage:13',12,'malucelli-matteo',78.0),
('giro-2027','stage:14',1,'vingegaard-jonas',98.1),
('giro-2027','stage:14',2,'pellizzari-giulio',86.7),
('giro-2027','stage:14',3,'hindley-jai',84.8),
('giro-2027','stage:14',4,'yates-adam',84.2),
('giro-2027','stage:14',5,'gall-felix',82.0),
('giro-2027','stage:14',6,'mas-enric',82.0),
('giro-2027','stage:14',7,'bernal-egan',82.0),
('giro-2027','stage:14',8,'oconnor-ben',81.8),
('giro-2027','stage:14',9,'kuss-sepp',79.8),
('giro-2027','stage:14',10,'arensman-thymen',79.1),
('giro-2027','stage:14',11,'ciccone-giulio',78.7),
('giro-2027','stage:14',12,'storer-michael',77.2),
('giro-2027','stage:15',1,'ganna-filippo',99.0),
('giro-2027','stage:15',2,'vingegaard-jonas',92.0),
('giro-2027','stage:15',3,'segaert-alec',85.0),
('giro-2027','stage:15',4,'cavagna-remi',85.0),
('giro-2027','stage:15',5,'campenaerts-victor',85.0),
('giro-2027','stage:15',6,'bjerg-mikkel',85.0),
('giro-2027','stage:15',7,'price-pejtersen-johan',82.0),
('giro-2027','stage:15',8,'milesi-lorenzo',82.0),
('giro-2027','stage:15',9,'sheffield-magnus',82.0),
('giro-2027','stage:15',10,'mullen-ryan',80.0),
('giro-2027','stage:15',11,'oliveira-nelson',78.0),
('giro-2027','stage:15',12,'raccagni-noviero-andrea',78.0),
('giro-2027','stage:16',1,'vingegaard-jonas',98.1),
('giro-2027','stage:16',2,'pellizzari-giulio',87.3),
('giro-2027','stage:16',3,'hindley-jai',85.4),
('giro-2027','stage:16',4,'yates-adam',85.0),
('giro-2027','stage:16',5,'gall-felix',82.8),
('giro-2027','stage:16',6,'mas-enric',82.8),
('giro-2027','stage:16',7,'bernal-egan',82.8),
('giro-2027','stage:16',8,'oconnor-ben',82.2),
('giro-2027','stage:16',9,'kuss-sepp',81.6),
('giro-2027','stage:16',10,'ciccone-giulio',80.2),
('giro-2027','stage:16',11,'arensman-thymen',80.0),
('giro-2027','stage:16',12,'buitrago-santiago',78.6),
('giro-2027','stage:17',1,'de-lie-arnaud',83.8),
('giro-2027','stage:17',2,'milan-jonathan',80.2),
('giro-2027','stage:17',3,'groves-kaden',80.0),
('giro-2027','stage:17',4,'magnier-paul',78.0),
('giro-2027','stage:17',5,'lund-andresen-tobias',77.2),
('giro-2027','stage:17',6,'aular-sanabria-orluis-alberto',77.2),
('giro-2027','stage:17',7,'stuyven-jasper',70.2),
('giro-2027','stage:17',8,'groenewegen-dylan',70.0),
('giro-2027','stage:17',9,'ackermann-pascal',69.0),
('giro-2027','stage:17',10,'turner-benjamin',68.0),
('giro-2027','stage:17',11,'stewart-jake',68.0),
('giro-2027','stage:17',12,'narvaez-prado-jhonatan-manuel',68.0),
('giro-2027','stage:18',1,'vingegaard-jonas',98.1),
('giro-2027','stage:18',2,'pellizzari-giulio',86.7),
('giro-2027','stage:18',3,'hindley-jai',84.8),
('giro-2027','stage:18',4,'yates-adam',84.2),
('giro-2027','stage:18',5,'gall-felix',82.0),
('giro-2027','stage:18',6,'mas-enric',82.0),
('giro-2027','stage:18',7,'bernal-egan',82.0),
('giro-2027','stage:18',8,'oconnor-ben',81.8),
('giro-2027','stage:18',9,'kuss-sepp',79.8),
('giro-2027','stage:18',10,'arensman-thymen',79.1),
('giro-2027','stage:18',11,'ciccone-giulio',78.7),
('giro-2027','stage:18',12,'storer-michael',77.2),
('giro-2027','stage:19',1,'milan-jonathan',97.0),
('giro-2027','stage:19',2,'groves-kaden',90.0),
('giro-2027','stage:19',3,'magnier-paul',90.0),
('giro-2027','stage:19',4,'groenewegen-dylan',90.0),
('giro-2027','stage:19',5,'de-lie-arnaud',85.0),
('giro-2027','stage:19',6,'ackermann-pascal',85.0),
('giro-2027','stage:19',7,'lund-andresen-tobias',82.0),
('giro-2027','stage:19',8,'aular-sanabria-orluis-alberto',82.0),
('giro-2027','stage:19',9,'van-uden-casper',82.0),
('giro-2027','stage:19',10,'moschetti-matteo',80.0),
('giro-2027','stage:19',11,'vernon-ethan',78.0),
('giro-2027','stage:19',12,'malucelli-matteo',78.0),
('giro-2027','stage:20',1,'vingegaard-jonas',98.1),
('giro-2027','stage:20',2,'pellizzari-giulio',86.7),
('giro-2027','stage:20',3,'hindley-jai',84.8),
('giro-2027','stage:20',4,'yates-adam',84.2),
('giro-2027','stage:20',5,'gall-felix',82.0),
('giro-2027','stage:20',6,'mas-enric',82.0),
('giro-2027','stage:20',7,'bernal-egan',82.0),
('giro-2027','stage:20',8,'oconnor-ben',81.8),
('giro-2027','stage:20',9,'kuss-sepp',79.8),
('giro-2027','stage:20',10,'arensman-thymen',79.1),
('giro-2027','stage:20',11,'ciccone-giulio',78.7),
('giro-2027','stage:20',12,'storer-michael',77.2),
('giro-2027','stage:21',1,'milan-jonathan',97.0),
('giro-2027','stage:21',2,'groves-kaden',90.0),
('giro-2027','stage:21',3,'magnier-paul',90.0),
('giro-2027','stage:21',4,'groenewegen-dylan',90.0),
('giro-2027','stage:21',5,'de-lie-arnaud',85.0),
('giro-2027','stage:21',6,'ackermann-pascal',85.0),
('giro-2027','stage:21',7,'lund-andresen-tobias',82.0),
('giro-2027','stage:21',8,'aular-sanabria-orluis-alberto',82.0),
('giro-2027','stage:21',9,'van-uden-casper',82.0),
('giro-2027','stage:21',10,'moschetti-matteo',80.0),
('giro-2027','stage:21',11,'vernon-ethan',78.0),
('giro-2027','stage:21',12,'malucelli-matteo',78.0),
('giro-2027','rose',1,'vingegaard-jonas',99.0),
('giro-2027','rose',2,'pellizzari-giulio',84.0),
('giro-2027','rose',3,'hindley-jai',82.0),
('giro-2027','rose',4,'oconnor-ben',80.0),
('giro-2027','rose',5,'yates-adam',80.0),
('giro-2027','rose',6,'gall-felix',78.0),
('giro-2027','rose',7,'mas-enric',78.0),
('giro-2027','rose',8,'bernal-egan',78.0),
('giro-2027','rose',9,'arensman-thymen',74.0),
('giro-2027','rose',10,'caruso-damiano',72.0),
('giro-2027','rose',11,'storer-michael',72.0),
('giro-2027','rose',12,'ciccone-giulio',70.0),
('giro-2027','cyclamen',1,'milan-jonathan',84.4),
('giro-2027','cyclamen',2,'de-lie-arnaud',84.1),
('giro-2027','cyclamen',3,'groves-kaden',82.5),
('giro-2027','cyclamen',4,'magnier-paul',81.0),
('giro-2027','cyclamen',5,'lund-andresen-tobias',78.4),
('giro-2027','cyclamen',6,'aular-sanabria-orluis-alberto',78.4),
('giro-2027','cyclamen',7,'groenewegen-dylan',75.0),
('giro-2027','cyclamen',8,'ackermann-pascal',73.0),
('giro-2027','cyclamen',9,'van-uden-casper',70.9),
('giro-2027','cyclamen',10,'mihkels-madis',69.7),
('giro-2027','cyclamen',11,'moschetti-matteo',69.5),
('giro-2027','cyclamen',12,'stuyven-jasper',68.9),
('giro-2027','azzurra',1,'barguil-warren',63.2),
('giro-2027','azzurra',2,'scaroni-christian',62.1),
('giro-2027','azzurra',3,'rochas-remy',61.6),
('giro-2027','azzurra',4,'bouwman-koen',61.5),
('giro-2027','azzurra',5,'cepeda-jefferson-alexander',61.0),
('giro-2027','azzurra',6,'poels-wout',60.8),
('giro-2027','azzurra',7,'vingegaard-jonas',60.6),
('giro-2027','azzurra',8,'vergallito-luca',60.2),
('giro-2027','azzurra',9,'van-eetvelt-lennert',60.2),
('giro-2027','azzurra',10,'christen-fabio',59.5),
('giro-2027','azzurra',11,'kuss-sepp',59.5),
('giro-2027','azzurra',12,'christen-jan',59.2),
('giro-2027','bianca',1,'pellizzari-giulio',84.0),
('giro-2027','bianca',2,'piganzoli-davide',62.0),
('giro-2027','bianca',3,'staune-mittet-johannes',58.0),
('giro-2027','bianca',4,'pinarello-alessandro',58.0),
('giro-2027','bianca',5,'kulset-johannes',58.0),
('giro-2027','bianca',6,'rondel-mathys',55.0),
('giro-2027','bianca',7,'rolland-brieuc',50.0),
('giro-2027','bianca',8,'arrieta-lizarraga-igor',50.0),
('giro-2027','bianca',9,'beloki-fernandez-markel',45.0),
('giro-2027','bianca',10,'gualdi-simone',45.0),
('giro-2027','bianca',11,'garofoli-gianmarco',45.0),
('giro-2027','bianca',12,'morgado-antonio-tomas',45.0),
('ruddervoorde-2026','stage:1',1,'mathieu-van-der-poel',98.0),
('ruddervoorde-2026','stage:1',2,'michael-vanthourenhout',80.0),
('ruddervoorde-2026','stage:1',3,'niels-vandeputte',69.0),
('ruddervoorde-2026','stage:1',4,'witse-meeussen',67.0),
('ruddervoorde-2026','stage:1',5,'joris-nieuwenhuis',64.5),
('ruddervoorde-2026','stage:1',6,'joran-wyseure',63.5),
('ruddervoorde-2026','stage:1',7,'kevin-kuhn',62.5),
('ruddervoorde-2026','stage:1',8,'wout-van-aert',58.0),
('ruddervoorde-2026','stage:1',9,'cameron-mason',56.0),
('ruddervoorde-2026','stage:1',10,'toon-vandebosch',52.0),
('ruddervoorde-2026','stage:1',11,'jente-michels',50.5),
('ruddervoorde-2026','stage:1',12,'laurens-sweeck',50.5),
('ruddervoorde-2026','stage:1',13,'emiel-verstrynge',50.5);


-- Vérification
select (select count(*) from giro_races) courses, (select count(*) from giro_stages) etapes, (select count(*) from giro_riders) coureurs, (select count(*) from giro_suggestions) suggestions;-- Grupetto patch 01 : ouverture des paris par course, accès différé, infos et édition précédente
alter table giro_races add column if not exists open_days int not null default 1;
alter table giro_races add column if not exists access_from timestamptz;
alter table giro_races add column if not exists info text;
alter table giro_races add column if not exists last_edition jsonb;

-- Cyclo-cross : paris ouverts 1 mois avant
update giro_races set open_days = 30 where discipline = 'cx';

-- Giro : visible à l'accueil mais fermé jusqu'au 1er mai 2027
update giro_races set
  access_from = '2027-05-01 00:00 Europe/Rome',
  info = '110e édition, du 8 au 30 mai 2027 : 21 étapes, 3 418,9 km et 50 250 m de dénivelé, de Trieste à Rome. Deux contre-la-montre, Mortirolo (deux fois), Gavia et Zoncolan.',
  last_edition = '{"year":2026,"podium":["Jonas Vingegaard"],"note":"Départ de Bulgarie, arrivée à Rome."}'
where id = 'giro-2027';

update giro_races set
  info = 'Manche 5 sur 8 du Superprestige, classe C1. Ordre de départ : juniors dames, juniors hommes, élites dames, élites hommes. Horaire élites hommes estimé, pas encore officiel.',
  last_edition = '{"year":2025,"podium":["Michael Vanthourenhout","Joris Nieuwenhuis","Niels Vandeputte"],"note":"Vanthourenhout en 1:01:51, Nieuwenhuis dans le même temps."}'
where id = 'ruddervoorde-2026';

create or replace function public.giro_window(p_race text, p_target text)
returns table(opens_at timestamptz, closes_at timestamptz)
language sql stable security definer set search_path = public as $$
  select ((s.date - r.open_days)::timestamp at time zone r.tz), s.start_time
    from giro_stages s join giro_races r on r.id = s.race_id
   where p_target like 'stage:%' and s.race_id = p_race and s.n = split_part(p_target, ':', 2)::int
  union all
  select ((r.first_start at time zone r.tz)::date - 7)::timestamp at time zone r.tz, r.first_start
    from giro_races r
   where p_target in ('rose','cyclamen','azzurra','bianca') and r.id = p_race and r.kind = 'stage_race';
$$;

-- Pas de pari avant l'ouverture d'accès de la course
create or replace function public.giro_is_open(p_race text, p_target text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select now() >= w.opens_at and now() < w.closes_at
                     and coalesce((select access_from from giro_races where id = p_race), now()) <= now()
                     from giro_window(p_race, p_target) w), false);
$$;

select id, open_days, access_from from giro_races;


-- Grupetto patch 02 : photos cyclo-cross, codes équipes, infos en liste
alter table giro_riders add column if not exists team_code text;

update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Mathieu_van_der_Poel_Paris-Roubaix_2022.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Mathieu_van_der_Poel_Paris-Roubaix_2022.jpg', photo_author='Clémence LN', photo_license='CC BY-SA 4.0', dob='1995-01-19' where race_id='ruddervoorde-2026' and slug='mathieu-van-der-poel';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Michael-vanthourenhout-1390723598.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Michael-vanthourenhout-1390723598.jpg', photo_author='Dimitri Maladry', photo_license='CC BY 3.0', dob='1993-12-10' where race_id='ruddervoorde-2026' and slug='michael-vanthourenhout';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Niels_Vandeputte_06.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Niels_Vandeputte_06.jpg', photo_author='Kuebi = Armin Kübelbeck', photo_license='CC BY-SA 4.0', dob='2000-09-19' where race_id='ruddervoorde-2026' and slug='niels-vandeputte';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/2022_EK_Namur_MU_podium_Verstrynge.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:2022_EK_Namur_MU_podium_Verstrynge.jpg', photo_author='Hoebele', photo_license='CC BY-SA 4.0', dob='2001-03-08' where race_id='ruddervoorde-2026' and slug='witse-meeussen';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Saint-Ghislain_-_Grand_Prix_Pino_Cerami,_22_juillet_2015,_départ_(B006).JPG?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Saint-Ghislain_-_Grand_Prix_Pino_Cerami,_22_juillet_2015,_départ_(B006).JPG', photo_author='Jérémy-Günther-Heinz Jähnick', photo_license='CC BY-SA 3.0', dob='1996-02-11' where race_id='ruddervoorde-2026' and slug='joris-nieuwenhuis';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Joran_wyseure-1667305674.jpeg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Joran_wyseure-1667305674.jpeg', photo_author='Vincent Baert', photo_license='CC BY-SA 4.0', dob='2001-01-09' where race_id='ruddervoorde-2026' and slug='joran-wyseure';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Cyclocross_Troyes_2023_ME_030.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Cyclocross_Troyes_2023_ME_030.jpg', photo_author='Rz98', photo_license='CC BY-SA 4.0', dob='1998-02-18' where race_id='ruddervoorde-2026' and slug='kevin-kuhn';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/WVA_Paris-Roubaix_2022.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:WVA_Paris-Roubaix_2022.jpg', photo_author='Clémence LN', photo_license='CC BY-SA 4.0', dob='1994-09-15' where race_id='ruddervoorde-2026' and slug='wout-van-aert';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Cameron_Mason_Pont-Château_2023.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Cameron_Mason_Pont-Château_2023.jpg', photo_author='MFonzatti', photo_license='CC BY-SA 4.0', dob='2000-08-18' where race_id='ruddervoorde-2026' and slug='cameron-mason';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Toon_Vandebosch_(2021).jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Toon_Vandebosch_(2021).jpg', photo_author='Joost Pauwels', photo_license='CC0', dob='1999-06-19' where race_id='ruddervoorde-2026' and slug='toon-vandebosch';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Cyclocross_Troyes_2023_Podiums_010_(cropped).jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Cyclocross_Troyes_2023_Podiums_010_(cropped).jpg', photo_author='Rz98', photo_license='CC BY-SA 4.0', dob='2003-02-17' where race_id='ruddervoorde-2026' and slug='jente-michels';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Tongeren_-_Ronde_van_Limburg,_14_juni_2015_(B052).JPG?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Tongeren_-_Ronde_van_Limburg,_14_juni_2015_(B052).JPG', photo_author='Jérémy-Günther-Heinz Jähnick', photo_license='CC BY-SA 3.0', dob='1993-12-17' where race_id='ruddervoorde-2026' and slug='laurens-sweeck';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/2023_Scheldecross_MU23_podium_Emiel_Verstrynge.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:2023_Scheldecross_MU23_podium_Emiel_Verstrynge.jpg', photo_author='Hoebele', photo_license='CC0', dob='2002-02-04' where race_id='ruddervoorde-2026' and slug='emiel-verstrynge';

update giro_riders g set team_code = t.code from (values ('alpecin-premier-tech','APT'),('bahrain-victorious','TBV'),('bardiani-csf-7-saber','BCF'),('decathlon-cma-cgm-team','DCT'),('ef-education-easypost','EFE'),('groupama-fdj-united','GFC'),('lidl-trek','LTK'),('lotto-intermarche','LOI'),('movistar-team','MOV'),('netcompany-ineos-cycling-team','INE'),('nsn-cycling-team','NSN'),('pinarello-q36-5-pro-cycling-team','Q36'),('redbull-bora-hansgrohe','RBH'),('soudal-quick-step','SOQ'),('team-jayco-alula','JAY'),('team-picnic-postnl-raisin','TPP'),('team-polti-visitmalta','PTV'),('team-visma-lease-a-bike','TVL'),('tudor-pro-cycling-team','TUD'),('uae-team-emirates-xrg','UAD'),('unibet-rose-rockets','URR'),('uno-x-mobility','UXM'),('xds-astana-team','XAT')) t(slug, code) where g.race_id='giro-2027' and g.team_slug = t.slug;
update giro_riders set team_code='APT' where race_id='ruddervoorde-2026' and slug='mathieu-van-der-poel';
update giro_riders set team_code='TVL' where race_id='ruddervoorde-2026' and slug='wout-van-aert';

update giro_races set info = E'110e édition, du 8 au 30 mai 2027\n21 étapes, 3 418,9 km, 50 250 m de dénivelé\nDépart de Trieste, arrivée à Rome\n2 contre-la-montre : Sulmona – Campo di Giove (19,6 km) et Monza – Milan (37,3 km)\nCols mythiques : Mortirolo (deux fois), Gavia, Zoncolan' where id='giro-2027';
update giro_races set info = E'Superprestige, manche 5 sur 8\nClasse UCI C1\nOrdre de départ : juniors dames, juniors hommes, élites dames, élites hommes\nHoraire élites hommes estimé (15 h), pas encore officiel' where id='ruddervoorde-2026';

select slug, team_code, photo_url is not null as photo from giro_riders where race_id='ruddervoorde-2026' order by slug;

-- Grupetto patch 03 : résultats complets 2025 (top 25) de Ruddervoorde
update giro_races set last_edition = '{"year": 2025, "podium": ["Michael Vanthourenhout", "Joris Nieuwenhuis", "Niels Vandeputte"], "results": [{"pos": 1, "name": "Michael Vanthourenhout", "nat": "BEL", "team": "Pauwels Sauzen - Altez Industriebouw", "time": "1:01:51"}, {"pos": 2, "name": "Joris Nieuwenhuis", "nat": "NED", "team": "Ridley Racing Team", "time": "m.t."}, {"pos": 3, "name": "Niels Vandeputte", "nat": "BEL", "team": "Alpecin - Deceuninck", "time": "+0:02"}, {"pos": 4, "name": "Kevin Kuhn", "nat": "SUI", "team": "Heizomat - Cube", "time": "+0:03"}, {"pos": 5, "name": "Joran Wyseure", "nat": "BEL", "team": "Crelan - Corendon", "time": "+0:04"}, {"pos": 6, "name": "Toon Vandebosch", "nat": "BEL", "team": "Crelan - Corendon", "time": "+0:10"}, {"pos": 7, "name": "Jente Michels", "nat": "BEL", "team": "Alpecin - Deceuninck", "time": "+0:14"}, {"pos": 8, "name": "Laurens Sweeck", "nat": "BEL", "team": "Crelan - Corendon", "time": "+0:17"}, {"pos": 9, "name": "Emiel Verstrynge", "nat": "BEL", "team": "Crelan - Corendon", "time": "m.t."}, {"pos": 10, "name": "Witse Meeussen", "nat": "BEL", "team": "Crelan - Corendon", "time": "+0:20"}, {"pos": 11, "name": "Toon Aerts", "nat": "BEL", "team": "Deschacht - Hens CX Team", "time": "+0:28"}, {"pos": 12, "name": "Pim Ronhaar", "nat": "NED", "team": "Baloise Glowi Lions", "time": "+0:29"}, {"pos": 13, "name": "Gerben Kuypers", "nat": "BEL", "team": "Charles Liégeois Roastery CX", "time": "+0:42"}, {"pos": 14, "name": "Lars van der Haar", "nat": "NED", "team": "Baloise Glowi Lions", "time": "+0:52"}, {"pos": 15, "name": "Victor Van de Putte", "nat": "BEL", "team": "Deschacht - Hens CX Team", "time": "+0:53"}, {"pos": 16, "name": "Guus van den Eijnden", "nat": "NED", "team": "Seven Racing", "time": "+0:55"}, {"pos": 17, "name": "David Haverdings", "nat": "NED", "team": "Baloise Glowi Lions", "time": "+0:56"}, {"pos": 18, "name": "Kay De Bruyckere", "nat": "BEL", "team": "Pauwels Sauzen - Altez Industriebouw", "time": "+0:59"}, {"pos": 19, "name": "Cameron Mason", "nat": "GBR", "team": "Seven Racing", "time": "+1:07"}, {"pos": 20, "name": "Ryan Kamp", "nat": "NED", "team": "", "time": "+1:28"}, {"pos": 21, "name": "Arthur Van den Boer", "nat": "BEL", "team": "Baloise Glowi Lions", "time": "+1:34"}, {"pos": 22, "name": "Yordi Corsus", "nat": "BEL", "team": "Pauwels Sauzen - Altez Industriebouw", "time": "+1:42"}, {"pos": 23, "name": "Wout Janssen", "nat": "BEL", "team": "", "time": "+1:46"}, {"pos": 24, "name": "Viktor Vandenberghe", "nat": "BEL", "team": "Pauwels Sauzen - Altez Industriebouw", "time": "+1:54"}, {"pos": 25, "name": "Sil De Brauwere", "nat": "BEL", "team": "Pauwels Sauzen - Altez Industriebouw", "time": "+1:57"}], "source": "https://cyclocross24.com/fr/race/17552/"}'::jsonb where id='ruddervoorde-2026';
select jsonb_array_length(last_edition->'results') as nb_resultats from giro_races where id='ruddervoorde-2026';

-- Infos pratiques : texte rédigé + lien
alter table giro_races add column if not exists info_url text;
update giro_races set
  info = 'Cinquième des huit manches du Superprestige, Ruddervoorde est une course de classe UCI C1 en Flandre occidentale. Les élites hommes s''élancent en dernier, après les juniors et les élites dames, vers 15 h (horaire encore à confirmer).',
  info_url = 'https://cyclocross24.com/fr/race/ruddervoorde/'
where id = 'ruddervoorde-2026';
update giro_races set
  info = 'La 110e édition part de Trieste le 8 mai et arrive à Rome le 30 mai 2027. Au programme : 21 étapes, 3 418,9 km et 50 250 m de dénivelé, deux contre-la-montre et les grands cols du Mortirolo (deux fois), du Gavia et du Zoncolan.',
  info_url = 'https://www.giroditalia.it/en/the-route/'
where id = 'giro-2027';
-- Grupetto patch 04 : équipes des coureurs de cyclo-cross (source : résultats Ruddervoorde 2025, cyclocross24.com/fr/race/17552/)
update giro_riders g set team = t.team from (values
  ('michael-vanthourenhout','Pauwels Sauzen - Altez Industriebouw'),
  ('joris-nieuwenhuis','Ridley Racing Team'),
  ('niels-vandeputte','Alpecin-Premier Tech'),
  ('kevin-kuhn','Heizomat - Cube'),
  ('joran-wyseure','Crelan - Corendon'),
  ('toon-vandebosch','Crelan - Corendon'),
  ('jente-michels','Alpecin-Premier Tech'),
  ('laurens-sweeck','Crelan - Corendon'),
  ('emiel-verstrynge','Crelan - Corendon'),
  ('witse-meeussen','Crelan - Corendon'),
  ('cameron-mason','Seven Racing')
) t(slug, team) where g.race_id = 'ruddervoorde-2026' and g.slug = t.slug;
update giro_riders set team_code = 'APT' where race_id = 'ruddervoorde-2026' and team = 'Alpecin-Premier Tech';
select slug, team, team_code from giro_riders where race_id = 'ruddervoorde-2026' order by slug;
-- Grupetto patch 05 : catégories de courses et barème par catégorie
alter table giro_races add column if not exists category text not null default 'one_day'
  check (category in ('grand_tour','stage_race','monument','classic','cx','one_day'));
update giro_races set category = 'grand_tour' where id = 'giro-2027';
update giro_races set category = 'cx' where id = 'ruddervoorde-2026';

-- Barème
--  Grand Tour      : étape 10 · maillot du général 50 · autres maillots 30
--  Course à étapes : étape 5  · général 25
--  Monument        : vainqueur 30
--  Classique WT    : vainqueur 20
--  Cyclo-cross     : vainqueur 20
--  Autre course d'un jour : vainqueur 10
create or replace function public.giro_points2(p_race text, p_target text) returns int language sql stable set search_path = public as $$
  select case
    when c = 'grand_tour' then case when p_target like 'stage:%' then 10 when p_target = 'rose' then 50 else 30 end
    when c = 'stage_race' then case when p_target like 'stage:%' then 5 else 25 end
    when c = 'monument' then 30
    when c in ('classic','cx') then 20
    else 10 end
  from (select category as c from giro_races where id = p_race) r;
$$;
select id, category from giro_races;


-- Grupetto patch 06 : colonnes utilisées par les workflows n8n
alter table giro_races add column if not exists startlist_url text;
alter table giro_races add column if not exists results_url text;
alter table giro_races add column if not exists history_key text;   -- mot-clé pour retrouver la course dans l'historique d'un coureur (cyclo-cross)
alter table giro_riders add column if not exists photo_checked boolean not null default false;
alter table giro_riders add column if not exists uci_rank int;
update giro_riders set photo_checked = true where photo_url is not null;

update giro_races set startlist_url = 'https://www.giroditalia.it/en/squadre/',
  results_url = 'https://www.giroditalia.it/en/classifiche/',
  last_edition = '{"year":2026,"podium":["Jonas Vingegaard","Felix Gall","Jai Hindley"]}'
where id = 'giro-2027';
update giro_races set startlist_url = 'https://cyclocross24.com/fr/race/18638/',
  results_url = 'https://cyclocross24.com/fr/race/18638/', history_key = 'Ruddervoorde'
where id = 'ruddervoorde-2026';

-- Notes des coureurs sur route (0-100), utilisées par le scoring des Grands Tours. À ajuster à la main.
create table if not exists giro_rider_ratings (
  slug text primary key, sprint int not null, punch int not null, climb int not null, itt int not null, gc int not null,
  updated_at timestamptz default now()
);
alter table giro_rider_ratings enable row level security;
insert into giro_rider_ratings(slug,sprint,punch,climb,itt,gc) values
('milan-jonathan',97,55,20,60,5),
('groves-kaden',90,65,30,40,5),
('de-lie-arnaud',85,82,35,40,5),
('magnier-paul',90,60,25,45,5),
('groenewegen-dylan',90,40,15,35,3),
('ackermann-pascal',85,45,15,30,3),
('lund-andresen-tobias',82,70,30,40,5),
('aular-sanabria-orluis-alberto',82,70,30,30,5),
('moschetti-matteo',80,45,15,30,3),
('malucelli-matteo',78,40,15,25,3),
('van-uden-casper',82,45,15,35,3),
('zanoncello-enrico',75,45,20,30,3),
('lonardi-giovanni',75,40,15,25,3),
('mihkels-madis',76,55,20,30,3),
('vernon-ethan',78,45,15,45,3),
('stewart-jake',70,65,25,30,3),
('teutenberg-tim-torn',72,45,15,40,3),
('walscheid-maximilian-richard',60,40,15,45,3),
('kubis-lukas',70,50,20,40,3),
('menten-milan',65,45,15,30,3),
('mozzato-luca',70,55,20,30,3),
('blikra-erlend-jordbrekk',74,55,20,30,3),
('penhoet-paul',70,45,15,30,3),
('consonni-simone',65,45,15,40,3),
('planckaert-edward',55,55,20,35,3),
('turner-benjamin',70,65,25,45,5),
('vendrame-andrea',55,78,55,35,5),
('ulissi-diego',45,80,60,40,15),
('bettiol-alberto',45,75,45,70,8),
('scaroni-christian',45,80,62,35,10),
('stuyven-jasper',65,78,30,55,3),
('naesen-oliver',55,72,30,50,3),
('garcia-cortina-ivan',60,75,30,50,3),
('valgren-hundahl-andersen-michael',45,78,45,50,5),
('battistella-samuele',50,72,50,45,8),
('busatto-francesco',50,75,45,35,5),
('aleotti-giovanni',30,65,65,45,25),
('moscon-gianni',40,70,50,65,5),
('cavagna-remi',30,60,40,85,5),
('barguil-warren',30,70,68,40,15),
('rota-lorenzo',40,72,55,35,8),
('ballerini-davide',65,65,20,40,3),
('narvaez-prado-jhonatan-manuel',60,80,50,45,8),
('christen-fabio',45,75,60,40,10),
('christen-jan',45,80,65,55,25),
('segaert-alec',35,60,35,85,5),
('stannard-robert',45,70,40,55,5),
('geens-jonas',30,60,50,35,5),
('vergallito-luca',25,55,68,40,15),
('sobrero-matteo',35,65,55,75,10),
('barthe-cyril',30,60,55,40,5),
('rochas-remy',25,62,68,40,15),
('bax-sjoerd',35,60,55,40,5),
('tonelli-alessandro',35,62,50,35,5),
('maestri-mirco',40,55,45,40,3),
('marcellusi-martin',40,60,45,35,5),
('tarozzi-manuele',40,55,40,35,3),
('bais-mattia',30,55,50,30,3),
('denz-nico',45,65,40,45,3),
('van-gestel-dries',55,65,25,40,3),
('aerts-toon',40,60,30,45,3),
('livyns-arjen',55,65,30,35,3),
('kopecky-tomas',55,65,40,40,5),
('campenaerts-victor',35,60,35,85,5),
('bouwman-koen',30,65,65,40,10),
('plowright-jensen',50,60,30,45,3),
('huens-axel',55,55,25,35,3),
('kench-joshua',40,55,40,55,3),
('larsen-niklas',55,55,25,50,3),
('flynn-sean',55,65,35,45,3),
('warbasse-larry',25,55,60,40,5),
('lienhard-fabian',55,55,25,40,3),
('froidevaux-robin',40,55,40,45,3),
('hoelgaard-markus',55,60,30,40,3),
('dversnes-fredrik',55,60,30,40,3),
('tjotta-martin',35,60,55,40,5),
('silva-coussan-guillermo-thomas',45,55,40,35,3),
('lopez-granizo-harold-martin',25,60,70,50,30),
('cepeda-jefferson-alexander',25,60,70,40,20),
('magli-filippo',55,55,25,35,3),
('paletti-luca',45,60,50,35,8),
('turconi-filippo',40,55,55,40,10),
('tsvetkov-nikita',30,55,55,40,8),
('rojas-naranjo-vicente-rodrigo',30,55,60,40,10),
('ganna-filippo',55,60,30,99,8),
('price-pejtersen-johan',35,55,30,82,3),
('bjerg-mikkel',35,50,35,85,3),
('sheffield-magnus',35,65,45,82,15),
('milesi-lorenzo',35,55,35,82,5),
('oliveira-nelson',25,50,40,78,5),
('mullen-ryan',35,50,25,80,3),
('gee-derek',30,65,72,70,55),
('raccagni-noviero-andrea',35,55,35,78,5),
('scotson-callum',30,50,30,72,3),
('jacobs-johan',35,55,35,70,5),
('swift-connor',50,60,30,55,3),
('van-den-bossche-fabio',40,50,25,70,3),
('donaldson-robert',35,55,45,60,5),
('engelhardt-felix',40,60,45,50,5),
('rafferty-darren',30,55,50,72,10),
('juul-jensen-christopher',30,55,35,65,3),
('bayer-tobias',35,55,35,60,3),
('vingegaard-jonas',30,80,99,92,99),
('yates-adam',25,75,88,70,80),
('hindley-jai',25,72,88,65,82),
('pellizzari-giulio',25,72,90,70,84),
('oconnor-ben',25,72,84,72,80),
('bernal-egan',25,70,86,65,78),
('ciccone-giulio',30,78,85,55,70),
('mas-enric',20,70,86,65,78),
('gall-felix',20,70,86,60,78),
('caruso-damiano',25,65,80,65,72),
('buitrago-santiago',25,72,84,55,68),
('arensman-thymen',20,65,84,75,74),
('kuss-sepp',20,68,88,55,70),
('storer-michael',20,65,82,60,72),
('vine-jay',20,60,85,70,60),
('soler-gimenez-marc',25,70,80,65,55),
('poels-wout',25,72,82,50,55),
('kelderman-wilco',20,62,80,70,62),
('haig-jack',20,60,80,60,62),
('harper-chris',20,58,82,55,60),
('hirt-jan',20,58,80,55,55),
('pinarello-alessandro',25,65,78,50,58),
('piganzoli-davide',20,62,80,60,62),
('zana-filippo',30,72,75,50,45),
('garofoli-gianmarco',30,68,75,45,45),
('van-eetvelt-lennert',35,78,82,55,60),
('rubio-einer',25,68,82,45,58),
('lopez-perez-juan-pedro',25,65,80,55,62),
('de-la-cruz-david',20,58,75,60,55),
('leknessund-andreas',25,65,75,65,55),
('staune-mittet-johannes',25,65,78,60,58),
('eulalio-afonso-oliveira',30,65,78,60,60),
('vlasov-aleksandr',25,70,82,72,70),
('muhlberger-gregor',30,65,72,50,40),
('zukowsky-nickolas',20,60,75,50,45),
('donovan-mark',30,60,70,45,35),
('gonzalez-lopez-david',25,55,72,45,40),
('schultz-nicholas',25,62,72,50,40),
('smith-dion',45,65,55,45,15),
('strong-corbin',50,60,40,55,5),
('leemreize-gijs',25,60,75,45,40),
('van-den-broek-frank',25,62,78,55,50),
('hamilton-christopher',20,55,72,45,35),
('naberman-tim',30,55,60,45,20),
('de-jong-timo',25,58,68,45,30),
('kulset-johannes',25,65,80,55,58),
('holter-adne',25,62,75,55,50),
('loland-sakarias-koller',25,62,75,55,45),
('crescioli-ludovico',25,60,74,40,40),
('pesenti-thomas',25,55,72,40,35),
('sevilla-lopez-diego-pablo',25,55,65,40,25),
('mifsud-andrea',30,50,50,40,10),
('arrieta-lizarraga-igor',25,62,75,55,50),
('morgado-antonio-tomas',45,72,68,60,45),
('lemmen-bart',25,60,72,55,40),
('rex-tim',45,55,30,50,3),
('kielich-timo',55,62,35,45,3),
('barta-william',30,55,65,65,35),
('rondel-mathys',25,62,76,55,55),
('stork-florian',25,58,72,50,35),
('beloki-fernandez-markel',25,60,72,60,45),
('van-der-lee-jardi-christiaan',30,58,65,50,30),
('shaw-james',40,60,50,45,10),
('rolland-brieuc',25,62,74,55,50),
('gudmestad-tord',35,58,55,50,20),
('pedersen-rasmus-sojberg',35,62,62,50,30),
('ghebreigzabhier-amanuel',25,58,70,55,30),
('giddings-joshua',35,55,55,50,20),
('gualdi-simone',25,60,72,50,45),
('rutsch-jonas',45,62,40,50,5),
('miholjevic-fran',30,55,62,60,30),
('paasschens-mathijs',40,58,40,50,5),
('zambanini-edoardo',25,62,72,50,45),
('romo-oliver-javier',25,62,74,55,50),
('svestad-baardseng-embret',30,58,62,55,30),
('hatherly-alan',30,62,60,50,20),
('zwiehoff-ben',25,58,68,45,20),
('van-dijke-mick',50,62,35,55,3),
('bastiaens-ayco',45,60,40,45,5),
('reinders-elmar',40,55,35,45,3),
('de-vries-hartthijs',30,55,55,45,10),
('kopecky-matyas',45,55,35,55,5)
on conflict (slug) do nothing;
select count(*) as notes from giro_rider_ratings;
-- Grupetto patch 07 : tables renommées sans le préfixe « giro_ » + coureurs uniques toutes disciplines
--   giro_races → races · giro_stages → stages · giro_riders → entries (participations) · giro_suggestions → suggestions
--   giro_results → results · giro_leagues → leagues · giro_members → league_members · giro_bets → bets
--   giro_rider_ratings → rider_ratings
alter table giro_races rename to races;
alter table giro_stages rename to stages;
alter table giro_riders rename to entries;
alter table giro_suggestions rename to suggestions;
alter table giro_results rename to results;
alter table giro_leagues rename to leagues;
alter table giro_members rename to league_members;
alter table giro_bets rename to bets;
alter table giro_rider_ratings rename to rider_ratings;

-- Fonctions renommées (les règles d'accès suivent automatiquement), puis corps réécrits avec les nouveaux noms
alter function giro_window(text, text) rename to bet_window;
alter function giro_is_open(text, text) rename to bet_is_open;
alter function giro_is_locked(text, text) rename to bet_is_locked;
alter function giro_in_league_with(uuid) rename to in_league_with;
alter function giro_join_league(text, text) rename to join_league;
alter function giro_points2(text, text) rename to points_for;
alter function giro_leaderboard(uuid, text) rename to leaderboard;

create or replace function public.bet_window(p_race text, p_target text)
returns table(opens_at timestamptz, closes_at timestamptz)
language sql stable security definer set search_path = public as $$
  select ((s.date - r.open_days)::timestamp at time zone r.tz), s.start_time
    from stages s join races r on r.id = s.race_id
   where p_target like 'stage:%' and s.race_id = p_race and s.n = split_part(p_target, ':', 2)::int
  union all
  select ((r.first_start at time zone r.tz)::date - 7)::timestamp at time zone r.tz, r.first_start
    from races r
   where p_target in ('rose','cyclamen','azzurra','bianca') and r.id = p_race and r.kind = 'stage_race';
$$;
create or replace function public.bet_is_open(p_race text, p_target text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select now() >= w.opens_at and now() < w.closes_at
                     and coalesce((select access_from from races where id = p_race), now()) <= now()
                     from bet_window(p_race, p_target) w), false);
$$;
create or replace function public.bet_is_locked(p_race text, p_target text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select now() >= closes_at from bet_window(p_race, p_target)), false);
$$;
create or replace function public.in_league_with(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from league_members a join league_members b using (league_id)
                  where a.user_id = auth.uid() and b.user_id = p_user);
$$;
create or replace function public.join_league(p_code text, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from leagues where code = upper(trim(p_code));
  if v is null then raise exception 'Code inconnu'; end if;
  insert into league_members(league_id, user_id, display_name) values (v, auth.uid(), p_name)
  on conflict (league_id, user_id) do update set display_name = excluded.display_name;
  return v;
end $$;
create or replace function public.points_for(p_race text, p_target text) returns int language sql stable set search_path = public as $$
  select case
    when c = 'grand_tour' then case when p_target like 'stage:%' then 10 when p_target = 'rose' then 50 else 30 end
    when c = 'stage_race' then case when p_target like 'stage:%' then 5 else 25 end
    when c = 'monument' then 30
    when c in ('classic','cx') then 20
    else 10 end
  from (select category as c from races where id = p_race) r;
$$;
create or replace function public.leaderboard(p_league uuid, p_race text default null)
returns table(user_id uuid, display_name text, points bigint, good_picks bigint)
language sql stable security definer set search_path = public as $$
  select m.user_id, m.display_name,
         coalesce(sum(points_for(b.race_id, b.target)) filter (where r.rider_slug = b.rider_slug), 0),
         count(*) filter (where r.rider_slug = b.rider_slug)
    from league_members m
    left join bets b on b.user_id = m.user_id and (p_race is null or b.race_id = p_race)
    left join results r on r.race_id = b.race_id and r.target = b.target
   where m.league_id = p_league
     and exists (select 1 from league_members me where me.league_id = p_league and me.user_id = auth.uid())
   group by m.user_id, m.display_name
   order by 3 desc, 4 desc;
$$;

-- La règle « voir ses ligues » contient une sous-requête sur l'ancien nom : on la recrée
drop policy if exists "voir ses ligues" on leagues;
create policy "voir ses ligues" on leagues for select to authenticated
  using (owner = auth.uid() or exists (select 1 from league_members m where m.league_id = id and m.user_id = auth.uid()));

-- Série d'une course (Coupe du monde, Superprestige, X2O…), remplie par le workflow Calendrier
alter table races add column if not exists series_key text;

-- ================= Coureurs uniques (route + cyclo-cross) =================
create extension if not exists unaccent with schema extensions;
create or replace function public.slugify(t text) returns text language sql immutable as $$
  select trim(both '-' from regexp_replace(lower(extensions.unaccent(coalesce(t, ''))), '[^a-z0-9]+', '-', 'g'));
$$;

-- 1. Identifiant unique d'un coureur : « prénom-nom » (ex. mathieu-van-der-poel), quelle que soit la source
alter table entries add column if not exists rider_slug text;
update entries set rider_slug = slugify(first_name || ' ' || regexp_replace(last_name, '\(.*?\)', '', 'g'));

-- 2. Fiche coureur unique
create table if not exists riders (
  slug text primary key,
  first_name text not null, last_name text not null, nat text, dob date,
  photo_url text, photo_page text, photo_author text, photo_license text,
  photo_checked boolean not null default false, uci_rank int,
  disciplines text[] not null default '{}',        -- {road}, {cx} ou {road,cx}
  updated_at timestamptz default now()
);
insert into riders (slug, first_name, last_name, nat, dob, photo_url, photo_page, photo_author, photo_license, photo_checked, uci_rank)
select distinct on (e.rider_slug) e.rider_slug, e.first_name, e.last_name, e.nat, e.dob, e.photo_url, e.photo_page, e.photo_author, e.photo_license, e.photo_checked, e.uci_rank
  from entries e order by e.rider_slug, (e.photo_url is null), e.race_id
on conflict (slug) do nothing;
update riders r set disciplines = d.ds from (
  select e.rider_slug, array_agg(distinct (case when ra.discipline = 'cx' then 'cx' else 'road' end)) ds
    from entries e join races ra on ra.id = e.race_id group by e.rider_slug) d
 where d.rider_slug = r.slug;
alter table riders enable row level security;
create policy "lecture" on riders for select to authenticated using (true);

-- 3. Paris, suggestions et résultats pointent vers le nouvel identifiant
do $$ declare c record; begin
  for c in select conname, conrelid::regclass t from pg_constraint where confrelid = 'entries'::regclass loop
    execute format('alter table %s drop constraint %I', c.t, c.conname);
  end loop;
  for c in select conname from pg_constraint where conrelid = 'entries'::regclass and contype = 'p' loop
    execute format('alter table entries drop constraint %I', c.conname);
  end loop;
end $$;
update suggestions s set rider_slug = e.rider_slug from entries e where e.race_id = s.race_id and e.slug = s.rider_slug;
update results s set rider_slug = e.rider_slug from entries e where e.race_id = s.race_id and e.slug = s.rider_slug;
update bets s set rider_slug = e.rider_slug from entries e where e.race_id = s.race_id and e.slug = s.rider_slug;
update rider_ratings rr set slug = m.rider_slug
  from (select distinct on (slug) slug, rider_slug from entries) m
 where m.slug = rr.slug and not exists (select 1 from rider_ratings x where x.slug = m.rider_slug);

-- 4. entries = participation à une course : équipe, dossard, liste provisoire ou officielle
alter table entries rename column slug to source_slug;
alter table entries add column if not exists provisional boolean not null default false;
alter table entries drop column if exists first_name, drop column if exists last_name, drop column if exists nat, drop column if exists dob,
  drop column if exists photo_url, drop column if exists photo_page, drop column if exists photo_author, drop column if exists photo_license,
  drop column if exists photo_checked, drop column if exists uci_rank, drop column if exists year;
alter table entries alter column rider_slug set not null;
alter table entries add primary key (race_id, rider_slug);
alter table entries add foreign key (rider_slug) references riders(slug) on update cascade;
alter table suggestions add foreign key (race_id, rider_slug) references entries(race_id, rider_slug) on delete cascade on update cascade;
alter table results add foreign key (race_id, rider_slug) references entries(race_id, rider_slug) on update cascade;
alter table bets add foreign key (race_id, rider_slug) references entries(race_id, rider_slug) on update cascade;
alter table suggestions drop column if exists year;
alter table results drop column if exists year;
alter table bets drop column if exists year;
alter table stages drop column if exists year;

-- 5. Disciplines mises à jour automatiquement quand un coureur est inscrit à une course
create or replace function public.add_rider_discipline() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update riders set disciplines = (select array_agg(distinct x) from unnest(disciplines ||
    (select case when discipline = 'cx' then 'cx' else 'road' end from races where id = new.race_id)) x)
  where slug = new.rider_slug;
  return new;
end $$;
drop trigger if exists entries_discipline on entries;
create trigger entries_discipline after insert on entries for each row execute function add_rider_discipline();

-- 6. Liste provisoire : supprime les coureurs provisoires absents de la liste officielle (sauf s'ils ont des paris)
create or replace function public.prune_provisional(p_race text) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from entries e where e.race_id = p_race and e.provisional
    and not exists (select 1 from bets b where b.race_id = e.race_id and b.rider_slug = e.rider_slug);
  get diagnostics n = row_count; return n;
end $$;

select (select count(*) from riders) as coureurs, (select count(*) from entries) as participations,
  (select count(*) from riders where 'road' = any(disciplines) and 'cx' = any(disciplines)) as route_et_cx;
alter table entries alter column team drop not null, alter column team_slug drop not null, alter column source_slug drop not null;

-- Vidéo de l'édition précédente (chaîne YouTube UCI), remplie par le workflow 07
alter table races add column if not exists replay_video_id text;
alter table races add column if not exists replay_video_title text;
alter table races add column if not exists replay_checked_at timestamptz;
-- Grupetto patch 08 : date de mise en ligne de la vidéo (sert à afficher la bonne année)
alter table races add column if not exists replay_video_id text;
alter table races add column if not exists replay_video_title text;
alter table races add column if not exists replay_checked_at timestamptz;
alter table races add column if not exists replay_video_date date;
-- Grupetto patch 09 : noms de lieu propres pour les cyclo-cross importés par le calendrier
-- (« UCI Antwerpen », « Kermiscross Ardooie »… → « Antwerpen », « Ardooie »), tiré de l'identifiant de la course
with p as (
  select id, initcap(replace(regexp_replace(id, '-\d{4}$', ''), '-', ' ')) as place,
         coalesce(substring(location from '\(([A-Z]{3})\)$'), 'BEL') as nat
    from races
   where discipline = 'cx' and id !~ '(championship|kampioenschap|championnat|worlds)'
)
update races r set history_key = p.place, location = p.place || ' (' || p.nat || ')'
  from p where p.id = r.id;
update stages s set start_city = r.history_key, finish_city = r.history_key
  from races r where r.id = s.race_id and r.discipline = 'cx' and r.history_key is not null;
select id, location, history_key from races where discipline = 'cx' order by first_start;
-- Grupetto patch 10 : pays de la course (drapeau) + séries avec leur logo
alter table races add column if not exists country text;          -- code UCI/CIO, ex. BEL, NED
alter table races add column if not exists series_key text;

create table if not exists series (
  key text primary key,
  name text not null,
  logo_url text                                                   -- lien vers l'image du logo (PNG/JPG), à remplir à la main
);
alter table series enable row level security;
drop policy if exists "lecture" on series;
create policy "lecture" on series for select to authenticated using (true);
insert into series(key, name) values
  ('cdm', 'Coupe du monde UCI'), ('superprestige', 'Superprestige'), ('x2o', 'X2O Trofee'), ('exact', 'Exact Cross')
on conflict (key) do nothing;
select * from series;
-- Grupetto patch 11 : classement complet (top 25) de l'édition courante, rempli par le workflow 05 après la course
alter table races add column if not exists results_top jsonb;
alter table races add column if not exists results_year int;
-- Grupetto patch 12 : horaires de toutes les catégories + liste provisoire (top 40 UCI) remplacée par l'officielle
alter table races add column if not exists schedule jsonb;        -- [{ "label": "Élites hommes", "time": "15:10" }, …]
alter table entries add column if not exists provisional boolean not null default false;

drop function if exists public.prune_provisional(text);
create or replace function public.prune_provisional(p_race text, p_official boolean default true)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not p_official then return 0; end if;                       -- liste encore provisoire : on ne retire rien
  delete from entries e where e.race_id = p_race and e.provisional
    and not exists (select 1 from bets b where b.race_id = e.race_id and b.rider_slug = e.rider_slug);
  get diagnostics n = row_count; return n;
end $$;
revoke execute on function public.prune_provisional(text, boolean) from public, anon, authenticated;

-- Les 13 coureurs de Ruddervoorde avaient été ajoutés à la main : ils deviennent provisoires (complétés par le top 40 UCI)
update entries set provisional = true where race_id = 'ruddervoorde-2026';
-- Grupetto patch 13 : Ruddervoorde passe en automatique comme les autres courses
-- (texte « Infos pratiques » généré par l'app, résultats de l'an dernier remplis par le workflow 08)
update races set info = null, last_edition = null where id = 'ruddervoorde-2026';
-- Grupetto patch 14 : renommer sa ligue depuis l'app (réservé au créateur de la ligue)
create or replace function public.rename_league(p_league uuid, p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare n text := left(trim(p_name), 40);
begin
  if n is null or n = '' then raise exception 'Nom vide'; end if;
  if not exists (select 1 from leagues where id = p_league and owner = auth.uid()) then
    raise exception 'Seul le créateur de la ligue peut la renommer';
  end if;
  update leagues set name = n where id = p_league;
  return n;
end $$;
revoke execute on function public.rename_league(uuid, text) from public, anon;
grant execute on function public.rename_league(uuid, text) to authenticated;
-- Grupetto patch 15 : forme récente, météo, 5 derniers vainqueurs, terrain, points selon la rareté du choix

-- 1. Colonnes remplies par les workflows
alter table riders add column if not exists recent_form jsonb;        -- 5 derniers résultats élite : [{pos, date, race, cls}]
alter table races  add column if not exists lat double precision;
alter table races  add column if not exists lon double precision;
alter table races  add column if not exists weather jsonb;            -- prévision du jour de course (Open-Meteo)
alter table races  add column if not exists past_winners jsonb;       -- [{year, name, nat}] des 5 dernières éditions
alter table races  add column if not exists terrain text[];           -- sable, boue, planches, escaliers, pentu, technique, rapide, nuit, plage

-- Mise à jour groupée de la forme (appelée par le workflow 04 avec la clé serveur)
create or replace function public.set_recent_forms(p jsonb) returns int language sql security definer set search_path = public as $$
  with u as (update riders r set recent_form = x.form from jsonb_to_recordset(p) as x(slug text, form jsonb) where r.slug = x.slug returning 1)
  select count(*)::int from u;
$$;
revoke execute on function public.set_recent_forms(jsonb) from public, anon, authenticated;

-- 2. Points selon la rareté : points = base × (2 − part de la ligue qui a choisi ce coureur), arrondi
--    ex. 20 pts de base, 4 joueurs sur 5 ont pris le vainqueur → 20 × (2 − 0,8) = 24 ; 1 sur 5 → 36
create or replace function public.league_bet_points(p_league uuid)
returns table(user_id uuid, race_id text, target text, rider_slug text, share numeric, points int)
language sql stable security definer set search_path = public as $$
  with lb as (
    select b.* from bets b join league_members m on m.user_id = b.user_id and m.league_id = p_league
     where bet_is_locked(b.race_id, b.target) or b.user_id = auth.uid()
  ), c as (
    select lb.*, count(*) over (partition by lb.race_id, lb.target, lb.rider_slug)::numeric
               / count(*) over (partition by lb.race_id, lb.target) as share
      from lb
  )
  select c.user_id, c.race_id, c.target, c.rider_slug, round(c.share, 2),
         case when r.rider_slug = c.rider_slug then round(points_for(c.race_id, c.target) * (2 - c.share))::int else 0 end
    from c left join results r on r.race_id = c.race_id and r.target = c.target
   where exists (select 1 from league_members me where me.league_id = p_league and me.user_id = auth.uid());
$$;

create or replace function public.leaderboard(p_league uuid, p_race text default null)
returns table(user_id uuid, display_name text, points bigint, good_picks bigint)
language sql stable security definer set search_path = public as $$
  select m.user_id, m.display_name,
         coalesce(sum(p.points), 0)::bigint,
         count(*) filter (where p.points > 0)
    from league_members m
    left join league_bet_points(p_league) p on p.user_id = m.user_id and (p_race is null or p.race_id = p_race)
   where m.league_id = p_league
     and exists (select 1 from league_members me where me.league_id = p_league and me.user_id = auth.uid())
   group by m.user_id, m.display_name
   order by 3 desc, 4 desc;
$$;

-- 3. Terrain : première saisie (à vérifier / corriger à la main dans la table races, colonne terrain)
update races r set terrain = t.tags from (values
  ('dendermonde',  array['boue','technique']),
  ('ardooie',      array['rapide','planches']),
  ('meulebeke',    array['boue','rapide']),
  ('overijse',     array['pentu','boue','technique']),
  ('oudenaarde',   array['pentu','boue','escaliers']),
  ('middelkerke',  array['sable','plage','rapide']),
  ('niel',         array['rapide','planches']),
  ('merksplas',    array['sable','technique']),
  ('hamme',        array['boue','technique']),
  ('lokeren',      array['rapide','boue']),
  ('beringen',     array['pentu','escaliers','technique']),
  ('ostrava',      array['rapide','technique']),
  ('tabor',        array['pentu','technique']),
  ('ruddervoorde', array['rapide','boue','planches']),
  ('glasgow',      array['boue','pentu']),
  ('mol',          array['sable','rapide']),
  ('antwerpen',    array['sable','escaliers','rapide']),
  ('koksijde',     array['sable','plage','technique']),
  ('hofstade',     array['sable','plage']),
  ('loenhout',     array['boue','rapide']),
  ('heusden-zolder', array['pentu','escaliers','rapide']),
  ('gavere',       array['pentu','boue','technique']),
  ('namur',        array['pentu','boue','technique']),
  ('besancon',     array['pentu','technique']),
  ('diegem',       array['nuit','rapide','planches']),
  ('baal',         array['boue','technique']),
  ('gullegem',     array['boue','rapide']),
  ('zonhoven',     array['sable','pentu']),
  ('belgium-national-championships', array['boue','technique']),
  ('otegem',       array['boue','rapide']),
  ('benidorm',     array['sable','rapide','plage']),
  ('hoogerheide',  array['pentu','sable','planches']),
  ('world-championships', array['sable','plage','technique']),
  ('maldegem',     array['boue','rapide']),
  ('lille',        array['boue','technique']),
  ('sint-niklaas', array['rapide','planches']),
  ('brussels',     array['pentu','technique']),
  ('oostmalle',    array['rapide','boue'])
) as t(slug, tags)
where r.discipline = 'cx' and regexp_replace(r.id, '-\d{4}$', '') = t.slug;
select id, terrain from races where discipline = 'cx' order by first_start;
-- Grupetto patch 16 : mail de rappel 1 h avant le départ d'un cyclo-cross
alter table races add column if not exists reminder_sent_at timestamptz;
alter table league_members add column if not exists email_reminders boolean not null default true;   -- désinscription possible

-- Destinataires d'un rappel : tous les membres d'une ligue (une ligne par personne), avec leur prono s'il existe.
-- Réservé à la clé serveur (workflow n8n) : les e-mails ne sortent jamais vers l'app.
create or replace function public.reminder_recipients(p_race text)
returns table(user_id uuid, email text, display_name text, pick text)
language sql stable security definer set search_path = public, auth as $$
  select distinct on (u.id) u.id, u.email::text, m.display_name,
         (select r.first_name || ' ' || r.last_name from bets b join riders r on r.slug = b.rider_slug
           where b.user_id = u.id and b.race_id = p_race and b.target = 'stage:1')
    from league_members m join auth.users u on u.id = m.user_id
   where m.email_reminders and u.email is not null
   order by u.id;
$$;
revoke execute on function public.reminder_recipients(text) from public, anon, authenticated;


-- ===== grupetto_patch_01.sql =====
-- Grupetto patch 01 : ouverture des paris par course, accès différé, infos et édition précédente
alter table giro_races add column if not exists open_days int not null default 1;
alter table giro_races add column if not exists access_from timestamptz;
alter table giro_races add column if not exists info text;
alter table giro_races add column if not exists last_edition jsonb;

-- Cyclo-cross : paris ouverts 1 mois avant
update giro_races set open_days = 30 where discipline = 'cx';

-- Giro : visible à l'accueil mais fermé jusqu'au 1er mai 2027
update giro_races set
  access_from = '2027-05-01 00:00 Europe/Rome',
  info = '110e édition, du 8 au 30 mai 2027 : 21 étapes, 3 418,9 km et 50 250 m de dénivelé, de Trieste à Rome. Deux contre-la-montre, Mortirolo (deux fois), Gavia et Zoncolan.',
  last_edition = '{"year":2026,"podium":["Jonas Vingegaard"],"note":"Départ de Bulgarie, arrivée à Rome."}'
where id = 'giro-2027';

update giro_races set
  info = 'Manche 5 sur 8 du Superprestige, classe C1. Ordre de départ : juniors dames, juniors hommes, élites dames, élites hommes. Horaire élites hommes estimé, pas encore officiel.',
  last_edition = '{"year":2025,"podium":["Michael Vanthourenhout","Joris Nieuwenhuis","Niels Vandeputte"],"note":"Vanthourenhout en 1:01:51, Nieuwenhuis dans le même temps."}'
where id = 'ruddervoorde-2026';

create or replace function public.giro_window(p_race text, p_target text)
returns table(opens_at timestamptz, closes_at timestamptz)
language sql stable security definer set search_path = public as $$
  select ((s.date - r.open_days)::timestamp at time zone r.tz), s.start_time
    from giro_stages s join giro_races r on r.id = s.race_id
   where p_target like 'stage:%' and s.race_id = p_race and s.n = split_part(p_target, ':', 2)::int
  union all
  select ((r.first_start at time zone r.tz)::date - 7)::timestamp at time zone r.tz, r.first_start
    from giro_races r
   where p_target in ('rose','cyclamen','azzurra','bianca') and r.id = p_race and r.kind = 'stage_race';
$$;

-- Pas de pari avant l'ouverture d'accès de la course
create or replace function public.giro_is_open(p_race text, p_target text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select now() >= w.opens_at and now() < w.closes_at
                     and coalesce((select access_from from giro_races where id = p_race), now()) <= now()
                     from giro_window(p_race, p_target) w), false);
$$;

select id, open_days, access_from from giro_races;

-- ===== grupetto_patch_02.sql =====
-- Grupetto patch 02 : photos cyclo-cross, codes équipes, infos en liste
alter table giro_riders add column if not exists team_code text;

update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Mathieu_van_der_Poel_Paris-Roubaix_2022.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Mathieu_van_der_Poel_Paris-Roubaix_2022.jpg', photo_author='Clémence LN', photo_license='CC BY-SA 4.0', dob='1995-01-19' where race_id='ruddervoorde-2026' and slug='mathieu-van-der-poel';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Michael-vanthourenhout-1390723598.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Michael-vanthourenhout-1390723598.jpg', photo_author='Dimitri Maladry', photo_license='CC BY 3.0', dob='1993-12-10' where race_id='ruddervoorde-2026' and slug='michael-vanthourenhout';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Niels_Vandeputte_06.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Niels_Vandeputte_06.jpg', photo_author='Kuebi = Armin Kübelbeck', photo_license='CC BY-SA 4.0', dob='2000-09-19' where race_id='ruddervoorde-2026' and slug='niels-vandeputte';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/2022_EK_Namur_MU_podium_Verstrynge.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:2022_EK_Namur_MU_podium_Verstrynge.jpg', photo_author='Hoebele', photo_license='CC BY-SA 4.0', dob='2001-03-08' where race_id='ruddervoorde-2026' and slug='witse-meeussen';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Saint-Ghislain_-_Grand_Prix_Pino_Cerami,_22_juillet_2015,_départ_(B006).JPG?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Saint-Ghislain_-_Grand_Prix_Pino_Cerami,_22_juillet_2015,_départ_(B006).JPG', photo_author='Jérémy-Günther-Heinz Jähnick', photo_license='CC BY-SA 3.0', dob='1996-02-11' where race_id='ruddervoorde-2026' and slug='joris-nieuwenhuis';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Joran_wyseure-1667305674.jpeg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Joran_wyseure-1667305674.jpeg', photo_author='Vincent Baert', photo_license='CC BY-SA 4.0', dob='2001-01-09' where race_id='ruddervoorde-2026' and slug='joran-wyseure';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Cyclocross_Troyes_2023_ME_030.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Cyclocross_Troyes_2023_ME_030.jpg', photo_author='Rz98', photo_license='CC BY-SA 4.0', dob='1998-02-18' where race_id='ruddervoorde-2026' and slug='kevin-kuhn';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/WVA_Paris-Roubaix_2022.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:WVA_Paris-Roubaix_2022.jpg', photo_author='Clémence LN', photo_license='CC BY-SA 4.0', dob='1994-09-15' where race_id='ruddervoorde-2026' and slug='wout-van-aert';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Cameron_Mason_Pont-Château_2023.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Cameron_Mason_Pont-Château_2023.jpg', photo_author='MFonzatti', photo_license='CC BY-SA 4.0', dob='2000-08-18' where race_id='ruddervoorde-2026' and slug='cameron-mason';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Toon_Vandebosch_(2021).jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Toon_Vandebosch_(2021).jpg', photo_author='Joost Pauwels', photo_license='CC0', dob='1999-06-19' where race_id='ruddervoorde-2026' and slug='toon-vandebosch';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Cyclocross_Troyes_2023_Podiums_010_(cropped).jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Cyclocross_Troyes_2023_Podiums_010_(cropped).jpg', photo_author='Rz98', photo_license='CC BY-SA 4.0', dob='2003-02-17' where race_id='ruddervoorde-2026' and slug='jente-michels';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/Tongeren_-_Ronde_van_Limburg,_14_juni_2015_(B052).JPG?width=300', photo_page='https://commons.wikimedia.org/wiki/File:Tongeren_-_Ronde_van_Limburg,_14_juni_2015_(B052).JPG', photo_author='Jérémy-Günther-Heinz Jähnick', photo_license='CC BY-SA 3.0', dob='1993-12-17' where race_id='ruddervoorde-2026' and slug='laurens-sweeck';
update giro_riders set photo_url='https://commons.wikimedia.org/wiki/Special:FilePath/2023_Scheldecross_MU23_podium_Emiel_Verstrynge.jpg?width=300', photo_page='https://commons.wikimedia.org/wiki/File:2023_Scheldecross_MU23_podium_Emiel_Verstrynge.jpg', photo_author='Hoebele', photo_license='CC0', dob='2002-02-04' where race_id='ruddervoorde-2026' and slug='emiel-verstrynge';

update giro_riders g set team_code = t.code from (values ('alpecin-premier-tech','APT'),('bahrain-victorious','TBV'),('bardiani-csf-7-saber','BCF'),('decathlon-cma-cgm-team','DCT'),('ef-education-easypost','EFE'),('groupama-fdj-united','GFC'),('lidl-trek','LTK'),('lotto-intermarche','LOI'),('movistar-team','MOV'),('netcompany-ineos-cycling-team','INE'),('nsn-cycling-team','NSN'),('pinarello-q36-5-pro-cycling-team','Q36'),('redbull-bora-hansgrohe','RBH'),('soudal-quick-step','SOQ'),('team-jayco-alula','JAY'),('team-picnic-postnl-raisin','TPP'),('team-polti-visitmalta','PTV'),('team-visma-lease-a-bike','TVL'),('tudor-pro-cycling-team','TUD'),('uae-team-emirates-xrg','UAD'),('unibet-rose-rockets','URR'),('uno-x-mobility','UXM'),('xds-astana-team','XAT')) t(slug, code) where g.race_id='giro-2027' and g.team_slug = t.slug;
update giro_riders set team_code='APT' where race_id='ruddervoorde-2026' and slug='mathieu-van-der-poel';
update giro_riders set team_code='TVL' where race_id='ruddervoorde-2026' and slug='wout-van-aert';

update giro_races set info = E'110e édition, du 8 au 30 mai 2027\n21 étapes, 3 418,9 km, 50 250 m de dénivelé\nDépart de Trieste, arrivée à Rome\n2 contre-la-montre : Sulmona – Campo di Giove (19,6 km) et Monza – Milan (37,3 km)\nCols mythiques : Mortirolo (deux fois), Gavia, Zoncolan' where id='giro-2027';
update giro_races set info = E'Superprestige, manche 5 sur 8\nClasse UCI C1\nOrdre de départ : juniors dames, juniors hommes, élites dames, élites hommes\nHoraire élites hommes estimé (15 h), pas encore officiel' where id='ruddervoorde-2026';

select slug, team_code, photo_url is not null as photo from giro_riders where race_id='ruddervoorde-2026' order by slug;
-- ===== grupetto_patch_03.sql =====
-- Grupetto patch 03 : résultats complets 2025 (top 25) de Ruddervoorde
update giro_races set last_edition = '{"year": 2025, "podium": ["Michael Vanthourenhout", "Joris Nieuwenhuis", "Niels Vandeputte"], "results": [{"pos": 1, "name": "Michael Vanthourenhout", "nat": "BEL", "team": "Pauwels Sauzen - Altez Industriebouw", "time": "1:01:51"}, {"pos": 2, "name": "Joris Nieuwenhuis", "nat": "NED", "team": "Ridley Racing Team", "time": "m.t."}, {"pos": 3, "name": "Niels Vandeputte", "nat": "BEL", "team": "Alpecin - Deceuninck", "time": "+0:02"}, {"pos": 4, "name": "Kevin Kuhn", "nat": "SUI", "team": "Heizomat - Cube", "time": "+0:03"}, {"pos": 5, "name": "Joran Wyseure", "nat": "BEL", "team": "Crelan - Corendon", "time": "+0:04"}, {"pos": 6, "name": "Toon Vandebosch", "nat": "BEL", "team": "Crelan - Corendon", "time": "+0:10"}, {"pos": 7, "name": "Jente Michels", "nat": "BEL", "team": "Alpecin - Deceuninck", "time": "+0:14"}, {"pos": 8, "name": "Laurens Sweeck", "nat": "BEL", "team": "Crelan - Corendon", "time": "+0:17"}, {"pos": 9, "name": "Emiel Verstrynge", "nat": "BEL", "team": "Crelan - Corendon", "time": "m.t."}, {"pos": 10, "name": "Witse Meeussen", "nat": "BEL", "team": "Crelan - Corendon", "time": "+0:20"}, {"pos": 11, "name": "Toon Aerts", "nat": "BEL", "team": "Deschacht - Hens CX Team", "time": "+0:28"}, {"pos": 12, "name": "Pim Ronhaar", "nat": "NED", "team": "Baloise Glowi Lions", "time": "+0:29"}, {"pos": 13, "name": "Gerben Kuypers", "nat": "BEL", "team": "Charles Liégeois Roastery CX", "time": "+0:42"}, {"pos": 14, "name": "Lars van der Haar", "nat": "NED", "team": "Baloise Glowi Lions", "time": "+0:52"}, {"pos": 15, "name": "Victor Van de Putte", "nat": "BEL", "team": "Deschacht - Hens CX Team", "time": "+0:53"}, {"pos": 16, "name": "Guus van den Eijnden", "nat": "NED", "team": "Seven Racing", "time": "+0:55"}, {"pos": 17, "name": "David Haverdings", "nat": "NED", "team": "Baloise Glowi Lions", "time": "+0:56"}, {"pos": 18, "name": "Kay De Bruyckere", "nat": "BEL", "team": "Pauwels Sauzen - Altez Industriebouw", "time": "+0:59"}, {"pos": 19, "name": "Cameron Mason", "nat": "GBR", "team": "Seven Racing", "time": "+1:07"}, {"pos": 20, "name": "Ryan Kamp", "nat": "NED", "team": "", "time": "+1:28"}, {"pos": 21, "name": "Arthur Van den Boer", "nat": "BEL", "team": "Baloise Glowi Lions", "time": "+1:34"}, {"pos": 22, "name": "Yordi Corsus", "nat": "BEL", "team": "Pauwels Sauzen - Altez Industriebouw", "time": "+1:42"}, {"pos": 23, "name": "Wout Janssen", "nat": "BEL", "team": "", "time": "+1:46"}, {"pos": 24, "name": "Viktor Vandenberghe", "nat": "BEL", "team": "Pauwels Sauzen - Altez Industriebouw", "time": "+1:54"}, {"pos": 25, "name": "Sil De Brauwere", "nat": "BEL", "team": "Pauwels Sauzen - Altez Industriebouw", "time": "+1:57"}], "source": "https://cyclocross24.com/fr/race/17552/"}'::jsonb where id='ruddervoorde-2026';
select jsonb_array_length(last_edition->'results') as nb_resultats from giro_races where id='ruddervoorde-2026';

-- Infos pratiques : texte rédigé + lien
alter table giro_races add column if not exists info_url text;
update giro_races set
  info = 'Cinquième des huit manches du Superprestige, Ruddervoorde est une course de classe UCI C1 en Flandre occidentale. Les élites hommes s''élancent en dernier, après les juniors et les élites dames, vers 15 h (horaire encore à confirmer).',
  info_url = 'https://cyclocross24.com/fr/race/ruddervoorde/'
where id = 'ruddervoorde-2026';
update giro_races set
  info = 'La 110e édition part de Trieste le 8 mai et arrive à Rome le 30 mai 2027. Au programme : 21 étapes, 3 418,9 km et 50 250 m de dénivelé, deux contre-la-montre et les grands cols du Mortirolo (deux fois), du Gavia et du Zoncolan.',
  info_url = 'https://www.giroditalia.it/en/the-route/'
where id = 'giro-2027';

-- ===== grupetto_patch_04.sql =====
-- Grupetto patch 04 : équipes des coureurs de cyclo-cross (source : résultats Ruddervoorde 2025, cyclocross24.com/fr/race/17552/)
update giro_riders g set team = t.team from (values
  ('michael-vanthourenhout','Pauwels Sauzen - Altez Industriebouw'),
  ('joris-nieuwenhuis','Ridley Racing Team'),
  ('niels-vandeputte','Alpecin-Premier Tech'),
  ('kevin-kuhn','Heizomat - Cube'),
  ('joran-wyseure','Crelan - Corendon'),
  ('toon-vandebosch','Crelan - Corendon'),
  ('jente-michels','Alpecin-Premier Tech'),
  ('laurens-sweeck','Crelan - Corendon'),
  ('emiel-verstrynge','Crelan - Corendon'),
  ('witse-meeussen','Crelan - Corendon'),
  ('cameron-mason','Seven Racing')
) t(slug, team) where g.race_id = 'ruddervoorde-2026' and g.slug = t.slug;
update giro_riders set team_code = 'APT' where race_id = 'ruddervoorde-2026' and team = 'Alpecin-Premier Tech';
select slug, team, team_code from giro_riders where race_id = 'ruddervoorde-2026' order by slug;

-- ===== grupetto_patch_05.sql =====
-- Grupetto patch 05 : catégories de courses et barème par catégorie
alter table giro_races add column if not exists category text not null default 'one_day'
  check (category in ('grand_tour','stage_race','monument','classic','cx','one_day'));
update giro_races set category = 'grand_tour' where id = 'giro-2027';
update giro_races set category = 'cx' where id = 'ruddervoorde-2026';

-- Barème
--  Grand Tour      : étape 10 · maillot du général 50 · autres maillots 30
--  Course à étapes : étape 5  · général 25
--  Monument        : vainqueur 30
--  Classique WT    : vainqueur 20
--  Cyclo-cross     : vainqueur 20
--  Autre course d'un jour : vainqueur 10
create or replace function public.giro_points2(p_race text, p_target text) returns int language sql stable set search_path = public as $$
  select case
    when c = 'grand_tour' then case when p_target like 'stage:%' then 10 when p_target = 'rose' then 50 else 30 end
    when c = 'stage_race' then case when p_target like 'stage:%' then 5 else 25 end
    when c = 'monument' then 30
    when c in ('classic','cx') then 20
    else 10 end
  from (select category as c from giro_races where id = p_race) r;
$$;
select id, category from giro_races;

-- ===== grupetto_patch_06.sql =====
-- Grupetto patch 06 : colonnes utilisées par les workflows n8n
alter table giro_races add column if not exists startlist_url text;
alter table giro_races add column if not exists results_url text;
alter table giro_races add column if not exists history_key text;   -- mot-clé pour retrouver la course dans l'historique d'un coureur (cyclo-cross)
alter table giro_riders add column if not exists photo_checked boolean not null default false;
alter table giro_riders add column if not exists uci_rank int;
update giro_riders set photo_checked = true where photo_url is not null;

update giro_races set startlist_url = 'https://www.giroditalia.it/en/squadre/',
  results_url = 'https://www.giroditalia.it/en/classifiche/',
  last_edition = '{"year":2026,"podium":["Jonas Vingegaard","Felix Gall","Jai Hindley"]}'
where id = 'giro-2027';
update giro_races set startlist_url = 'https://cyclocross24.com/fr/race/18638/',
  results_url = 'https://cyclocross24.com/fr/race/18638/', history_key = 'Ruddervoorde'
where id = 'ruddervoorde-2026';

-- Notes des coureurs sur route (0-100), utilisées par le scoring des Grands Tours. À ajuster à la main.
create table if not exists giro_rider_ratings (
  slug text primary key, sprint int not null, punch int not null, climb int not null, itt int not null, gc int not null,
  updated_at timestamptz default now()
);
alter table giro_rider_ratings enable row level security;
insert into giro_rider_ratings(slug,sprint,punch,climb,itt,gc) values
('milan-jonathan',97,55,20,60,5),
('groves-kaden',90,65,30,40,5),
('de-lie-arnaud',85,82,35,40,5),
('magnier-paul',90,60,25,45,5),
('groenewegen-dylan',90,40,15,35,3),
('ackermann-pascal',85,45,15,30,3),
('lund-andresen-tobias',82,70,30,40,5),
('aular-sanabria-orluis-alberto',82,70,30,30,5),
('moschetti-matteo',80,45,15,30,3),
('malucelli-matteo',78,40,15,25,3),
('van-uden-casper',82,45,15,35,3),
('zanoncello-enrico',75,45,20,30,3),
('lonardi-giovanni',75,40,15,25,3),
('mihkels-madis',76,55,20,30,3),
('vernon-ethan',78,45,15,45,3),
('stewart-jake',70,65,25,30,3),
('teutenberg-tim-torn',72,45,15,40,3),
('walscheid-maximilian-richard',60,40,15,45,3),
('kubis-lukas',70,50,20,40,3),
('menten-milan',65,45,15,30,3),
('mozzato-luca',70,55,20,30,3),
('blikra-erlend-jordbrekk',74,55,20,30,3),
('penhoet-paul',70,45,15,30,3),
('consonni-simone',65,45,15,40,3),
('planckaert-edward',55,55,20,35,3),
('turner-benjamin',70,65,25,45,5),
('vendrame-andrea',55,78,55,35,5),
('ulissi-diego',45,80,60,40,15),
('bettiol-alberto',45,75,45,70,8),
('scaroni-christian',45,80,62,35,10),
('stuyven-jasper',65,78,30,55,3),
('naesen-oliver',55,72,30,50,3),
('garcia-cortina-ivan',60,75,30,50,3),
('valgren-hundahl-andersen-michael',45,78,45,50,5),
('battistella-samuele',50,72,50,45,8),
('busatto-francesco',50,75,45,35,5),
('aleotti-giovanni',30,65,65,45,25),
('moscon-gianni',40,70,50,65,5),
('cavagna-remi',30,60,40,85,5),
('barguil-warren',30,70,68,40,15),
('rota-lorenzo',40,72,55,35,8),
('ballerini-davide',65,65,20,40,3),
('narvaez-prado-jhonatan-manuel',60,80,50,45,8),
('christen-fabio',45,75,60,40,10),
('christen-jan',45,80,65,55,25),
('segaert-alec',35,60,35,85,5),
('stannard-robert',45,70,40,55,5),
('geens-jonas',30,60,50,35,5),
('vergallito-luca',25,55,68,40,15),
('sobrero-matteo',35,65,55,75,10),
('barthe-cyril',30,60,55,40,5),
('rochas-remy',25,62,68,40,15),
('bax-sjoerd',35,60,55,40,5),
('tonelli-alessandro',35,62,50,35,5),
('maestri-mirco',40,55,45,40,3),
('marcellusi-martin',40,60,45,35,5),
('tarozzi-manuele',40,55,40,35,3),
('bais-mattia',30,55,50,30,3),
('denz-nico',45,65,40,45,3),
('van-gestel-dries',55,65,25,40,3),
('aerts-toon',40,60,30,45,3),
('livyns-arjen',55,65,30,35,3),
('kopecky-tomas',55,65,40,40,5),
('campenaerts-victor',35,60,35,85,5),
('bouwman-koen',30,65,65,40,10),
('plowright-jensen',50,60,30,45,3),
('huens-axel',55,55,25,35,3),
('kench-joshua',40,55,40,55,3),
('larsen-niklas',55,55,25,50,3),
('flynn-sean',55,65,35,45,3),
('warbasse-larry',25,55,60,40,5),
('lienhard-fabian',55,55,25,40,3),
('froidevaux-robin',40,55,40,45,3),
('hoelgaard-markus',55,60,30,40,3),
('dversnes-fredrik',55,60,30,40,3),
('tjotta-martin',35,60,55,40,5),
('silva-coussan-guillermo-thomas',45,55,40,35,3),
('lopez-granizo-harold-martin',25,60,70,50,30),
('cepeda-jefferson-alexander',25,60,70,40,20),
('magli-filippo',55,55,25,35,3),
('paletti-luca',45,60,50,35,8),
('turconi-filippo',40,55,55,40,10),
('tsvetkov-nikita',30,55,55,40,8),
('rojas-naranjo-vicente-rodrigo',30,55,60,40,10),
('ganna-filippo',55,60,30,99,8),
('price-pejtersen-johan',35,55,30,82,3),
('bjerg-mikkel',35,50,35,85,3),
('sheffield-magnus',35,65,45,82,15),
('milesi-lorenzo',35,55,35,82,5),
('oliveira-nelson',25,50,40,78,5),
('mullen-ryan',35,50,25,80,3),
('gee-derek',30,65,72,70,55),
('raccagni-noviero-andrea',35,55,35,78,5),
('scotson-callum',30,50,30,72,3),
('jacobs-johan',35,55,35,70,5),
('swift-connor',50,60,30,55,3),
('van-den-bossche-fabio',40,50,25,70,3),
('donaldson-robert',35,55,45,60,5),
('engelhardt-felix',40,60,45,50,5),
('rafferty-darren',30,55,50,72,10),
('juul-jensen-christopher',30,55,35,65,3),
('bayer-tobias',35,55,35,60,3),
('vingegaard-jonas',30,80,99,92,99),
('yates-adam',25,75,88,70,80),
('hindley-jai',25,72,88,65,82),
('pellizzari-giulio',25,72,90,70,84),
('oconnor-ben',25,72,84,72,80),
('bernal-egan',25,70,86,65,78),
('ciccone-giulio',30,78,85,55,70),
('mas-enric',20,70,86,65,78),
('gall-felix',20,70,86,60,78),
('caruso-damiano',25,65,80,65,72),
('buitrago-santiago',25,72,84,55,68),
('arensman-thymen',20,65,84,75,74),
('kuss-sepp',20,68,88,55,70),
('storer-michael',20,65,82,60,72),
('vine-jay',20,60,85,70,60),
('soler-gimenez-marc',25,70,80,65,55),
('poels-wout',25,72,82,50,55),
('kelderman-wilco',20,62,80,70,62),
('haig-jack',20,60,80,60,62),
('harper-chris',20,58,82,55,60),
('hirt-jan',20,58,80,55,55),
('pinarello-alessandro',25,65,78,50,58),
('piganzoli-davide',20,62,80,60,62),
('zana-filippo',30,72,75,50,45),
('garofoli-gianmarco',30,68,75,45,45),
('van-eetvelt-lennert',35,78,82,55,60),
('rubio-einer',25,68,82,45,58),
('lopez-perez-juan-pedro',25,65,80,55,62),
('de-la-cruz-david',20,58,75,60,55),
('leknessund-andreas',25,65,75,65,55),
('staune-mittet-johannes',25,65,78,60,58),
('eulalio-afonso-oliveira',30,65,78,60,60),
('vlasov-aleksandr',25,70,82,72,70),
('muhlberger-gregor',30,65,72,50,40),
('zukowsky-nickolas',20,60,75,50,45),
('donovan-mark',30,60,70,45,35),
('gonzalez-lopez-david',25,55,72,45,40),
('schultz-nicholas',25,62,72,50,40),
('smith-dion',45,65,55,45,15),
('strong-corbin',50,60,40,55,5),
('leemreize-gijs',25,60,75,45,40),
('van-den-broek-frank',25,62,78,55,50),
('hamilton-christopher',20,55,72,45,35),
('naberman-tim',30,55,60,45,20),
('de-jong-timo',25,58,68,45,30),
('kulset-johannes',25,65,80,55,58),
('holter-adne',25,62,75,55,50),
('loland-sakarias-koller',25,62,75,55,45),
('crescioli-ludovico',25,60,74,40,40),
('pesenti-thomas',25,55,72,40,35),
('sevilla-lopez-diego-pablo',25,55,65,40,25),
('mifsud-andrea',30,50,50,40,10),
('arrieta-lizarraga-igor',25,62,75,55,50),
('morgado-antonio-tomas',45,72,68,60,45),
('lemmen-bart',25,60,72,55,40),
('rex-tim',45,55,30,50,3),
('kielich-timo',55,62,35,45,3),
('barta-william',30,55,65,65,35),
('rondel-mathys',25,62,76,55,55),
('stork-florian',25,58,72,50,35),
('beloki-fernandez-markel',25,60,72,60,45),
('van-der-lee-jardi-christiaan',30,58,65,50,30),
('shaw-james',40,60,50,45,10),
('rolland-brieuc',25,62,74,55,50),
('gudmestad-tord',35,58,55,50,20),
('pedersen-rasmus-sojberg',35,62,62,50,30),
('ghebreigzabhier-amanuel',25,58,70,55,30),
('giddings-joshua',35,55,55,50,20),
('gualdi-simone',25,60,72,50,45),
('rutsch-jonas',45,62,40,50,5),
('miholjevic-fran',30,55,62,60,30),
('paasschens-mathijs',40,58,40,50,5),
('zambanini-edoardo',25,62,72,50,45),
('romo-oliver-javier',25,62,74,55,50),
('svestad-baardseng-embret',30,58,62,55,30),
('hatherly-alan',30,62,60,50,20),
('zwiehoff-ben',25,58,68,45,20),
('van-dijke-mick',50,62,35,55,3),
('bastiaens-ayco',45,60,40,45,5),
('reinders-elmar',40,55,35,45,3),
('de-vries-hartthijs',30,55,55,45,10),
('kopecky-matyas',45,55,35,55,5)
on conflict (slug) do nothing;
select count(*) as notes from giro_rider_ratings;

-- ===== grupetto_patch_07.sql =====
-- Grupetto patch 07 : tables renommées sans le préfixe « giro_ » + coureurs uniques toutes disciplines
--   giro_races → races · giro_stages → stages · giro_riders → entries (participations) · giro_suggestions → suggestions
--   giro_results → results · giro_leagues → leagues · giro_members → league_members · giro_bets → bets
--   giro_rider_ratings → rider_ratings
alter table giro_races rename to races;
alter table giro_stages rename to stages;
alter table giro_riders rename to entries;
alter table giro_suggestions rename to suggestions;
alter table giro_results rename to results;
alter table giro_leagues rename to leagues;
alter table giro_members rename to league_members;
alter table giro_bets rename to bets;
alter table giro_rider_ratings rename to rider_ratings;

-- Fonctions renommées (les règles d'accès suivent automatiquement), puis corps réécrits avec les nouveaux noms
alter function giro_window(text, text) rename to bet_window;
alter function giro_is_open(text, text) rename to bet_is_open;
alter function giro_is_locked(text, text) rename to bet_is_locked;
alter function giro_in_league_with(uuid) rename to in_league_with;
alter function giro_join_league(text, text) rename to join_league;
alter function giro_points2(text, text) rename to points_for;
alter function giro_leaderboard(uuid, text) rename to leaderboard;

create or replace function public.bet_window(p_race text, p_target text)
returns table(opens_at timestamptz, closes_at timestamptz)
language sql stable security definer set search_path = public as $$
  select ((s.date - r.open_days)::timestamp at time zone r.tz), s.start_time
    from stages s join races r on r.id = s.race_id
   where p_target like 'stage:%' and s.race_id = p_race and s.n = split_part(p_target, ':', 2)::int
  union all
  select ((r.first_start at time zone r.tz)::date - 7)::timestamp at time zone r.tz, r.first_start
    from races r
   where p_target in ('rose','cyclamen','azzurra','bianca') and r.id = p_race and r.kind = 'stage_race';
$$;
create or replace function public.bet_is_open(p_race text, p_target text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select now() >= w.opens_at and now() < w.closes_at
                     and coalesce((select access_from from races where id = p_race), now()) <= now()
                     from bet_window(p_race, p_target) w), false);
$$;
create or replace function public.bet_is_locked(p_race text, p_target text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select now() >= closes_at from bet_window(p_race, p_target)), false);
$$;
create or replace function public.in_league_with(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from league_members a join league_members b using (league_id)
                  where a.user_id = auth.uid() and b.user_id = p_user);
$$;
create or replace function public.join_league(p_code text, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from leagues where code = upper(trim(p_code));
  if v is null then raise exception 'Code inconnu'; end if;
  insert into league_members(league_id, user_id, display_name) values (v, auth.uid(), p_name)
  on conflict (league_id, user_id) do update set display_name = excluded.display_name;
  return v;
end $$;
create or replace function public.points_for(p_race text, p_target text) returns int language sql stable set search_path = public as $$
  select case
    when c = 'grand_tour' then case when p_target like 'stage:%' then 10 when p_target = 'rose' then 50 else 30 end
    when c = 'stage_race' then case when p_target like 'stage:%' then 5 else 25 end
    when c = 'monument' then 30
    when c in ('classic','cx') then 20
    else 10 end
  from (select category as c from races where id = p_race) r;
$$;
create or replace function public.leaderboard(p_league uuid, p_race text default null)
returns table(user_id uuid, display_name text, points bigint, good_picks bigint)
language sql stable security definer set search_path = public as $$
  select m.user_id, m.display_name,
         coalesce(sum(points_for(b.race_id, b.target)) filter (where r.rider_slug = b.rider_slug), 0),
         count(*) filter (where r.rider_slug = b.rider_slug)
    from league_members m
    left join bets b on b.user_id = m.user_id and (p_race is null or b.race_id = p_race)
    left join results r on r.race_id = b.race_id and r.target = b.target
   where m.league_id = p_league
     and exists (select 1 from league_members me where me.league_id = p_league and me.user_id = auth.uid())
   group by m.user_id, m.display_name
   order by 3 desc, 4 desc;
$$;

-- La règle « voir ses ligues » contient une sous-requête sur l'ancien nom : on la recrée
drop policy if exists "voir ses ligues" on leagues;
create policy "voir ses ligues" on leagues for select to authenticated
  using (owner = auth.uid() or exists (select 1 from league_members m where m.league_id = id and m.user_id = auth.uid()));

-- Série d'une course (Coupe du monde, Superprestige, X2O…), remplie par le workflow Calendrier
alter table races add column if not exists series_key text;

-- ================= Coureurs uniques (route + cyclo-cross) =================
create extension if not exists unaccent with schema extensions;
create or replace function public.slugify(t text) returns text language sql immutable as $$
  select trim(both '-' from regexp_replace(lower(extensions.unaccent(coalesce(t, ''))), '[^a-z0-9]+', '-', 'g'));
$$;

-- 1. Identifiant unique d'un coureur : « prénom-nom » (ex. mathieu-van-der-poel), quelle que soit la source
alter table entries add column if not exists rider_slug text;
update entries set rider_slug = slugify(first_name || ' ' || regexp_replace(last_name, '\(.*?\)', '', 'g'));

-- 2. Fiche coureur unique
create table if not exists riders (
  slug text primary key,
  first_name text not null, last_name text not null, nat text, dob date,
  photo_url text, photo_page text, photo_author text, photo_license text,
  photo_checked boolean not null default false, uci_rank int,
  disciplines text[] not null default '{}',        -- {road}, {cx} ou {road,cx}
  updated_at timestamptz default now()
);
insert into riders (slug, first_name, last_name, nat, dob, photo_url, photo_page, photo_author, photo_license, photo_checked, uci_rank)
select distinct on (e.rider_slug) e.rider_slug, e.first_name, e.last_name, e.nat, e.dob, e.photo_url, e.photo_page, e.photo_author, e.photo_license, e.photo_checked, e.uci_rank
  from entries e order by e.rider_slug, (e.photo_url is null), e.race_id
on conflict (slug) do nothing;
update riders r set disciplines = d.ds from (
  select e.rider_slug, array_agg(distinct (case when ra.discipline = 'cx' then 'cx' else 'road' end)) ds
    from entries e join races ra on ra.id = e.race_id group by e.rider_slug) d
 where d.rider_slug = r.slug;
alter table riders enable row level security;
create policy "lecture" on riders for select to authenticated using (true);

-- 3. Paris, suggestions et résultats pointent vers le nouvel identifiant
do $$ declare c record; begin
  for c in select conname, conrelid::regclass t from pg_constraint where confrelid = 'entries'::regclass loop
    execute format('alter table %s drop constraint %I', c.t, c.conname);
  end loop;
  for c in select conname from pg_constraint where conrelid = 'entries'::regclass and contype = 'p' loop
    execute format('alter table entries drop constraint %I', c.conname);
  end loop;
end $$;
update suggestions s set rider_slug = e.rider_slug from entries e where e.race_id = s.race_id and e.slug = s.rider_slug;
update results s set rider_slug = e.rider_slug from entries e where e.race_id = s.race_id and e.slug = s.rider_slug;
update bets s set rider_slug = e.rider_slug from entries e where e.race_id = s.race_id and e.slug = s.rider_slug;
update rider_ratings rr set slug = m.rider_slug
  from (select distinct on (slug) slug, rider_slug from entries) m
 where m.slug = rr.slug and not exists (select 1 from rider_ratings x where x.slug = m.rider_slug);

-- 4. entries = participation à une course : équipe, dossard, liste provisoire ou officielle
alter table entries rename column slug to source_slug;
alter table entries add column if not exists provisional boolean not null default false;
alter table entries drop column if exists first_name, drop column if exists last_name, drop column if exists nat, drop column if exists dob,
  drop column if exists photo_url, drop column if exists photo_page, drop column if exists photo_author, drop column if exists photo_license,
  drop column if exists photo_checked, drop column if exists uci_rank, drop column if exists year;
alter table entries alter column rider_slug set not null;
alter table entries add primary key (race_id, rider_slug);
alter table entries add foreign key (rider_slug) references riders(slug) on update cascade;
alter table suggestions add foreign key (race_id, rider_slug) references entries(race_id, rider_slug) on delete cascade on update cascade;
alter table results add foreign key (race_id, rider_slug) references entries(race_id, rider_slug) on update cascade;
alter table bets add foreign key (race_id, rider_slug) references entries(race_id, rider_slug) on update cascade;
alter table suggestions drop column if exists year;
alter table results drop column if exists year;
alter table bets drop column if exists year;
alter table stages drop column if exists year;

-- 5. Disciplines mises à jour automatiquement quand un coureur est inscrit à une course
create or replace function public.add_rider_discipline() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update riders set disciplines = (select array_agg(distinct x) from unnest(disciplines ||
    (select case when discipline = 'cx' then 'cx' else 'road' end from races where id = new.race_id)) x)
  where slug = new.rider_slug;
  return new;
end $$;
drop trigger if exists entries_discipline on entries;
create trigger entries_discipline after insert on entries for each row execute function add_rider_discipline();

-- 6. Liste provisoire : supprime les coureurs provisoires absents de la liste officielle (sauf s'ils ont des paris)
create or replace function public.prune_provisional(p_race text) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from entries e where e.race_id = p_race and e.provisional
    and not exists (select 1 from bets b where b.race_id = e.race_id and b.rider_slug = e.rider_slug);
  get diagnostics n = row_count; return n;
end $$;

select (select count(*) from riders) as coureurs, (select count(*) from entries) as participations,
  (select count(*) from riders where 'road' = any(disciplines) and 'cx' = any(disciplines)) as route_et_cx;
alter table entries alter column team drop not null, alter column team_slug drop not null, alter column source_slug drop not null;

-- Vidéo de l'édition précédente (chaîne YouTube UCI), remplie par le workflow 07
alter table races add column if not exists replay_video_id text;
alter table races add column if not exists replay_video_title text;
alter table races add column if not exists replay_checked_at timestamptz;

-- ===== grupetto_patch_08.sql =====
-- Grupetto patch 08 : date de mise en ligne de la vidéo (sert à afficher la bonne année)
alter table races add column if not exists replay_video_id text;
alter table races add column if not exists replay_video_title text;
alter table races add column if not exists replay_checked_at timestamptz;
alter table races add column if not exists replay_video_date date;

-- ===== grupetto_patch_09.sql =====
-- Grupetto patch 09 : noms de lieu propres pour les cyclo-cross importés par le calendrier
-- (« UCI Antwerpen », « Kermiscross Ardooie »… → « Antwerpen », « Ardooie »), tiré de l'identifiant de la course
with p as (
  select id, initcap(replace(regexp_replace(id, '-\d{4}$', ''), '-', ' ')) as place,
         coalesce(substring(location from '\(([A-Z]{3})\)$'), 'BEL') as nat
    from races
   where discipline = 'cx' and id !~ '(championship|kampioenschap|championnat|worlds)'
)
update races r set history_key = p.place, location = p.place || ' (' || p.nat || ')'
  from p where p.id = r.id;
update stages s set start_city = r.history_key, finish_city = r.history_key
  from races r where r.id = s.race_id and r.discipline = 'cx' and r.history_key is not null;
select id, location, history_key from races where discipline = 'cx' order by first_start;

-- ===== grupetto_patch_10.sql =====
-- Grupetto patch 10 : pays de la course (drapeau) + séries avec leur logo
alter table races add column if not exists country text;          -- code UCI/CIO, ex. BEL, NED
alter table races add column if not exists series_key text;

create table if not exists series (
  key text primary key,
  name text not null,
  logo_url text                                                   -- lien vers l'image du logo (PNG/JPG), à remplir à la main
);
alter table series enable row level security;
drop policy if exists "lecture" on series;
create policy "lecture" on series for select to authenticated using (true);
insert into series(key, name) values
  ('cdm', 'Coupe du monde UCI'), ('superprestige', 'Superprestige'), ('x2o', 'X2O Trofee'), ('exact', 'Exact Cross')
on conflict (key) do nothing;
select * from series;

-- ===== grupetto_patch_11.sql =====
-- Grupetto patch 11 : classement complet (top 25) de l'édition courante, rempli par le workflow 05 après la course
alter table races add column if not exists results_top jsonb;
alter table races add column if not exists results_year int;

-- ===== grupetto_patch_12.sql =====
-- Grupetto patch 12 : horaires de toutes les catégories + liste provisoire (top 40 UCI) remplacée par l'officielle
alter table races add column if not exists schedule jsonb;        -- [{ "label": "Élites hommes", "time": "15:10" }, …]
alter table entries add column if not exists provisional boolean not null default false;

drop function if exists public.prune_provisional(text);
create or replace function public.prune_provisional(p_race text, p_official boolean default true)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not p_official then return 0; end if;                       -- liste encore provisoire : on ne retire rien
  delete from entries e where e.race_id = p_race and e.provisional
    and not exists (select 1 from bets b where b.race_id = e.race_id and b.rider_slug = e.rider_slug);
  get diagnostics n = row_count; return n;
end $$;
revoke execute on function public.prune_provisional(text, boolean) from public, anon, authenticated;

-- Les 13 coureurs de Ruddervoorde avaient été ajoutés à la main : ils deviennent provisoires (complétés par le top 40 UCI)
update entries set provisional = true where race_id = 'ruddervoorde-2026';

-- ===== grupetto_patch_13.sql =====
-- Grupetto patch 13 : Ruddervoorde passe en automatique comme les autres courses
-- (texte « Infos pratiques » généré par l'app, résultats de l'an dernier remplis par le workflow 08)
update races set info = null, last_edition = null where id = 'ruddervoorde-2026';

-- ===== grupetto_patch_14.sql =====
-- Grupetto patch 14 : renommer sa ligue depuis l'app (réservé au créateur de la ligue)
create or replace function public.rename_league(p_league uuid, p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare n text := left(trim(p_name), 40);
begin
  if n is null or n = '' then raise exception 'Nom vide'; end if;
  if not exists (select 1 from leagues where id = p_league and owner = auth.uid()) then
    raise exception 'Seul le créateur de la ligue peut la renommer';
  end if;
  update leagues set name = n where id = p_league;
  return n;
end $$;
revoke execute on function public.rename_league(uuid, text) from public, anon;
grant execute on function public.rename_league(uuid, text) to authenticated;

-- ===== grupetto_patch_15.sql =====
-- Grupetto patch 15 : forme récente, météo, 5 derniers vainqueurs, terrain, points selon la rareté du choix

-- 1. Colonnes remplies par les workflows
alter table riders add column if not exists recent_form jsonb;        -- 5 derniers résultats élite : [{pos, date, race, cls}]
alter table races  add column if not exists lat double precision;
alter table races  add column if not exists lon double precision;
alter table races  add column if not exists weather jsonb;            -- prévision du jour de course (Open-Meteo)
alter table races  add column if not exists past_winners jsonb;       -- [{year, name, nat}] des 5 dernières éditions
alter table races  add column if not exists terrain text[];           -- sable, boue, planches, escaliers, pentu, technique, rapide, nuit, plage

-- Mise à jour groupée de la forme (appelée par le workflow 04 avec la clé serveur)
create or replace function public.set_recent_forms(p jsonb) returns int language sql security definer set search_path = public as $$
  with u as (update riders r set recent_form = x.form from jsonb_to_recordset(p) as x(slug text, form jsonb) where r.slug = x.slug returning 1)
  select count(*)::int from u;
$$;
revoke execute on function public.set_recent_forms(jsonb) from public, anon, authenticated;

-- 2. Points selon la rareté : points = base × (2 − part de la ligue qui a choisi ce coureur), arrondi
--    ex. 20 pts de base, 4 joueurs sur 5 ont pris le vainqueur → 20 × (2 − 0,8) = 24 ; 1 sur 5 → 36
create or replace function public.league_bet_points(p_league uuid)
returns table(user_id uuid, race_id text, target text, rider_slug text, share numeric, points int)
language sql stable security definer set search_path = public as $$
  with lb as (
    select b.* from bets b join league_members m on m.user_id = b.user_id and m.league_id = p_league
     where bet_is_locked(b.race_id, b.target) or b.user_id = auth.uid()
  ), c as (
    select lb.*, count(*) over (partition by lb.race_id, lb.target, lb.rider_slug)::numeric
               / count(*) over (partition by lb.race_id, lb.target) as share
      from lb
  )
  select c.user_id, c.race_id, c.target, c.rider_slug, round(c.share, 2),
         case when r.rider_slug = c.rider_slug then round(points_for(c.race_id, c.target) * (2 - c.share))::int else 0 end
    from c left join results r on r.race_id = c.race_id and r.target = c.target
   where exists (select 1 from league_members me where me.league_id = p_league and me.user_id = auth.uid());
$$;

create or replace function public.leaderboard(p_league uuid, p_race text default null)
returns table(user_id uuid, display_name text, points bigint, good_picks bigint)
language sql stable security definer set search_path = public as $$
  select m.user_id, m.display_name,
         coalesce(sum(p.points), 0)::bigint,
         count(*) filter (where p.points > 0)
    from league_members m
    left join league_bet_points(p_league) p on p.user_id = m.user_id and (p_race is null or p.race_id = p_race)
   where m.league_id = p_league
     and exists (select 1 from league_members me where me.league_id = p_league and me.user_id = auth.uid())
   group by m.user_id, m.display_name
   order by 3 desc, 4 desc;
$$;

-- 3. Terrain : première saisie (à vérifier / corriger à la main dans la table races, colonne terrain)
update races r set terrain = t.tags from (values
  ('dendermonde',  array['boue','technique']),
  ('ardooie',      array['rapide','planches']),
  ('meulebeke',    array['boue','rapide']),
  ('overijse',     array['pentu','boue','technique']),
  ('oudenaarde',   array['pentu','boue','escaliers']),
  ('middelkerke',  array['sable','plage','rapide']),
  ('niel',         array['rapide','planches']),
  ('merksplas',    array['sable','technique']),
  ('hamme',        array['boue','technique']),
  ('lokeren',      array['rapide','boue']),
  ('beringen',     array['pentu','escaliers','technique']),
  ('ostrava',      array['rapide','technique']),
  ('tabor',        array['pentu','technique']),
  ('ruddervoorde', array['rapide','boue','planches']),
  ('glasgow',      array['boue','pentu']),
  ('mol',          array['sable','rapide']),
  ('antwerpen',    array['sable','escaliers','rapide']),
  ('koksijde',     array['sable','plage','technique']),
  ('hofstade',     array['sable','plage']),
  ('loenhout',     array['boue','rapide']),
  ('heusden-zolder', array['pentu','escaliers','rapide']),
  ('gavere',       array['pentu','boue','technique']),
  ('namur',        array['pentu','boue','technique']),
  ('besancon',     array['pentu','technique']),
  ('diegem',       array['nuit','rapide','planches']),
  ('baal',         array['boue','technique']),
  ('gullegem',     array['boue','rapide']),
  ('zonhoven',     array['sable','pentu']),
  ('belgium-national-championships', array['boue','technique']),
  ('otegem',       array['boue','rapide']),
  ('benidorm',     array['sable','rapide','plage']),
  ('hoogerheide',  array['pentu','sable','planches']),
  ('world-championships', array['sable','plage','technique']),
  ('maldegem',     array['boue','rapide']),
  ('lille',        array['boue','technique']),
  ('sint-niklaas', array['rapide','planches']),
  ('brussels',     array['pentu','technique']),
  ('oostmalle',    array['rapide','boue'])
) as t(slug, tags)
where r.discipline = 'cx' and regexp_replace(r.id, '-\d{4}$', '') = t.slug;
select id, terrain from races where discipline = 'cx' order by first_start;

-- ===== grupetto_patch_16.sql =====
-- Grupetto patch 16 : mail de rappel 1 h avant le départ d'un cyclo-cross
alter table races add column if not exists reminder_sent_at timestamptz;
alter table league_members add column if not exists email_reminders boolean not null default true;   -- désinscription possible

-- Destinataires d'un rappel : tous les membres d'une ligue (une ligne par personne), avec leur prono s'il existe.
-- Réservé à la clé serveur (workflow n8n) : les e-mails ne sortent jamais vers l'app.
create or replace function public.reminder_recipients(p_race text)
returns table(user_id uuid, email text, display_name text, pick text)
language sql stable security definer set search_path = public, auth as $$
  select distinct on (u.id) u.id, u.email::text, m.display_name,
         (select r.first_name || ' ' || r.last_name from bets b join riders r on r.slug = b.rider_slug
           where b.user_id = u.id and b.race_id = p_race and b.target = 'stage:1')
    from league_members m join auth.users u on u.id = m.user_id
   where m.email_reminders and u.email is not null
   order by u.id;
$$;
revoke execute on function public.reminder_recipients(text) from public, anon, authenticated;

-- ===== PATCH 17 · Messages de contact (bouton « Contact » de l'app) =====
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid(),
  name text not null check (char_length(name) between 1 and 80),
  email text not null check (char_length(email) between 3 and 200 and email like '%@%'),
  message text not null check (char_length(message) between 1 and 4000),
  sent_at timestamptz
);
alter table public.contact_messages enable row level security;
drop policy if exists contact_insert on public.contact_messages;
create policy contact_insert on public.contact_messages for insert to anon, authenticated with check (sent_at is null);
grant insert (name, email, message) on public.contact_messages to anon, authenticated;

-- ===== PATCH 18 · Points aussi pour le podium et le top 10 (cyclo-cross) =====
-- Vainqueur ×1 · 2e-3e ×0,5 · 4e-10e ×0,2 · au-delà 0 ; puis bonus rareté × (2 − part de la ligue sur le même coureur)
-- La place vient de races.results_top (top 25 écrit par le workflow 05) : par identifiant source, sinon par nom.
drop function if exists public.league_bet_points(uuid);
create function public.league_bet_points(p_league uuid)
returns table(user_id uuid, race_id text, target text, rider_slug text, share numeric, place int, points int)
language sql stable security definer set search_path = public as $$
  with lb as (
    select b.* from bets b join league_members m on m.user_id = b.user_id and m.league_id = p_league
     where bet_is_locked(b.race_id, b.target) or b.user_id = auth.uid()
  ), c as (
    select lb.*, count(*) over (partition by lb.race_id, lb.target, lb.rider_slug)::numeric
               / count(*) over (partition by lb.race_id, lb.target) as share
      from lb
  ), p as (
    select c.*,
      case when r.rider_slug = c.rider_slug then 1
           when c.target like 'stage:%' then (
             select (e->>'pos')::int
               from races ra cross join lateral jsonb_array_elements(coalesce(ra.results_top, '[]'::jsonb)) e
               left join entries en on en.race_id = ra.id and en.rider_slug = c.rider_slug
               left join riders rd on rd.slug = c.rider_slug
              where ra.id = c.race_id and ra.discipline = 'cx'
                and ( e->>'src' in (c.rider_slug, en.source_slug)
                   or translate(lower(e->>'name'), 'àâäáãåéèêëíìîïóòôöõúùûüçñ', 'aaaaaaeeeeiiiiooooouuuucn')
                    = translate(lower(rd.first_name || ' ' || rd.last_name), 'àâäáãåéèêëíìîïóòôöõúùûüçñ', 'aaaaaaeeeeiiiiooooouuuucn') )
              order by (e->>'pos')::int limit 1)
      end as place
      from c left join results r on r.race_id = c.race_id and r.target = c.target
  )
  select p.user_id, p.race_id, p.target, p.rider_slug, round(p.share, 2), p.place,
         round(points_for(p.race_id, p.target)
               * case when p.place = 1 then 1 when p.place between 2 and 3 then 0.5 when p.place between 4 and 10 then 0.2 else 0 end
               * (2 - p.share))::int
    from p
   where exists (select 1 from league_members me where me.league_id = p_league and me.user_id = auth.uid());
$$;
revoke all on function public.league_bet_points(uuid) from public, anon;
grant execute on function public.league_bet_points(uuid) to authenticated;

-- ===== PATCH 19 · Mail à chaque nouvel utilisateur (workflow n8n 12) =====
create table if not exists public.signup_notifications (user_id uuid primary key, notified_at timestamptz not null default now());
alter table public.signup_notifications enable row level security;   -- aucune policy : réservé à la clé secrète (n8n)
-- les comptes déjà existants ne déclenchent pas de mail
insert into public.signup_notifications (user_id) select id from auth.users on conflict do nothing;

-- Comptes créés il y a plus de 5 min et pas encore signalés (le délai laisse le temps de choisir pseudo et ligue)
create or replace function public.pending_signups()
returns table(user_id uuid, email text, created_at timestamptz, display_name text, league text, total bigint)
language sql stable security definer set search_path = public as $$
  select u.id, u.email::text, u.created_at, m.display_name, l.name, (select count(*) from auth.users)
    from auth.users u
    left join lateral (select lm.display_name, lm.league_id from league_members lm where lm.user_id = u.id limit 1) m on true
    left join leagues l on l.id = m.league_id
   where u.created_at < now() - interval '5 minutes'
     and not exists (select 1 from signup_notifications s where s.user_id = u.id)
   order by u.created_at;
$$;
revoke all on function public.pending_signups() from public, anon, authenticated;

-- ===== PATCH 20 · Mail récap après chaque cyclo-cross (workflow n8n 13) =====
alter table public.races add column if not exists recap_sent_at timestamptz;
-- les courses déjà terminées ne déclenchent pas de récap
update public.races set recap_sent_at = now() where results_top is not null and recap_sent_at is null;

-- Points de toute une ligue, sans filtre de connexion (réservé à la clé secrète : n8n)
create or replace function public.league_points_internal(p_league uuid)
returns table(user_id uuid, race_id text, target text, rider_slug text, share numeric, place int, points int)
language sql stable security definer set search_path = public as $$
  with lb as (
    select b.* from bets b join league_members m on m.user_id = b.user_id and m.league_id = p_league
  ), c as (
    select lb.*, count(*) over (partition by lb.race_id, lb.target, lb.rider_slug)::numeric
               / count(*) over (partition by lb.race_id, lb.target) as share
      from lb
  ), p as (
    select c.*,
      case when r.rider_slug = c.rider_slug then 1
           when c.target like 'stage:%' then (
             select (e->>'pos')::int
               from races ra cross join lateral jsonb_array_elements(coalesce(ra.results_top, '[]'::jsonb)) e
               left join entries en on en.race_id = ra.id and en.rider_slug = c.rider_slug
               left join riders rd on rd.slug = c.rider_slug
              where ra.id = c.race_id and ra.discipline = 'cx'
                and ( e->>'src' in (c.rider_slug, en.source_slug)
                   or translate(lower(e->>'name'), 'àâäáãåéèêëíìîïóòôöõúùûüçñ', 'aaaaaaeeeeiiiiooooouuuucn')
                    = translate(lower(rd.first_name || ' ' || rd.last_name), 'àâäáãåéèêëíìîïóòôöõúùûüçñ', 'aaaaaaeeeeiiiiooooouuuucn') )
              order by (e->>'pos')::int limit 1)
      end as place
      from c left join results r on r.race_id = c.race_id and r.target = c.target
  )
  select p.user_id, p.race_id, p.target, p.rider_slug, round(p.share, 2), p.place,
         round(points_for(p.race_id, p.target)
               * case when p.place = 1 then 1 when p.place between 2 and 3 then 0.5 when p.place between 4 and 10 then 0.2 else 0 end
               * (2 - p.share))::int
    from p;
$$;
revoke all on function public.league_points_internal(uuid) from public, anon, authenticated;

-- Une ligne par membre à prévenir : son prono, sa place, ses points, et le classement de sa ligue
create or replace function public.race_recap(p_race text)
returns table(user_id uuid, email text, display_name text, league_name text, pick text, place int, race_points int, rank int, total int, standings jsonb)
language sql stable security definer set search_path = public as $$
  with lg as (
    select distinct m.league_id from bets b join league_members m on m.user_id = b.user_id
     where b.race_id = p_race and b.target like 'stage:%'
  ), pts as (
    select lg.league_id, p.* from lg cross join lateral league_points_internal(lg.league_id) p
  ), tot as (
    select league_id, user_id, sum(points)::int as total from pts group by 1, 2
  ), mem as (
    select m.league_id, m.user_id, m.display_name, m.email_reminders, coalesce(t.total, 0) as total,
           rank() over (partition by m.league_id order by coalesce(t.total, 0) desc)::int as rk,
           coalesce((select sum(p.points) from pts p where p.league_id = m.league_id and p.user_id = m.user_id and p.race_id = p_race), 0)::int as rp
      from league_members m join lg on lg.league_id = m.league_id
      left join tot t on t.league_id = m.league_id and t.user_id = m.user_id
  )
  select me.user_id, u.email::text, me.display_name, l.name,
         (select coalesce(nullif(trim(coalesce(r.first_name, '') || ' ' || coalesce(r.last_name, '')), ''), b.rider_slug)
            from bets b left join riders r on r.slug = b.rider_slug
           where b.user_id = me.user_id and b.race_id = p_race and b.target like 'stage:%' limit 1),
         (select p.place from pts p where p.league_id = me.league_id and p.user_id = me.user_id and p.race_id = p_race limit 1),
         me.rp, me.rk, me.total,
         (select jsonb_agg(jsonb_build_object('name', x.display_name, 'total', x.total, 'rank', x.rk, 'race', x.rp) order by x.rk, x.display_name)
            from mem x where x.league_id = me.league_id)
    from mem me join auth.users u on u.id = me.user_id join leagues l on l.id = me.league_id
   where me.email_reminders is not false;
$$;
revoke all on function public.race_recap(text) from public, anon, authenticated;
