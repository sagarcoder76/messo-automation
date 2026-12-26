-- Prevent authenticated clients from changing their own role or email.
revoke insert, delete, update on public.users from anon, authenticated;
grant update (name, updated_at) on public.users to authenticated;
