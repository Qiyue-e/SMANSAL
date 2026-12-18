<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
        CREATE TABLE accounts (
          id bigserial PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL, num text UNIQUE,
          role text NOT NULL CHECK (role IN ('admin','teacher','student','demo')),
          password text, activation text, expires timestamptz, version integer NOT NULL DEFAULT 1,
          active boolean NOT NULL DEFAULT true, profile jsonb NOT NULL DEFAULT '{}'
        );
        CREATE TABLE terms (
          id bigserial PRIMARY KEY, label text NOT NULL UNIQUE, starts date NOT NULL UNIQUE
        );
        CREATE TABLE memberships (
          student bigint REFERENCES accounts, term bigint REFERENCES terms, room text NOT NULL,
          mentor text NOT NULL, PRIMARY KEY(student,term)
        );
        CREATE TABLE courses (
          id bigserial PRIMARY KEY, term bigint NOT NULL REFERENCES terms, room text NOT NULL,
          code text NOT NULL, name text NOT NULL, teacher text NOT NULL, owner bigint REFERENCES accounts,
          UNIQUE(term,room,code)
        );
        CREATE TABLE lessons (
          id bigserial PRIMARY KEY, course bigint NOT NULL REFERENCES courses,
          day date NOT NULL, starts time NOT NULL, ends time NOT NULL CHECK(ends>starts),
          place text NOT NULL, topic text NOT NULL, module text, attachment text,
          state text NOT NULL CHECK(state IN ('Terjadwal','Terlaksana','Dibatalkan')),
          UNIQUE(course,day,starts)
        );
        CREATE TABLE marks (
          student bigint REFERENCES accounts, course bigint REFERENCES courses,
          score double precision NOT NULL CHECK(score BETWEEN 0 AND 100), PRIMARY KEY(student,course)
        );
        CREATE TABLE attendance (
          student bigint REFERENCES accounts, lesson bigint REFERENCES lessons,
          status text NOT NULL CHECK(status IN ('Hadir','Izin','Sakit','Alpa')), PRIMARY KEY(student,lesson)
        );
        CREATE TABLE requests (
          id bigserial PRIMARY KEY, student bigint NOT NULL REFERENCES accounts, lesson bigint REFERENCES lessons,
          field text NOT NULL, proposed text NOT NULL, reason text NOT NULL, answer text, created_at timestamptz DEFAULT now()
        );
        CREATE UNIQUE INDEX pending_request ON requests (student,coalesce(lesson,0),field) WHERE answer IS NULL;
        CREATE TABLE news (
          id bigserial PRIMARY KEY, term bigint NOT NULL REFERENCES terms, room text NOT NULL,
          title text NOT NULL, body text NOT NULL, created_at timestamptz DEFAULT now()
        );
        CREATE TABLE reads (student bigint REFERENCES accounts, item bigint REFERENCES news, PRIMARY KEY(student,item));
        CREATE TABLE revisions (
          id bigserial PRIMARY KEY, slug text NOT NULL, kind text NOT NULL, data jsonb NOT NULL,
          author bigint REFERENCES accounts, state text NOT NULL DEFAULT 'Draf', edited bigint NOT NULL
        );
        CREATE UNIQUE INDEX published ON revisions(slug) WHERE state='Terbit';
        CREATE TABLE metrics (event text PRIMARY KEY, total bigint NOT NULL DEFAULT 0);
        SQL);
    }

    public function down(): void
    {
        DB::statement('DROP TABLE metrics, revisions, reads, news, requests, attendance, marks, lessons, courses, memberships, terms, accounts');
    }
};
