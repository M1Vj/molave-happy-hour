-- Optional neutral demo seed (zero real PII) for local/self-hosted setups.
-- Categories and occupants are fully editable inside /admin.

insert into public.categories (title, description, sort_order, voter_eligibility, nominee_pool)
values
  ('Virgin Coconut Oil', 'Pinaka-pure sa dorm.', 1, 'all', 'all'),
  ('Human Lawnmower', 'Paspas mag grass cut.', 2, 'all', 'all'),
  ('Bana ng Lahat', 'Crush ng lahat.', 3, 'all', 'all'),
  ('Sleeping Beauty', 'Naka posing bisag matug ug bisag asa matug.', 4, 'all', 'all'),
  ('Baygon Katol', 'Always on alert / "katlon" moments.', 5, 'all', 'all'),
  ('Time Bomb', 'Most legendary CR timer.', 6, 'all', 'all'),
  ('Megaphone', 'Talkative — loudest voice in the hallway.', 7, 'all', 'all'),
  ('Tanauan Festival', 'Mutan-aw ra pag naay trabahuon.', 8, 'all', 'all'),
  ('Silent Mode', 'Pinakadili sabaan sa dorm.', 9, 'all', 'all'),
  ('Nocturnal', 'Dili matug — certified night owl.', 10, 'all', 'all'),
  ('Touch Me Not', 'Lowkey introvert, peaceful solo vibe.', 11, 'all', 'all'),
  ('Ma Flat One Jud Ka Ana Dai', 'Sigeg tuon ug bright.', 12, 'all', 'all'),
  ('Bahaw Hunter', 'Always ready for leftover rice.', 13, 'all', 'all'),
  ('Bathroom DJ Award', 'Gapa-music basta maligo.', 14, 'all', 'all'),
  ('ML Major Award', 'Whenever, wherever, forever ML.', 15, 'all', 'all'),
  ('Interior Designer Award', 'Pinaka-chada, organized, ug aesthetic og bedspace.', 16, 'all', 'all'),
  ('Perfume Commerce Award', 'Pwede na dili maligo basta ligo sa pahumot ug alcohol.', 17, 'all', 'all'),
  ('Ghost Encounter Award', 'Dormmate nimo pero panagsa ra makit-an, murag anino.', 18, 'all', 'all'),
  ('Freshman of the Year Award', 'Voted by Bigbrods / Non-Freshmen.', 19, 'non_freshman', 'freshman'),
  ('Bigbrod of the Year Award', 'Voted by Freshmen.', 20, 'freshman', 'bigbrod');
