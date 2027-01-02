-- Dedicated Supabase project only. Before first signup configure the two hashes
-- in kira_private.activation over a trusted administrative connection.
create schema if not exists kira_private;
revoke all on schema kira_private from public, anon, authenticated;
create table kira_private.activation (
  singleton boolean primary key default true check (singleton),
  email_hash text not null,
  code_hash text not null,
  owner_id uuid unique
);
alter table kira_private.activation enable row level security;

create function kira_private.claim() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update kira_private.activation set owner_id=new.id
  where owner_id is null
    and email_hash = encode(sha256(convert_to(lower(new.email),'UTF8')),'hex')
    and code_hash = encode(sha256(convert_to(new.raw_user_meta_data->>'invite','UTF8')),'hex');
  if not found then raise exception 'Registration closed'; end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'invite';
  return new;
end $$;
revoke all on function kira_private.claim() from public, anon, authenticated;
create trigger kira_claim before insert on auth.users
for each row execute function kira_private.claim();

create function kira_private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from kira_private.activation a join auth.users u on u.id=a.owner_id
    where u.id=auth.uid() and u.email_confirmed_at is not null
      and a.email_hash=encode(sha256(convert_to(lower(u.email),'UTF8')),'hex')
  )
$$;
revoke all on function kira_private.is_owner() from public, anon;
grant usage on schema kira_private to authenticated;
grant execute on function kira_private.is_owner() to authenticated;
revoke all on kira_private.activation from public, anon, authenticated;

create table public.kira_workspace (
  id boolean primary key default true check (id),
  revision integer not null default 0,
  payload jsonb not null default '{}'::jsonb
);
alter table public.kira_workspace enable row level security;
revoke all on public.kira_workspace from public, anon, authenticated;
grant select, update (revision,payload) on public.kira_workspace to authenticated;
create policy read_workspace on public.kira_workspace for select to authenticated
  using ((select kira_private.is_owner()));
create policy write_workspace on public.kira_workspace for update to authenticated
  using ((select kira_private.is_owner())) with check ((select kira_private.is_owner()));
insert into public.kira_workspace default values;

insert into storage.buckets (id,name,public,file_size_limit)
values ('kira-private','kira-private',false,50000000);
create policy read_kira on storage.objects for select to authenticated
  using (bucket_id='kira-private' and (select kira_private.is_owner()));
create policy add_kira on storage.objects for insert to authenticated
  with check (bucket_id='kira-private' and (select kira_private.is_owner()));
create policy delete_kira on storage.objects for delete to authenticated
  using (bucket_id='kira-private' and (select kira_private.is_owner()));
