-- Porto demo data for the shared test environment: official events from the demo organiser, plans posted by
-- synthetic students, and some people going, so the feed, "Meet people this week" and "Surprise me" have content.
--
-- Everything here is synthetic. The students are not real people, cannot sign in (their password hash matches
-- nothing) and use example.org addresses, which can never receive email. The places are public Porto venues.
--
-- Run it in the Supabase SQL editor. Dates are relative to now(), so the events are upcoming. It is idempotent:
-- running it again adds nothing. To refresh the dates later, run the "Remove" block at the end, then this script.
-- Inserts only: the event-change trigger fires on updates, so no email is queued.

begin;

-- The demo organiser (Erasmus Student Network) hosts the official events.
do $$ begin
    if not exists (select 1 from core.users where id = '00000000-0000-0000-0000-000000000102' and role = 'ORGANISER') then
        raise exception 'The demo organiser is missing: start the Core API once with the demo data first.';
    end if;
end $$;

-- Synthetic students who host plans and join events.
insert into core.users (id, name, school_email, password_hash, role, status, arrival_date, departure_date) values
    ('00000000-0000-0000-0000-000000000151', 'Ana Martínez',  'ana.martinez@students.example.org',  '!synthetic', 'STUDENT', 'ACTIVE', date '2026-09-01', date '2027-02-15'),
    ('00000000-0000-0000-0000-000000000152', 'Lukas Weber',   'lukas.weber@students.example.org',   '!synthetic', 'STUDENT', 'ACTIVE', date '2026-09-01', date '2027-07-15'),
    ('00000000-0000-0000-0000-000000000153', 'Marta Nowak',   'marta.nowak@students.example.org',   '!synthetic', 'STUDENT', 'ACTIVE', date '2026-09-10', date '2027-02-01'),
    ('00000000-0000-0000-0000-000000000154', 'Pierre Laurent','pierre.laurent@students.example.org','!synthetic', 'STUDENT', 'ACTIVE', date '2026-09-01', date '2027-06-30'),
    ('00000000-0000-0000-0000-000000000155', 'Giulia Rossi',  'giulia.rossi@students.example.org',  '!synthetic', 'STUDENT', 'ACTIVE', date '2026-09-15', date '2027-07-31'),
    ('00000000-0000-0000-0000-000000000156', 'Eleni Papadaki','eleni.papadaki@students.example.org','!synthetic', 'STUDENT', 'ACTIVE', date '2026-09-01', date '2027-01-31')
on conflict (id) do nothing;

insert into core.student_profiles (user_id, home_country, languages) values
    ('00000000-0000-0000-0000-000000000151', 'ES', '{es,en,pt}'),
    ('00000000-0000-0000-0000-000000000152', 'DE', '{de,en}'),
    ('00000000-0000-0000-0000-000000000153', 'PL', '{pl,en,es}'),
    ('00000000-0000-0000-0000-000000000154', 'FR', '{fr,en}'),
    ('00000000-0000-0000-0000-000000000155', 'IT', '{it,en,fr}'),
    ('00000000-0000-0000-0000-000000000156', 'GR', '{el,en}')
on conflict (user_id) do nothing;

-- Events and plans. "day" is today at 00:00 UTC; Porto is on UTC in winter.
with day as (select date_trunc('day', now()) as d),
rows (id, host, kind, category, title, description, place_name, place_address, starts, hours, price, capacity) as (values
    -- Official events (Erasmus Student Network)
    ('00000000-0000-0000-0000-000000000501', '102', 'OFFICIAL', '6a0c1f2e-0001-4c5e-9b1a-000000000004',
     'Francesinha Welcome Dinner', 'Try Porto''s famous sandwich with other new students. Vegetarian option available.',
     'Café Santiago', 'Rua de Passos Manuel 226, Porto', interval '1 day 19 hours 30 minutes', 3, 12.00, null::int),
    ('00000000-0000-0000-0000-000000000502', '102', 'OFFICIAL', '00000000-0000-0000-0000-000000000203',
     'Port Wine Cellar Visit', 'Guided visit of a port wine cellar with a tasting. Meet at the Luís I bridge, lower deck, Gaia side.',
     'Cais de Gaia', 'Avenida de Diogo Leite, Vila Nova de Gaia', interval '2 days 15 hours', 2, 15.00, 40),
    ('00000000-0000-0000-0000-000000000503', '102', 'OFFICIAL', '6a0c1f2e-0001-4c5e-9b1a-000000000002',
     'Sunset at Jardim do Morro', 'Watch the sunset over the Ribeira and the Douro. Bring a jacket, it gets windy.',
     'Jardim do Morro', 'Avenida da República, Vila Nova de Gaia', interval '3 days 16 hours 30 minutes', 2, 0, null),
    ('00000000-0000-0000-0000-000000000504', '102', 'OFFICIAL', '6a0c1f2e-0001-4c5e-9b1a-000000000003',
     'Language Café', 'Practise Portuguese, English, Spanish and more. Tables by language, just sit down and talk.',
     'Praça de Gomes Teixeira (Leões)', 'Praça de Gomes Teixeira, Porto', interval '4 days 18 hours 30 minutes', 2, 0, null),
    ('00000000-0000-0000-0000-000000000505', '102', 'OFFICIAL', '00000000-0000-0000-0000-000000000203',
     'Fado Night in Ribeira', 'Traditional fado in a small tavern by the river. The price includes a drink.',
     'Ribeira', 'Cais da Ribeira, Porto', interval '5 days 21 hours', 2, 10.00, 30),
    ('00000000-0000-0000-0000-000000000506', '102', 'OFFICIAL', '00000000-0000-0000-0000-000000000201',
     'Erasmus Christmas Party', 'The last big party before the holidays. Dress code: something red.',
     'Galerias de Paris', 'Rua da Galeria de Paris, Porto', interval '6 days 23 hours', 4, 5.00, null),
    ('00000000-0000-0000-0000-000000000507', '102', 'OFFICIAL', '00000000-0000-0000-0000-000000000202',
     'Beach Volleyball at Matosinhos', 'Mixed teams, all levels. Metro line A to Matosinhos Sul.',
     'Praia de Matosinhos', 'Avenida General Norton de Matos, Matosinhos', interval '8 days 11 hours', 3, 0, 24),
    ('00000000-0000-0000-0000-000000000508', '102', 'OFFICIAL', '00000000-0000-0000-0000-000000000203',
     'Serralves Museum and Park', 'Group visit of the contemporary art museum and the park. Student ticket included.',
     'Museu de Serralves', 'Rua Dom João de Castro 210, Porto', interval '9 days 10 hours', 3, 8.00, 25),
    ('00000000-0000-0000-0000-000000000509', '102', 'OFFICIAL', '6a0c1f2e-0001-4c5e-9b1a-000000000001',
     'Douro Valley Day Trip', 'Train along the Douro to Pinhão, a quinta visit and lunch. Return around 19:00.',
     'Estação de São Bento', 'Praça de Almeida Garrett, Porto', interval '13 days 8 hours', 11, 35.00, 30),
    -- Plans posted by students
    ('00000000-0000-0000-0000-000000000521', '151', 'PLAN', '6a0c1f2e-0001-4c5e-9b1a-000000000004',
     'Coffee at Majestic Café', 'I just arrived and don''t know anyone yet. Coffee and a pastel de nata?',
     'Majestic Café', 'Rua de Santa Catarina 112, Porto', interval '1 day 10 hours', 2, 0, 4),
    ('00000000-0000-0000-0000-000000000522', '153', 'PLAN', '6a0c1f2e-0001-4c5e-9b1a-000000000003',
     'Portuguese practice over pastéis de nata', 'Beginner level, no pressure. We can mix Portuguese and English.',
     'Manteigaria', 'Rua de Alexandre Braga 24, Porto', interval '1 day 17 hours', 2, 0, 5),
    ('00000000-0000-0000-0000-000000000523', '152', 'PLAN', '6a0c1f2e-0001-4c5e-9b1a-000000000002',
     'Morning run along the river to Foz', 'Easy pace, about 7 km from Ribeira to Foz. Coffee at the end.',
     'Cais da Ribeira', 'Cais da Ribeira, Porto', interval '2 days 8 hours', 2, 0, 6),
    ('00000000-0000-0000-0000-000000000524', '156', 'PLAN', '00000000-0000-0000-0000-000000000203',
     'Livraria Lello and Clérigos Tower', 'Let''s see the bookshop and climb the tower together. Book your Lello ticket online.',
     'Torre dos Clérigos', 'Rua de São Filipe de Nery, Porto', interval '2 days 11 hours', 3, 0, 3),
    ('00000000-0000-0000-0000-000000000525', '154', 'PLAN', '6a0c1f2e-0001-4c5e-9b1a-000000000005',
     'Exam study group', 'Quiet study before the January exams, with breaks. Any subject.',
     'Biblioteca Municipal Almeida Garrett', 'Rua de Dom Manuel II, Porto', interval '3 days 14 hours', 4, 0, 6),
    ('00000000-0000-0000-0000-000000000526', '155', 'PLAN', '6a0c1f2e-0001-4c5e-9b1a-000000000001',
     'Day trip to Braga and Guimarães', 'Train to Braga in the morning, bus to Guimarães after lunch. About 15 euros for transport.',
     'Estação de São Bento', 'Praça de Almeida Garrett, Porto', interval '7 days 8 hours 30 minutes', 11, 0, 8)
)
insert into core.events (id, organiser_id, kind, category_id, title, description, place_name, place_address,
                         starts_at, ends_at, price, capacity, status)
select r.id::uuid, ('00000000-0000-0000-0000-000000000' || r.host)::uuid, r.kind, r.category::uuid, r.title,
       r.description, r.place_name, r.place_address, day.d + r.starts, day.d + r.starts + make_interval(hours => r.hours),
       r.price, r.capacity, 'PUBLISHED'
from rows r cross join day
on conflict (id) do nothing;

-- People going. The Lello plan is full (3 of 3), to show the waitlist.
insert into core.subscriptions (event_id, user_id)
select ('00000000-0000-0000-0000-000000000' || e)::uuid, ('00000000-0000-0000-0000-000000000' || u)::uuid
from (values
    ('501', '151'), ('501', '152'), ('501', '153'), ('501', '155'), ('501', '156'),
    ('502', '152'), ('502', '154'), ('502', '155'),
    ('503', '151'), ('503', '156'),
    ('504', '153'), ('504', '151'), ('504', '154'),
    ('505', '155'), ('505', '156'),
    ('506', '151'), ('506', '152'), ('506', '153'), ('506', '154'), ('506', '155'), ('506', '156'),
    ('507', '152'), ('507', '154'),
    ('509', '155'), ('509', '153'),
    ('521', '156'),
    ('522', '151'), ('522', '154'),
    ('523', '154'),
    ('524', '151'), ('524', '153'), ('524', '155'),
    ('525', '153'),
    ('526', '151'), ('526', '152')
) as going (e, u)
on conflict do nothing;

commit;

-- Remove (run on its own to delete everything this script added):
--
-- begin;
-- delete from core.waitlist        where event_id between '00000000-0000-0000-0000-000000000501' and '00000000-0000-0000-0000-000000000599';
-- delete from core.subscriptions   where event_id between '00000000-0000-0000-0000-000000000501' and '00000000-0000-0000-0000-000000000599'
--                                     or user_id between '00000000-0000-0000-0000-000000000151' and '00000000-0000-0000-0000-000000000159';
-- delete from core.waitlist        where user_id between '00000000-0000-0000-0000-000000000151' and '00000000-0000-0000-0000-000000000159';
-- delete from core.outbox          where recipient_id between '00000000-0000-0000-0000-000000000151' and '00000000-0000-0000-0000-000000000159';
-- delete from core.events          where id between '00000000-0000-0000-0000-000000000501' and '00000000-0000-0000-0000-000000000599';
-- delete from core.student_profiles where user_id between '00000000-0000-0000-0000-000000000151' and '00000000-0000-0000-0000-000000000159';
-- delete from core.users           where id between '00000000-0000-0000-0000-000000000151' and '00000000-0000-0000-0000-000000000159';
-- commit;
