-- 124: the shooting course, and the first four Shooting drills in the bank
-- (Jan 2 2027, Coach Yinka: "Create a shooting course to our level of
-- organization"; "Do everything 3x 5 on each foot"; named by him Jan 1).
--
-- The first drill is two, one from each side (his word). Out of the air is
-- one clip, right foot then left; the dribble was filmed right-footed only. Ordinary bank drills, not course-only,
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
    ('Shooting', 'Shooting: Touch past the cones, right side',
     'Set three cones in a line just outside the box. Start with the ball a few steps behind them. Push the ball past the right side of the cones with one touch, catch up to it and shoot with your right foot.',
     '3 x 5, right foot', 5,
     'One touch past the cones, out in front of you. Plant beside the ball, strike through the middle with your laces.',
     false, true, 100, 'https://thestriveapp.com/drills/shooting-touch-past-right-side.mp4', false, false, true, 1),
    ('Shooting', 'Shooting: Touch past the cones, left side',
     'Set three cones in a line just outside the box. Start with the ball a few steps behind them. Push the ball past the left side of the cones with one touch, catch up to it and shoot with your left foot.',
     '3 x 5, left foot', 5,
     'One touch past the cones, out in front of you. Plant beside the ball, strike through the middle with your laces.',
     false, true, 105, 'https://thestriveapp.com/drills/shooting-touch-past-left-side.mp4', false, false, true, 1),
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
    select cid, v.n, v.level_name, d.id, v.cue, v.sort
    from (values
      (1, 'One touch, then shoot', 'Shooting: Touch past the cones, right side', 'Push it past the right side. Shoot with your right foot.', 10),
      (1, 'One touch, then shoot', 'Shooting: Touch past the cones, left side', 'Push it past the left side. Shoot with your left foot.', 20),
      (2, 'Out of the air', 'Shooting: Out of the air, shoot', 'Kill the ball first. Then push it toward the goal.', 10),
      (3, 'Off the dribble', 'Shooting: Dribble through the cones, shoot', 'Small touches in the cones, one big touch out.', 10)
    ) as v(n, level_name, title, cue, sort)
    join public.elite_drills d on d.title = v.title;

    -- The two tutorials: a coach talking, the only videos with sound, in
    -- their own part at the bottom (his word)
    -- (lib/elite/courses.ts hasVoice). The words are what he says.
    insert into public.elite_course_steps (course_id, level_no, level_name, title, body, video_url, sort) values
      (cid, 4, 'Tutorials', 'How to strike a volley',
       E'THREE THINGS TO REMEMBER\nGet your chest over the ball.\nStrike it with your laces.\nWrap your hips around the ball, toward your target.\n\nPRACTICE IT\nHave a partner toss you the ball. 3 sets of 5 on each foot.',
       'https://thestriveapp.com/drills/tutorial-volley.mp4', 10),
      (cid, 4, 'Tutorials', 'How to score with your head',
       E'HEAD IT ON GOAL\nHit it with your forehead. Keep your eyes on your target and use your arms to guide you.\n\nTOO FAR OUT TO SCORE?\nHead the ball back into a dangerous area so a teammate can finish it.\n\nPRACTICE IT\nHave a partner toss you the ball. 3 sets of 5.\n\nYOUNGER PLAYERS\n10 or younger? Skip this one for now. 11 to 13? Keep it to a few headers in practice, and ask your club coach.',
       'https://thestriveapp.com/drills/tutorial-heading.mp4', 20);
  end if;

  select count(*) into placed from public.elite_course_steps where course_id = cid;
  if placed < 6 then
    raise exception 'Shooting course has % steps, expected 6', placed;
  end if;
end $$;
