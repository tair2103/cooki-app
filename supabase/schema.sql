-- Database schema for cooki (Supabase / Postgres).
-- Run once in the SQL editor of a new Supabase project, then add the emails
-- that may register, in lower case:
--   insert into public.allowed_emails (email) values ('someone@example.com');

-- ------------------------------------------------------------
-- Tables
-- ------------------------------------------------------------

create table public.ai_reservations (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  day date not null,
  kind text not null,
  created_at timestamp with time zone default now() not null,
  refunded boolean default false not null
);

create table public.ai_usage (
  user_id uuid not null,
  day date not null,
  kind text not null,
  count integer default 0 not null,
  refunds integer default 0 not null
);

create table public.allowed_emails (
  email text not null,
  note text,
  created_at timestamp with time zone default now() not null
);

create table public.pantry_items (
  id uuid default gen_random_uuid() not null,
  created_at timestamp with time zone default now() not null,
  item_name text not null,
  quantity text,
  user_id uuid default auth.uid() not null,
  location text,
  space_id uuid
);

create table public.recipe_folders (
  id uuid default gen_random_uuid() not null,
  created_at timestamp with time zone default now() not null,
  name text not null,
  user_id uuid default auth.uid() not null,
  space_id uuid
);

create table public.recipes (
  id uuid default gen_random_uuid() not null,
  created_at timestamp with time zone default now() not null,
  title text not null,
  meal_type text,
  difficulty text,
  prep_minutes integer,
  ingredients jsonb default '[]'::jsonb not null,
  steps jsonb default '[]'::jsonb not null,
  user_id uuid default auth.uid() not null,
  dish_type text,
  meal_time text,
  cuisine text,
  folder_id uuid,
  source_url text,
  space_id uuid
);

create table public.shopping_items (
  id uuid default gen_random_uuid() not null,
  created_at timestamp with time zone default now() not null,
  name text not null,
  amount text,
  category text default 'אחר'::text not null,
  is_checked boolean default false not null,
  recipe_title text,
  user_id uuid default auth.uid() not null,
  space_id uuid
);

create table public.space_invites (
  id uuid default gen_random_uuid() not null,
  space_id uuid not null,
  email text not null,
  invited_by uuid default auth.uid() not null,
  created_at timestamp with time zone default now() not null
);

create table public.space_members (
  space_id uuid not null,
  user_id uuid not null,
  role text default 'member'::text not null,
  joined_at timestamp with time zone default now() not null
);

create table public.spaces (
  id uuid default gen_random_uuid() not null,
  name text not null,
  created_by uuid default auth.uid() not null,
  created_at timestamp with time zone default now() not null
);

create table public.user_consents (
  user_id uuid default auth.uid() not null,
  terms_version text not null,
  accepted_at timestamp with time zone default now() not null
);

create table public.user_settings (
  user_id uuid default auth.uid() not null,
  basics jsonb,
  updated_at timestamp with time zone default now() not null,
  ui jsonb
);

-- ------------------------------------------------------------
-- Constraints
-- ------------------------------------------------------------

alter table public.ai_reservations add constraint ai_reservations_pkey PRIMARY KEY (id);

alter table public.ai_usage add constraint ai_usage_pkey PRIMARY KEY (user_id, day, kind);

alter table public.ai_usage add constraint ai_usage_count_check CHECK ((count >= 0));

alter table public.ai_usage add constraint ai_usage_kind_check CHECK ((kind = ANY (ARRAY['ai'::text, 'video'::text, 'categorize'::text])));

alter table public.allowed_emails add constraint allowed_emails_pkey PRIMARY KEY (email);

alter table public.allowed_emails add constraint allowed_emails_email_check CHECK ((email = lower(email)));

alter table public.pantry_items add constraint pantry_items_pkey PRIMARY KEY (id);

alter table public.pantry_items add constraint pantry_items_limits CHECK (((char_length(item_name) <= 80) AND ((quantity IS NULL) OR (char_length(quantity) <= 40)) AND ((location IS NULL) OR (char_length(location) <= 40))));

alter table public.recipe_folders add constraint recipe_folders_pkey PRIMARY KEY (id);

alter table public.recipe_folders add constraint recipe_folders_limits CHECK ((char_length(name) <= 40));

alter table public.recipes add constraint recipes_pkey PRIMARY KEY (id);

alter table public.recipes add constraint recipes_limits CHECK (((char_length(title) <= 120) AND ((cuisine IS NULL) OR (char_length(cuisine) <= 40)) AND ((dish_type IS NULL) OR (char_length(dish_type) <= 20)) AND ((meal_time IS NULL) OR (char_length(meal_time) <= 20)) AND ((difficulty IS NULL) OR (char_length(difficulty) <= 20)) AND ((source_url IS NULL) OR (char_length(source_url) <= 2000)) AND ((prep_minutes IS NULL) OR ((prep_minutes >= 0) AND (prep_minutes <= 1440))) AND ((ingredients IS NULL) OR ((jsonb_typeof(ingredients) = 'array'::text) AND (jsonb_array_length(ingredients) <= 80) AND (pg_column_size(ingredients) < 30000))) AND ((steps IS NULL) OR ((jsonb_typeof(steps) = 'array'::text) AND (jsonb_array_length(steps) <= 60) AND (pg_column_size(steps) < 30000)))));

alter table public.shopping_items add constraint shopping_items_pkey PRIMARY KEY (id);

alter table public.shopping_items add constraint shopping_items_limits CHECK (((char_length(name) <= 80) AND ((amount IS NULL) OR (char_length(amount) <= 40)) AND ((category IS NULL) OR (char_length(category) <= 40)) AND ((recipe_title IS NULL) OR (char_length(recipe_title) <= 500))));

alter table public.space_invites add constraint space_invites_pkey PRIMARY KEY (id);

alter table public.space_invites add constraint space_invites_email_check CHECK (((email = lower(email)) AND (char_length(email) <= 254)));

alter table public.space_invites add constraint space_invites_space_id_email_key UNIQUE (space_id, email);

alter table public.space_members add constraint space_members_pkey PRIMARY KEY (space_id, user_id);

alter table public.space_members add constraint space_members_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'member'::text])));

alter table public.spaces add constraint spaces_pkey PRIMARY KEY (id);

alter table public.spaces add constraint spaces_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 40)));

alter table public.user_consents add constraint user_consents_pkey PRIMARY KEY (user_id, terms_version);

alter table public.user_settings add constraint user_settings_pkey PRIMARY KEY (user_id);

alter table public.user_settings add constraint user_settings_basics_check CHECK (((basics IS NULL) OR ((jsonb_typeof(basics) = 'array'::text) AND (jsonb_array_length(basics) <= 60) AND (pg_column_size(basics) < 8000))));

alter table public.user_settings add constraint user_settings_ui_check CHECK (((ui IS NULL) OR ((jsonb_typeof(ui) = 'object'::text) AND (pg_column_size(ui) < 16000))));

alter table public.ai_reservations add constraint ai_reservations_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.ai_usage add constraint ai_usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.pantry_items add constraint pantry_items_space_id_fkey FOREIGN KEY (space_id) REFERENCES spaces(id) ON DELETE CASCADE;

alter table public.recipe_folders add constraint recipe_folders_space_id_fkey FOREIGN KEY (space_id) REFERENCES spaces(id) ON DELETE CASCADE;

alter table public.recipes add constraint recipes_folder_id_fkey FOREIGN KEY (folder_id) REFERENCES recipe_folders(id) ON DELETE SET NULL;

alter table public.recipes add constraint recipes_space_id_fkey FOREIGN KEY (space_id) REFERENCES spaces(id) ON DELETE CASCADE;

alter table public.shopping_items add constraint shopping_items_space_id_fkey FOREIGN KEY (space_id) REFERENCES spaces(id) ON DELETE CASCADE;

alter table public.space_invites add constraint space_invites_space_id_fkey FOREIGN KEY (space_id) REFERENCES spaces(id) ON DELETE CASCADE;

alter table public.space_members add constraint space_members_space_id_fkey FOREIGN KEY (space_id) REFERENCES spaces(id) ON DELETE CASCADE;

alter table public.space_members add constraint space_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.user_consents add constraint user_consents_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.user_settings add constraint user_settings_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- ------------------------------------------------------------
-- Indexes
-- ------------------------------------------------------------

CREATE INDEX ai_reservations_day_idx ON public.ai_reservations USING btree (day);

CREATE INDEX pantry_items_space_idx ON public.pantry_items USING btree (space_id);

CREATE INDEX recipe_folders_space_idx ON public.recipe_folders USING btree (space_id);

CREATE INDEX recipes_space_idx ON public.recipes USING btree (space_id);

CREATE INDEX shopping_items_space_idx ON public.shopping_items USING btree (space_id);

CREATE INDEX space_members_user_idx ON public.space_members USING btree (user_id);

-- ------------------------------------------------------------
-- Functions
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.accept_space_invite(p_invite uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  inv record;
begin
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'not_signed_in'); end if;
  select * into inv from public.space_invites where id = p_invite and email = public.my_email();
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if (select count(*) from public.space_members where space_id = inv.space_id) >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'space_full');
  end if;
  if (select count(*) from public.space_members where user_id = uid) >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'too_many_spaces');
  end if;
  insert into public.space_members (space_id, user_id, role) values (inv.space_id, uid, 'member') on conflict do nothing;
  delete from public.space_invites where id = inv.id;
  return jsonb_build_object('ok', true, 'space_id', inv.space_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.cleanup_deleted_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  s record;
  heir uuid;
begin
  delete from public.pantry_items   where user_id = old.id and space_id is null;
  delete from public.recipes        where user_id = old.id and space_id is null;
  delete from public.shopping_items where user_id = old.id and space_id is null;
  delete from public.recipe_folders where user_id = old.id and space_id is null;

  for s in select space_id from public.space_members where user_id = old.id and role = 'owner' loop
    select user_id into heir from public.space_members
      where space_id = s.space_id and user_id <> old.id order by joined_at limit 1;
    if heir is null then
      delete from public.spaces where id = s.space_id;
    else
      update public.space_members set role = 'owner' where space_id = s.space_id and user_id = heir;
    end if;
  end loop;

  delete from public.space_invites where email = lower(coalesce(old.email, ''));
  return old;
end;
$function$;

CREATE OR REPLACE FUNCTION public.consume_ai_quota(p_kind text, p_user_limit integer, p_global_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'Asia/Jerusalem')::date;
  user_count int;
  global_count int;
  rid uuid;
begin
  if uid is null then
    return jsonb_build_object('allowed', false, 'reason', 'not_signed_in');
  end if;
  if p_kind not in ('ai', 'video', 'categorize') or p_user_limit < 0 or p_global_limit < 0 then
    raise exception 'bad arguments';
  end if;

  -- ניקוי שריונות ישנים
  delete from public.ai_reservations where day < today - 2;

  insert into public.ai_usage (user_id, day, kind, count)
  values (uid, today, p_kind, 0)
  on conflict do nothing;

  select count into user_count
  from public.ai_usage
  where user_id = uid and day = today and kind = p_kind
  for update;

  if user_count >= p_user_limit then
    return jsonb_build_object('allowed', false, 'reason', 'user_limit', 'used', user_count, 'limit', p_user_limit);
  end if;

  select coalesce(sum(count), 0) into global_count
  from public.ai_usage
  where day = today and kind = p_kind;

  if global_count >= p_global_limit then
    return jsonb_build_object('allowed', false, 'reason', 'global_limit');
  end if;

  update public.ai_usage
  set count = count + 1
  where user_id = uid and day = today and kind = p_kind;

  insert into public.ai_reservations (user_id, day, kind)
  values (uid, today, p_kind)
  returning id into rid;

  return jsonb_build_object('allowed', true, 'used', user_count + 1, 'limit', p_user_limit, 'reservation', rid);
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_space(p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  clean text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  sid uuid;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if char_length(clean) < 1 or char_length(clean) > 40 then raise exception 'bad_name'; end if;
  if (select count(*) from public.space_members where user_id = uid and role = 'owner') >= 5 then raise exception 'too_many_owned'; end if;
  if (select count(*) from public.space_members where user_id = uid) >= 10 then raise exception 'too_many_spaces'; end if;
  insert into public.spaces (name, created_by) values (clean, uid) returning id into sid;
  insert into public.space_members (space_id, user_id, role) values (sid, uid, 'owner');
  return sid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_my_account()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  delete from auth.users where id = uid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_allowed_email()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.email is null
     or not exists (select 1 from public.allowed_emails where email = lower(new.email)) then
    raise exception 'signup_not_allowed';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_row_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  n int;
begin
  if new.space_id is null then
    execute format('select count(*) from public.%I where user_id = $1 and space_id is null', tg_table_name) into n using new.user_id;
  else
    execute format('select count(*) from public.%I where space_id = $1', tg_table_name) into n using new.space_id;
  end if;
  if n >= tg_argv[0]::int then
    raise exception 'row_limit_exceeded' using errcode = 'check_violation';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.freeze_owner_columns()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.user_id := old.user_id;
  new.space_id := old.space_id;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.invite_to_space(p_space uuid, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  e text := lower(btrim(coalesce(p_email, '')));
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'reason', 'not_signed_in'); end if;
  if not public.is_space_member(p_space) then return jsonb_build_object('ok', false, 'reason', 'not_member'); end if;
  if e !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or char_length(e) > 254 then
    return jsonb_build_object('ok', false, 'reason', 'bad_email');
  end if;
  if e = public.my_email() then return jsonb_build_object('ok', false, 'reason', 'self'); end if;
  if exists (select 1 from auth.users u join public.space_members m on m.user_id = u.id
             where lower(u.email) = e and m.space_id = p_space) then
    return jsonb_build_object('ok', false, 'reason', 'already_member');
  end if;
  if (select count(*) from public.space_invites where space_id = p_space) >= 20 then
    return jsonb_build_object('ok', false, 'reason', 'too_many_invites');
  end if;
  insert into public.space_invites (space_id, email) values (p_space, e) on conflict do nothing;
  return jsonb_build_object('ok', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.is_space_member(p_space uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.space_members where space_id = p_space and user_id = auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.is_space_owner(p_space uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.space_members where space_id = p_space and user_id = auth.uid() and role = 'owner');
$function$;

CREATE OR REPLACE FUNCTION public.leave_space(p_space uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  my_role text;
  others int;
begin
  select role into my_role from public.space_members where space_id = p_space and user_id = uid;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_member'); end if;
  select count(*) into others from public.space_members where space_id = p_space and user_id <> uid;
  if my_role = 'owner' and others > 0 then
    return jsonb_build_object('ok', false, 'reason', 'owner_must_transfer');
  end if;
  if others = 0 then
    delete from public.spaces where id = p_space; -- אחרונה במרחב: המרחב ותוכנו נמחקים
  else
    delete from public.space_members where space_id = p_space and user_id = uid;
  end if;
  return jsonb_build_object('ok', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.my_email()
 RETURNS text
 LANGUAGE sql
 STABLE
AS $function$
  select lower(coalesce(auth.jwt() ->> 'email', ''));
$function$;

CREATE OR REPLACE FUNCTION public.my_pending_invites()
 RETURNS TABLE(invite_id uuid, space_id uuid, space_name text, invited_by_email text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select i.id, i.space_id, s.name, u.email::text, i.created_at
  from public.space_invites i
  join public.spaces s on s.id = i.space_id
  left join auth.users u on u.id = i.invited_by
  where i.email = public.my_email()
  order by i.created_at desc;
$function$;

CREATE OR REPLACE FUNCTION public.refund_ai_quota(p_reservation uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  r record;
begin
  if uid is null then
    return false;
  end if;

  -- שריון שייך לי, עדיין לא הוחזר, ונוצר בטווח של 15 הדקות האחרונות
  update public.ai_reservations
  set refunded = true
  where id = p_reservation
    and user_id = uid
    and refunded = false
    and created_at > now() - interval '15 minutes'
  returning day, kind into r;

  if not found then
    return false;
  end if;

  -- מגבלת החזרות: עד 10 ליום לכל סוג
  update public.ai_usage
  set count = greatest(count - 1, 0), refunds = refunds + 1
  where user_id = uid and day = r.day and kind = r.kind and refunds < 10;

  return found;
end;
$function$;

CREATE OR REPLACE FUNCTION public.remove_space_member(p_space uuid, p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_space_owner(p_space) then return jsonb_build_object('ok', false, 'reason', 'not_owner'); end if;
  if p_user = auth.uid() then return jsonb_build_object('ok', false, 'reason', 'use_leave'); end if;
  delete from public.space_members where space_id = p_space and user_id = p_user;
  return jsonb_build_object('ok', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.space_member_list(p_space uuid)
 RETURNS TABLE(member_id uuid, member_email text, member_role text, member_joined_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select m.user_id, u.email::text, m.role, m.joined_at
  from public.space_members m
  join auth.users u on u.id = m.user_id
  where m.space_id = p_space and public.is_space_member(p_space)
  order by m.joined_at;
$function$;

CREATE OR REPLACE FUNCTION public.transfer_space_ownership(p_space uuid, p_new_owner uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_space_owner(p_space) then return jsonb_build_object('ok', false, 'reason', 'not_owner'); end if;
  if p_new_owner = auth.uid() or not exists (select 1 from public.space_members where space_id = p_space and user_id = p_new_owner) then
    return jsonb_build_object('ok', false, 'reason', 'bad_target');
  end if;
  if (select count(*) from public.space_members where user_id = p_new_owner and role = 'owner') >= 5 then
    return jsonb_build_object('ok', false, 'reason', 'too_many_owned');
  end if;
  update public.space_members set role = 'member' where space_id = p_space and user_id = auth.uid();
  update public.space_members set role = 'owner' where space_id = p_space and user_id = p_new_owner;
  return jsonb_build_object('ok', true);
end;
$function$;

-- ------------------------------------------------------------
-- Triggers
-- ------------------------------------------------------------

CREATE TRIGGER pantry_items_freeze BEFORE UPDATE ON public.pantry_items FOR EACH ROW EXECUTE FUNCTION freeze_owner_columns();

CREATE TRIGGER pantry_items_row_limit BEFORE INSERT ON public.pantry_items FOR EACH ROW EXECUTE FUNCTION enforce_row_limit('500');

CREATE TRIGGER recipe_folders_freeze BEFORE UPDATE ON public.recipe_folders FOR EACH ROW EXECUTE FUNCTION freeze_owner_columns();

CREATE TRIGGER recipe_folders_row_limit BEFORE INSERT ON public.recipe_folders FOR EACH ROW EXECUTE FUNCTION enforce_row_limit('50');

CREATE TRIGGER recipes_freeze BEFORE UPDATE ON public.recipes FOR EACH ROW EXECUTE FUNCTION freeze_owner_columns();

CREATE TRIGGER recipes_row_limit BEFORE INSERT ON public.recipes FOR EACH ROW EXECUTE FUNCTION enforce_row_limit('500');

CREATE TRIGGER shopping_items_freeze BEFORE UPDATE ON public.shopping_items FOR EACH ROW EXECUTE FUNCTION freeze_owner_columns();

CREATE TRIGGER shopping_items_row_limit BEFORE INSERT ON public.shopping_items FOR EACH ROW EXECUTE FUNCTION enforce_row_limit('1000');

CREATE TRIGGER cleanup_deleted_user BEFORE DELETE ON auth.users FOR EACH ROW EXECUTE FUNCTION cleanup_deleted_user();

CREATE TRIGGER enforce_allowed_email BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION enforce_allowed_email();

-- ------------------------------------------------------------
-- Row Level Security
-- ------------------------------------------------------------

alter table public.ai_reservations enable row level security;

alter table public.ai_usage enable row level security;

alter table public.allowed_emails enable row level security;

alter table public.pantry_items enable row level security;

alter table public.recipe_folders enable row level security;

alter table public.recipes enable row level security;

alter table public.shopping_items enable row level security;

alter table public.space_invites enable row level security;

alter table public.space_members enable row level security;

alter table public.spaces enable row level security;

alter table public.user_consents enable row level security;

alter table public.user_settings enable row level security;

create policy "read own usage" on public.ai_usage
  as permissive for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));

create policy "own or space rows" on public.pantry_items
  as permissive for all to authenticated
  using ((((space_id IS NULL) AND (user_id = ( SELECT auth.uid() AS uid))) OR ((space_id IS NOT NULL) AND is_space_member(space_id))))
  with check ((((space_id IS NULL) AND (user_id = ( SELECT auth.uid() AS uid))) OR ((space_id IS NOT NULL) AND is_space_member(space_id))));

create policy "own or space rows" on public.recipe_folders
  as permissive for all to authenticated
  using ((((space_id IS NULL) AND (user_id = ( SELECT auth.uid() AS uid))) OR ((space_id IS NOT NULL) AND is_space_member(space_id))))
  with check ((((space_id IS NULL) AND (user_id = ( SELECT auth.uid() AS uid))) OR ((space_id IS NOT NULL) AND is_space_member(space_id))));

create policy "own or space rows" on public.recipes
  as permissive for all to authenticated
  using ((((space_id IS NULL) AND (user_id = ( SELECT auth.uid() AS uid))) OR ((space_id IS NOT NULL) AND is_space_member(space_id))))
  with check (((((space_id IS NULL) AND (user_id = ( SELECT auth.uid() AS uid))) OR ((space_id IS NOT NULL) AND is_space_member(space_id))) AND ((folder_id IS NULL) OR (EXISTS ( SELECT 1
   FROM recipe_folders f
  WHERE ((f.id = recipes.folder_id) AND (NOT (f.space_id IS DISTINCT FROM recipes.space_id))))))));

create policy "own or space rows" on public.shopping_items
  as permissive for all to authenticated
  using ((((space_id IS NULL) AND (user_id = ( SELECT auth.uid() AS uid))) OR ((space_id IS NOT NULL) AND is_space_member(space_id))))
  with check ((((space_id IS NULL) AND (user_id = ( SELECT auth.uid() AS uid))) OR ((space_id IS NOT NULL) AND is_space_member(space_id))));

create policy "cancel or decline invites" on public.space_invites
  as permissive for delete to authenticated
  using (((email = my_email()) OR is_space_member(space_id)));

create policy "read invites" on public.space_invites
  as permissive for select to authenticated
  using (((email = my_email()) OR is_space_member(space_id)));

create policy "members read members" on public.space_members
  as permissive for select to authenticated
  using (is_space_member(space_id));

create policy "members read spaces" on public.spaces
  as permissive for select to authenticated
  using (is_space_member(id));

create policy "owner deletes space" on public.spaces
  as permissive for delete to authenticated
  using (is_space_owner(id));

create policy "owner renames space" on public.spaces
  as permissive for update to authenticated
  using (is_space_owner(id))
  with check (is_space_owner(id));

create policy "own consents insert" on public.user_consents
  as permissive for insert to public
  with check ((user_id = auth.uid()));

create policy "own consents read" on public.user_consents
  as permissive for select to public
  using ((user_id = auth.uid()));

create policy "own settings" on public.user_settings
  as permissive for all to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)))
  with check ((user_id = ( SELECT auth.uid() AS uid)));

-- ------------------------------------------------------------
-- Privileges
-- ------------------------------------------------------------

revoke all on table public.ai_reservations from anon, authenticated;
grant delete, insert, select, update on table public.ai_reservations to anon;
grant delete, insert, select, update on table public.ai_reservations to authenticated;

revoke all on table public.ai_usage from anon, authenticated;
grant delete, insert, select, update on table public.ai_usage to anon;
grant delete, insert, select, update on table public.ai_usage to authenticated;

revoke all on table public.allowed_emails from anon, authenticated;
grant delete, insert, select, update on table public.allowed_emails to anon;
grant delete, insert, select, update on table public.allowed_emails to authenticated;

revoke all on table public.pantry_items from anon, authenticated;
grant delete, insert, select, update on table public.pantry_items to anon;
grant delete, insert, select, update on table public.pantry_items to authenticated;

revoke all on table public.recipe_folders from anon, authenticated;
grant delete, insert, select, update on table public.recipe_folders to anon;
grant delete, insert, select, update on table public.recipe_folders to authenticated;

revoke all on table public.recipes from anon, authenticated;
grant delete, insert, select, update on table public.recipes to anon;
grant delete, insert, select, update on table public.recipes to authenticated;

revoke all on table public.shopping_items from anon, authenticated;
grant delete, insert, select, update on table public.shopping_items to anon;
grant delete, insert, select, update on table public.shopping_items to authenticated;

revoke all on table public.space_invites from anon, authenticated;
grant delete, insert, select, update on table public.space_invites to anon;
grant delete, select on table public.space_invites to authenticated;

revoke all on table public.space_members from anon, authenticated;
grant delete, insert, select, update on table public.space_members to anon;
grant delete, select on table public.space_members to authenticated;

revoke all on table public.spaces from anon, authenticated;
grant delete, insert, select, update on table public.spaces to anon;
grant delete, select, update on table public.spaces to authenticated;

revoke all on table public.user_consents from anon, authenticated;
grant delete, insert, select, update on table public.user_consents to anon;
grant delete, insert, select, update on table public.user_consents to authenticated;

revoke all on table public.user_settings from anon, authenticated;
grant delete, insert, select, update on table public.user_settings to anon;
grant delete, insert, select, update on table public.user_settings to authenticated;

revoke all on function public.accept_space_invite(p_invite uuid) from public, anon, authenticated;
grant execute on function public.accept_space_invite(p_invite uuid) to authenticated;

revoke all on function public.cleanup_deleted_user() from public, anon, authenticated;
grant execute on function public.cleanup_deleted_user() to public;
grant execute on function public.cleanup_deleted_user() to anon;
grant execute on function public.cleanup_deleted_user() to authenticated;

revoke all on function public.consume_ai_quota(p_kind text, p_user_limit integer, p_global_limit integer) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(p_kind text, p_user_limit integer, p_global_limit integer) to authenticated;

revoke all on function public.create_space(p_name text) from public, anon, authenticated;
grant execute on function public.create_space(p_name text) to authenticated;

revoke all on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;

revoke all on function public.enforce_allowed_email() from public, anon, authenticated;
grant execute on function public.enforce_allowed_email() to public;
grant execute on function public.enforce_allowed_email() to anon;
grant execute on function public.enforce_allowed_email() to authenticated;

revoke all on function public.enforce_row_limit() from public, anon, authenticated;
grant execute on function public.enforce_row_limit() to public;
grant execute on function public.enforce_row_limit() to anon;
grant execute on function public.enforce_row_limit() to authenticated;

revoke all on function public.freeze_owner_columns() from public, anon, authenticated;
grant execute on function public.freeze_owner_columns() to public;
grant execute on function public.freeze_owner_columns() to anon;
grant execute on function public.freeze_owner_columns() to authenticated;

revoke all on function public.invite_to_space(p_space uuid, p_email text) from public, anon, authenticated;
grant execute on function public.invite_to_space(p_space uuid, p_email text) to authenticated;

revoke all on function public.is_space_member(p_space uuid) from public, anon, authenticated;
grant execute on function public.is_space_member(p_space uuid) to public;
grant execute on function public.is_space_member(p_space uuid) to anon;
grant execute on function public.is_space_member(p_space uuid) to authenticated;

revoke all on function public.is_space_owner(p_space uuid) from public, anon, authenticated;
grant execute on function public.is_space_owner(p_space uuid) to public;
grant execute on function public.is_space_owner(p_space uuid) to anon;
grant execute on function public.is_space_owner(p_space uuid) to authenticated;

revoke all on function public.leave_space(p_space uuid) from public, anon, authenticated;
grant execute on function public.leave_space(p_space uuid) to authenticated;

revoke all on function public.my_email() from public, anon, authenticated;
grant execute on function public.my_email() to public;
grant execute on function public.my_email() to anon;
grant execute on function public.my_email() to authenticated;

revoke all on function public.my_pending_invites() from public, anon, authenticated;
grant execute on function public.my_pending_invites() to authenticated;

revoke all on function public.refund_ai_quota(p_reservation uuid) from public, anon, authenticated;
grant execute on function public.refund_ai_quota(p_reservation uuid) to authenticated;

revoke all on function public.remove_space_member(p_space uuid, p_user uuid) from public, anon, authenticated;
grant execute on function public.remove_space_member(p_space uuid, p_user uuid) to authenticated;

revoke all on function public.space_member_list(p_space uuid) from public, anon, authenticated;
grant execute on function public.space_member_list(p_space uuid) to authenticated;

revoke all on function public.transfer_space_ownership(p_space uuid, p_new_owner uuid) from public, anon, authenticated;
grant execute on function public.transfer_space_ownership(p_space uuid, p_new_owner uuid) to authenticated;
