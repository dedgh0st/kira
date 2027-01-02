-- Both the private bucket and workspace policies call this function.
-- A revoked session or password-only JWT must not retain direct Data API access.
create or replace function kira_private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from kira_private.activation a
      join auth.users u on u.id=a.owner_id
      join auth.sessions s on s.user_id=u.id
    where u.id=auth.uid() and u.email_confirmed_at is not null
      and a.email_hash=encode(sha256(convert_to(lower(u.email),'UTF8')),'hex')
      and s.id = nullif(auth.jwt()->>'session_id','')::uuid
      and s.created_at > now() - interval '12 hours'
      and (s.not_after is null or s.not_after > now())
      and (
        (auth.jwt()->>'aal' = 'aal2' and s.aal = 'aal2')
        or not exists (
          select 1 from auth.mfa_factors f
          where f.user_id=u.id and f.status='verified'
        )
      )
  )
$$;
revoke all on function kira_private.is_owner() from public, anon;
grant execute on function kira_private.is_owner() to authenticated;
