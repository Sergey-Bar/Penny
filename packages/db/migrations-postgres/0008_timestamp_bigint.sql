-- v2 stores JavaScript millisecond timestamps in INTEGER columns. Both caches need 64-bit values.
ALTER TABLE property_index_cache ALTER COLUMN fetched_at TYPE bigint;
ALTER TABLE quotes_cache ALTER COLUMN fetched_at TYPE bigint;
