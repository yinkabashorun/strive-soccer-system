-- 124: the shooting course, and the first three Shooting drills in the bank
-- (Jan 2 2027, Coach Yinka: "Create a shooting course to our level of
-- organization"; "Do everything 3x 5 on each foot"; named by him Jan 1).
--
-- Each drill is one clip: the right foot, then the left (the dribble was
-- filmed with the right foot only). Ordinary bank drills, not course-only,
-- so a player who asked for shooting gets them in the week; they were
-- filmed at a goal and go only to a player who has one (needs_goal).
-- Run after the clips are live. Adds rows only; safe to run twice.

do $$
declare
  cid uuid;
  placed int;
begin
  insert into public.elite_drills (pillar, title, how, reps, minutes, cues, needs_wall, active, sort, video_url, small_space, opt_in, needs_goal, level)
  select v.* from (values
    ('Shooting', 'Shooting: Touch past the cones, shoot',
     'Set three cones in a line just outside the box. Start with the ball a few steps behind them. Push the ball past one side with one touch, catch up to it and shoot. Go past the right side to shoot with your right foot, and the left side to shoot with your left foot.',
     '3 x 5 each foot', 8,
     'One touch past the cones, out in front of you. Plant beside the ball, strike through the middle with your laces.',
     false, true, 100, 'https://thestriveapp.com/drills/shooting-touch-past-and-shoot.mp4', false, false, true, 1),
    ('Shooting', 'Shooting: Out of the air, shoot',
     'Make a small square with four cones at the edge of the box. Stand in it and kick the ball up above your head. Bring it down with your first touch, push it out of the square with the next one, and shoot before it stops rolling.',
     '3 x 5 each foot', 10,
     'Eyes on the ball all the way down. Soft foot on the first touch. Push the ball toward the goal, not to the side.',
     false, true, 110, 'https://thestriveapp.com/drills/shooting-out-of-the-air.mp4', false, false, true, 2),
    ('Shooting', 'Shooting: Dribble through the cones, shoot',
     'Scatter cones just outside the box. Dribble through them with small touches, push the ball out of the last cones and shoot. Do all five with your right foot, then all five with your left.',
     '3 x 5 each foot', 10,
     'Small touches in the cones, one bigger touch out of them. Look at the goal before you shoot.',
     false, true, 120, 'https://thestriveapp.com/drills/shooting-dribble-through-and-shoot.mp4', false, false, true, 2)
  ) as v(pillar, title, how, reps, minutes, cues, needs_wall, active, sort, video_url, small_space, opt_in, needs_goal, level)
  where not exists (select 1 from public.elite_drills d where d.title = v.title);

  insert into public.elite_courses (slug, name, subtitle, intro, kind, active, sort, cover_url)
  select 'shooting', 'Shooting from Distance & Finishing in the Box', 'Score with either foot.',
    E'Every drill is 3 sets of 5 on each foot.\nYou need a goal and a few cones. Bring every ball you have.\nPick your corner before you start, then hit it.',
    'drill', true, 18, '/courses/shooting.jpg'
  where not exists (select 1 from public.elite_courses where slug = 'shooting');

  select id into cid from public.elite_courses where slug = 'shooting';
  if not exists (select 1 from public.elite_course_steps where course_id = cid) then
    insert into public.elite_course_steps (course_id, level_no, level_name, drill_id, cue, sort)
    select cid, v.n, v.level_name, d.id, v.cue, 10
    from (values
      (1, 'One touch, then shoot', 'Shooting: Touch past the cones, shoot', 'Your touch sets up the shot. Get it out in front of you.'),
      (2, 'Out of the air', 'Shooting: Out of the air, shoot', 'Kill the ball first. Then push it toward the goal.'),
      (3, 'Off the dribble', 'Shooting: Dribble through the cones, shoot', 'Small touches in the cones, one big touch out.')
    ) as v(n, level_name, title, cue)
    join public.elite_drills d on d.title = v.title;
  end if;

  select count(*) into placed from public.elite_course_steps where course_id = cid;
  if placed < 3 then
    raise exception 'Shooting course has % steps, expected 3', placed;
  end if;
end $$;
