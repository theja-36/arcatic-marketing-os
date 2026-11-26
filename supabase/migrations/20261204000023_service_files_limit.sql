-- The service-files bucket was created without a size limit (audit D-10). Match the media bucket.
-- An already-lower limit (for example 50 MB set for a Free-plan staging project) is left alone.
-- Rollback: update storage.buckets set file_size_limit = null where id = 'service-files';
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    update storage.buckets set file_size_limit = 524288000 where id = 'service-files' and file_size_limit is null;
  end if;
end $$;
