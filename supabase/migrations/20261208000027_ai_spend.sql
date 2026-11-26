-- Month-to-date provider cost, for the worker's spending limit. Server only.
-- Rollback: drop function public.ai_spend_micros(timestamptz, uuid);
create function public.ai_spend_micros(p_since timestamptz, p_workspace uuid default null)
returns bigint language sql stable set search_path = '' as $$
  select coalesce(sum(cost_usd_micros), 0)::bigint from public.ai_usage
  where created_at >= p_since and (p_workspace is null or workspace_id = p_workspace)
$$;
revoke all on function public.ai_spend_micros(timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.ai_spend_micros(timestamptz, uuid) to service_role;
