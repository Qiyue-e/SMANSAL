<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
ALTER TABLE accounts DROP CONSTRAINT accounts_role_check,
 ADD CONSTRAINT accounts_role_check CHECK(role IN ('admin','teacher','student','demo','office')),
 ADD employee text UNIQUE, ADD unit text, ADD office_version int NOT NULL DEFAULT 1,
 ADD standing text DEFAULT 'Aktif' NOT NULL;
CREATE TABLE mandates(id bigserial PRIMARY KEY, person bigint NOT NULL REFERENCES accounts, duty text NOT NULL, scope jsonb NOT NULL, starts date NOT NULL, ends date, reason text NOT NULL, CHECK(ends IS NULL OR ends>=starts));
CREATE TABLE devices(id bigserial PRIMARY KEY, person bigint NOT NULL REFERENCES accounts, label text, stamp timestamptz DEFAULT now(), generation int);
CREATE TABLE ledger(id bigserial PRIMARY KEY, person bigint REFERENCES accounts, action text NOT NULL, entity text, reason text, result text, stamp timestamptz NOT NULL DEFAULT now(), revision int);
ALTER TABLE terms ADD state text DEFAULT 'Draf' NOT NULL, ADD certified_by bigint REFERENCES accounts;
UPDATE terms SET state='Aktif' WHERE id=(SELECT id FROM terms WHERE starts<=current_date ORDER BY starts DESC LIMIT 1);
UPDATE terms SET state='Selesai' WHERE starts<=current_date AND state='Draf';
CREATE UNIQUE INDEX active_term ON terms(state) WHERE state='Aktif';
CREATE TABLE classrooms(id bigserial PRIMARY KEY, term bigint NOT NULL REFERENCES terms, room text NOT NULL, level text NOT NULL, capacity int NOT NULL CHECK(capacity>0), mentor text NOT NULL, UNIQUE(term,room));
INSERT INTO classrooms(term,room,level,capacity,mentor) SELECT term,room,split_part(room,'-',1),greatest(36,count(*)),min(mentor) FROM memberships GROUP BY term,room;
CREATE TABLE settings(id bigserial PRIMARY KEY,kind text NOT NULL,label text NOT NULL,detail text, UNIQUE(kind,label));
INSERT INTO settings(kind,label) VALUES ('Kategori','Akademik'),('Kategori','Kegiatan'),('Kategori','Prestasi'),('Kategori','Ekstrakurikuler');
ALTER TABLE memberships ADD joined date NOT NULL DEFAULT '-infinity';
CREATE TABLE placements(student bigint REFERENCES accounts,term bigint REFERENCES terms,room text NOT NULL,mentor text NOT NULL,joined date NOT NULL,until_day date NOT NULL, PRIMARY KEY(student,term,joined));
CREATE INDEX memberships_by_room ON memberships(term,room,student);
CREATE TABLE registrations(id bigserial PRIMARY KEY,student bigint REFERENCES accounts,term bigint REFERENCES terms,status text NOT NULL, message text, stamp timestamptz DEFAULT now(), actor bigint REFERENCES accounts);
CREATE INDEX student_registration ON registrations(student,term,id DESC);
CREATE TABLE batches(id bigserial PRIMARY KEY, kind text NOT NULL,term bigint REFERENCES terms,actor bigint REFERENCES accounts, reviewer bigint REFERENCES accounts, state text NOT NULL, payload jsonb NOT NULL,digest text UNIQUE,effective date NOT NULL,reason text,stamp timestamptz DEFAULT now());
ALTER TABLE lessons ADD series uuid, ADD journal text;
CREATE TABLE schedules(id bigserial PRIMARY KEY,course bigint NOT NULL REFERENCES courses, starts time NOT NULL, ends time NOT NULL, place text NOT NULL,topic text NOT NULL,first_day date NOT NULL,last_day date NOT NULL, series uuid NOT NULL, state text DEFAULT 'Draf',version int DEFAULT 1, CHECK(ends>starts AND last_day>=first_day));
CREATE TABLE tickets(id bigserial PRIMARY KEY,student bigint REFERENCES accounts,term bigint REFERENCES terms, room text,kind text NOT NULL, details jsonb NOT NULL, actor bigint REFERENCES accounts, owner bigint REFERENCES accounts,teacher bigint REFERENCES accounts,state text DEFAULT 'Baru',version int NOT NULL DEFAULT 1, created_at timestamptz DEFAULT now(),due date NOT NULL,first_response timestamptz,closed timestamptz,effective date,source bigint REFERENCES tickets, number text UNIQUE, signed_at timestamptz, reviewer bigint REFERENCES accounts, document text, delivered text, sync text, attempts int DEFAULT 0);
CREATE INDEX work_queue ON tickets(room,due,state);
CREATE TABLE steps(id bigserial PRIMARY KEY,ticket bigint NOT NULL REFERENCES tickets,actor bigint REFERENCES accounts,state text,body text NOT NULL,private boolean DEFAULT false,attachment text,stamp timestamptz DEFAULT now());
CREATE TABLE registers(year int PRIMARY KEY,last_no int NOT NULL);
CREATE TABLE notices(id bigserial PRIMARY KEY,term bigint REFERENCES terms,title text NOT NULL,body text NOT NULL,target text NOT NULL, audience text, priority int DEFAULT 0,publish timestamptz NOT NULL,expires timestamptz,attachment text,state text DEFAULT 'Aktif',actor bigint REFERENCES accounts);
CREATE TABLE deliveries(id bigserial PRIMARY KEY, recipient bigint NOT NULL REFERENCES accounts, term bigint REFERENCES terms,event text NOT NULL, title text NOT NULL, body text NOT NULL, notice bigint REFERENCES notices, seen boolean DEFAULT false, stamp timestamptz DEFAULT now(), UNIQUE(recipient,event));
CREATE TABLE records(id bigserial PRIMARY KEY,number text NOT NULL,sender text NOT NULL,year int NOT NULL,subject text NOT NULL,detail jsonb NOT NULL,actor bigint REFERENCES accounts,assigned bigint REFERENCES accounts,access text NOT NULL,deadline date NOT NULL,retention date NOT NULL,state text DEFAULT 'Masuk',version int DEFAULT 1, UNIQUE(number,sender,year));
CREATE TABLE record_steps(id bigserial PRIMARY KEY,record bigint REFERENCES records,actor bigint REFERENCES accounts,action text,body text,attachment text,stamp timestamptz DEFAULT now());
CREATE TABLE student_files(id bigserial PRIMARY KEY,student bigint REFERENCES accounts,actor bigint REFERENCES accounts, label text, path text,stamp timestamptz DEFAULT now());
ALTER TABLE revisions ADD article uuid NOT NULL DEFAULT gen_random_uuid(), ADD version int NOT NULL DEFAULT 1, ADD reviewer bigint REFERENCES accounts, ADD note text, ADD publish timestamptz, ADD featured_from timestamptz, ADD featured_to timestamptz, ADD failure text;
CREATE UNIQUE INDEX single_live ON revisions(article) WHERE state='Terbit';
CREATE UNIQUE INDEX single_work ON revisions(article) WHERE state IN ('Draf','Ditinjau','Perlu revisi','Terjadwal','Gagal terbit');
CREATE TABLE aliases(slug text PRIMARY KEY, article uuid NOT NULL);
INSERT INTO aliases SELECT DISTINCT ON(slug) slug,article FROM revisions ORDER BY slug,(state='Terbit') DESC,id DESC;
UPDATE revisions SET article=aliases.article FROM aliases WHERE revisions.slug=aliases.slug;
CREATE TABLE assets(id bigserial PRIMARY KEY,path text NOT NULL,kind text NOT NULL,description text NOT NULL,credit text NOT NULL,consent text NOT NULL,caption text, actor bigint REFERENCES accounts, size int);
CREATE TABLE impressions(id bigserial PRIMARY KEY,article uuid NOT NULL,visitor text, stamp timestamptz DEFAULT now());
CREATE INDEX article_stats ON impressions(article,stamp);
CREATE INDEX ticket_queue ON tickets(term,room,due);
CREATE INDEX ticket_history ON steps(ticket,id);
CREATE INDEX student_documents ON student_files(student);
CREATE TABLE snapshots(id bigserial PRIMARY KEY,revision bigint REFERENCES revisions, actor bigint REFERENCES accounts,version int,action text,data jsonb,note text,stamp timestamptz DEFAULT now());
SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
DROP INDEX memberships_by_room;
DROP TABLE snapshots,impressions,assets,aliases,student_files,record_steps,records,deliveries,notices,registers,steps,tickets,schedules,batches,registrations,placements,settings,classrooms,ledger,devices,mandates;
ALTER TABLE revisions DROP article, DROP version, DROP reviewer, DROP note,DROP publish,DROP featured_from,DROP featured_to,DROP failure;
ALTER TABLE lessons DROP series,DROP journal;
ALTER TABLE memberships DROP joined;
ALTER TABLE terms DROP state,DROP certified_by;
ALTER TABLE accounts DROP employee,DROP unit,DROP office_version,DROP standing;
UPDATE accounts SET active=false WHERE role='office';
SQL);
    }
};
