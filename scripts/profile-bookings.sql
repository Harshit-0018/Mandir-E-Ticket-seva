-- Local psql rehearsal only. All fixtures live in this transaction.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
  IF current_database() <> 'mds_test' THEN RAISE EXCEPTION 'Use disposable mds_test only'; END IF;
END $$;
CREATE TEMP TABLE b AS SELECT * FROM public.bookings WITH NO DATA;
CREATE TEMP TABLE s AS SELECT * FROM public.slots WITH NO DATA;
CREATE TEMP TABLE d AS SELECT * FROM public.darshan_types WITH NO DATA;
INSERT INTO d(id,name_en) VALUES (gen_random_uuid(),'Morning');
INSERT INTO s(id,local_date,starts_at,ends_at)
 SELECT gen_random_uuid(),'2026-12-07',now()+i*interval '1 minute',now()+(i+1)*interval '1 minute'
 FROM generate_series(1,20) i;
INSERT INTO b(id,ref,temple_id,darshan_type_id,slot_id,user_id,hold_id,pax,admitted,status,local_date,channel,created_at,amount_paise)
 SELECT gen_random_uuid(),i::text,md5((i%50)::text)::uuid,d.id,s.id,gen_random_uuid(),gen_random_uuid(),2,0,'CONFIRMED',s.local_date,'WEB',now()+i*interval '1 second',0
 FROM s CROSS JOIN d CROSS JOIN generate_series(1,3000) i;
CREATE INDEX temple_date ON b(temple_id,local_date);
ANALYZE b;
ANALYZE s;
ANALYZE d;
CREATE TEMP VIEW wide AS SELECT b.*,s.id AS sid,s.local_date AS day,s.starts_at,s.ends_at,
 s.temple_id AS st,s.darshan_type_id AS dt,s.status AS ss,s.needs_review,s.review_reason,
 s.created_at AS sc,s.updated_at AS su,d.name_en
 FROM b JOIN s ON s.id=b.slot_id JOIN d ON d.id=b.darshan_type_id
 WHERE b.temple_id=md5('1')::uuid AND b.local_date='2026-12-07'
 ORDER BY s.starts_at,b.created_at LIMIT 1000;
CREATE TEMP VIEW narrow AS SELECT id,ref,status,pax,admitted,amount_paise,created_at,sid,day,starts_at,ends_at,name_en FROM wide;
SELECT 'before',count(*),sum(pg_column_size(x)) FROM wide x
UNION ALL SELECT 'after',count(*),sum(pg_column_size(x)) FROM narrow x;
EXPLAIN (ANALYZE,BUFFERS) SELECT * FROM wide;
EXPLAIN (ANALYZE,BUFFERS) SELECT * FROM narrow;
ROLLBACK;
