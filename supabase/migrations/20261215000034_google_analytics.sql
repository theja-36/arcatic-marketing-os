-- Arcatic Marketing OS — 0034 Google Analytics as an analytics source

alter table public.integration_secrets drop constraint integration_secrets_purpose_check;
alter table public.integration_secrets add constraint integration_secrets_purpose_check check (purpose in (
  'postiz_api_key','wordpress_app_password','mautic_password','matomo_token','google_ads_refresh_token','meta_access_token','google_analytics_key'));

alter table public.analytics_connections drop constraint analytics_connections_provider_check;
alter table public.analytics_connections add constraint analytics_connections_provider_check
  check (provider in ('matomo','google_ads','meta_ads','google_analytics'));
