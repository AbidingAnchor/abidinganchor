-- Reviewed rollback helper. Do not run until a release is being rolled back.
-- It keeps every existing user and every profile row. It never updates or deletes
-- public.profiles or auth.users.
-- Billing and metrics rows created after deploy are kept. Empty copies of those
-- tables may be dropped. A nonempty table is left in place.
-- Privacy stays in place: get_own_profile, protect_account_privileges, the
-- owner-only AI log policy, and the revoked profile column grants are not dropped.
-- This script never restores an older dump over those rows.
-- It never restores a policy that lets every signed-in account read every profile or AI log.

do $$
declare
  kept text;
  row_count bigint;
begin
  foreach kept in array array[
    'stripe_checkout_intents',
    'stripe_reconciliation',
    'stripe_entitlement_applications',
    'stripe_webhook_events',
    'ai_request_metrics',
    'monthly_checkout_claims'
  ]
  loop
    if to_regclass('public.' || kept) is null then
      continue;
    end if;
    execute format('select count(*) from public.%I', kept) into row_count;
    if row_count > 0 then
      raise notice 'keeping public.% because it has rows', kept;
    else
      execute format('drop table public.%I', kept);
      raise notice 'dropped empty public.%', kept;
    end if;
  end loop;
end $$;

-- Fail closed if a later edit removes privacy while billing tables remain.
do $$
begin
  if to_regclass('public.monthly_checkout_claims') is not null
     and to_regprocedure('public.get_own_profile()') is null then
    raise exception 'rollback refused: profile privacy function is missing';
  end if;
  if to_regclass('public.ai_logs') is not null
     and not exists (
       select 1 from pg_policies
       where schemaname = 'public' and tablename = 'ai_logs' and policyname = 'ai_logs_select_own'
     ) then
    raise exception 'rollback refused: owner-only AI log policy is missing';
  end if;
end $$;
