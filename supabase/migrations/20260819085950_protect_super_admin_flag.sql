create or replace function public.protect_super_admin_flag()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if old.is_super_admin is distinct from new.is_super_admin then
    -- Secure one-time bootstrap: allow the very first super admin to be created
    -- only while no super admin exists yet. After that, only an existing
    -- authenticated super admin may change this flag.
    if new.is_super_admin = true
       and not exists (select 1 from public.profiles p where p.is_super_admin = true) then
      return new;
    end if;

    if not public.is_super_admin() then
      raise exception 'Only a platform super admin can change is_super_admin';
    end if;
  end if;
  return new;
end;
$function$;

create trigger profiles_protect_super_admin
  before update on public.profiles
  for each row execute function public.protect_super_admin_flag();
