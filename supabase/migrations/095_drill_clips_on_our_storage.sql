-- =====================================================================
-- 095: THE MANUS-HOSTED DRILL CLIPS, ON OUR OWN STORAGE (Nov 28 2026)
-- =====================================================================
-- Coach Yinka, Nov 27 2026: move the drill clips still on Manus to our own
-- storage with a still for each, and point each drill at the new address.
-- Nov 28: "build it all and merge".
--
-- The clips themselves are in the repository (public/drills/<name>.mp4,
-- re-encoded silent in the house format, with public/drills/posters/
-- <name>.jpg), listed in marketing/program/drill-clips/manus-move.json.
-- This file only changes WHERE a drill's video is read from: the same
-- clip, from thestriveapp.com instead of files.manuscdn.com.
--
--   1) elite_drills.video_url        28 drills in the bank
--   2) elite_course_steps.video_url  the 14 course pages that play one of
--                                    these clips (the Dribbling
--                                    Transformation's in-app pages), one of
--                                    which (Neymar Feint) is not in the bank
--
-- NOT CHANGED HERE: elite_homework. A week already built keeps the video
-- address it was built with (the design since Sept 29 2026: a row that is
-- linked and has a video is never touched), so homework rows written before
-- this still play from Manus for as long as Manus keeps the files. Every
-- week built from now on copies the new address. Moving the old rows is a
-- change to players' records and waits on Coach Yinka's word; the statement
-- for it is at the bottom, commented out.
--
-- Run ONLY AFTER the clips are live on thestriveapp.com (the deploy of the
-- commit that carries them). Safe to run twice: a row already moved does
-- not match. Nothing is dropped; no other column changes.
-- =====================================================================

set lock_timeout = '8s';

with moved(old_url, new_url) as (
  values
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/QiblJbEqVTPozDud.mp4', 'https://thestriveapp.com/drills/eight-cone-freestyle.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/hTHXbVErXMeegCGE.mp4', 'https://thestriveapp.com/drills/figure-8-dribble.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/vwzCCVyDFkTUIZfq.mp4', 'https://thestriveapp.com/drills/inside-outside-cone-weave.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/POoQopaTzkWqvXpv.mov', 'https://thestriveapp.com/drills/la-croqueta-cone-weave.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/sSDCRAmGquYZMddQ.mp4', 'https://thestriveapp.com/drills/ronaldinho-drill.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/isWTvYFmpepwbekU.mp4', 'https://thestriveapp.com/drills/one-v-one-freestyle.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/DwIDNpPWjIfESEPa.MP4', 'https://thestriveapp.com/drills/body-feint.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/fSpCzUHlZbnqCRAW.mp4', 'https://thestriveapp.com/drills/elastico.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/cJyFfcoIukyYuKOl.MP4', 'https://thestriveapp.com/drills/la-croqueta.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/rLwklYeePleghSHY.MP4', 'https://thestriveapp.com/drills/maradona.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/NTNYbFKFgaMEpxiA.MP4', 'https://thestriveapp.com/drills/mbappe-chop.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/LUrnPLriXaIbxhDG.mp4', 'https://thestriveapp.com/drills/reverse-elastico.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/RfPrPewZZrnbhLyj.MP4', 'https://thestriveapp.com/drills/stepover.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/VRgfkQKtEbqmLcQR.mp4', 'https://thestriveapp.com/drills/freestyle-dribbling-head-up.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/nIHOyaXylnygkjXh.mp4', 'https://thestriveapp.com/drills/juggling-and-scanning.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/dxrNChwgSfObstnc.mp4', 'https://thestriveapp.com/drills/strength-bird-dog.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/XASsLiMLJawjpBRX.mp4', 'https://thestriveapp.com/drills/strength-front-plank.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/zMnrVawVawxoYIaa.mp4', 'https://thestriveapp.com/drills/strength-hip-dips.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/kVaxEjcBhXmBfZZT.mp4', 'https://thestriveapp.com/drills/strength-hollow-hold.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/tAnNpQoWsJYrgKqC.mp4', 'https://thestriveapp.com/drills/strength-long-lever-hamstring-bridge.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/dRBLlRwTFlKCghWo.mp4', 'https://thestriveapp.com/drills/strength-mountain-climbers.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/wAhgBiwlnFHDuqKO.mp4', 'https://thestriveapp.com/drills/strength-single-leg-bridge.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/lzfuptaDxrzAlSDl.mp4', 'https://thestriveapp.com/drills/strength-single-leg-rdl.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/iTTaUnbJOdBXtean.mp4', 'https://thestriveapp.com/drills/strength-six-inches.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/GGGkNiGShpczGJxb.mp4', 'https://thestriveapp.com/drills/strength-split-squat.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/jtSJoloLXZrjqGSH.mp4', 'https://thestriveapp.com/drills/strength-toe-touch-crunch.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/UOGXsTHPArhaGLDS.mp4', 'https://thestriveapp.com/drills/strength-v-ups.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/aciVgCanyJaHdvSs.mp4', 'https://thestriveapp.com/drills/strength-wall-sit.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/oFUpYSVfdHkZMtUl.MP4', 'https://thestriveapp.com/drills/neymar-feint-course.mp4')
)
update public.elite_drills d
   set video_url = moved.new_url
  from moved
 where d.video_url = moved.old_url;

with moved(old_url, new_url) as (
  values
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/QiblJbEqVTPozDud.mp4', 'https://thestriveapp.com/drills/eight-cone-freestyle.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/hTHXbVErXMeegCGE.mp4', 'https://thestriveapp.com/drills/figure-8-dribble.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/vwzCCVyDFkTUIZfq.mp4', 'https://thestriveapp.com/drills/inside-outside-cone-weave.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/POoQopaTzkWqvXpv.mov', 'https://thestriveapp.com/drills/la-croqueta-cone-weave.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/sSDCRAmGquYZMddQ.mp4', 'https://thestriveapp.com/drills/ronaldinho-drill.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/isWTvYFmpepwbekU.mp4', 'https://thestriveapp.com/drills/one-v-one-freestyle.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/DwIDNpPWjIfESEPa.MP4', 'https://thestriveapp.com/drills/body-feint.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/fSpCzUHlZbnqCRAW.mp4', 'https://thestriveapp.com/drills/elastico.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/cJyFfcoIukyYuKOl.MP4', 'https://thestriveapp.com/drills/la-croqueta.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/rLwklYeePleghSHY.MP4', 'https://thestriveapp.com/drills/maradona.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/NTNYbFKFgaMEpxiA.MP4', 'https://thestriveapp.com/drills/mbappe-chop.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/LUrnPLriXaIbxhDG.mp4', 'https://thestriveapp.com/drills/reverse-elastico.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/RfPrPewZZrnbhLyj.MP4', 'https://thestriveapp.com/drills/stepover.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/VRgfkQKtEbqmLcQR.mp4', 'https://thestriveapp.com/drills/freestyle-dribbling-head-up.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/nIHOyaXylnygkjXh.mp4', 'https://thestriveapp.com/drills/juggling-and-scanning.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/dxrNChwgSfObstnc.mp4', 'https://thestriveapp.com/drills/strength-bird-dog.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/XASsLiMLJawjpBRX.mp4', 'https://thestriveapp.com/drills/strength-front-plank.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/zMnrVawVawxoYIaa.mp4', 'https://thestriveapp.com/drills/strength-hip-dips.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/kVaxEjcBhXmBfZZT.mp4', 'https://thestriveapp.com/drills/strength-hollow-hold.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/tAnNpQoWsJYrgKqC.mp4', 'https://thestriveapp.com/drills/strength-long-lever-hamstring-bridge.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/dRBLlRwTFlKCghWo.mp4', 'https://thestriveapp.com/drills/strength-mountain-climbers.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/wAhgBiwlnFHDuqKO.mp4', 'https://thestriveapp.com/drills/strength-single-leg-bridge.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/lzfuptaDxrzAlSDl.mp4', 'https://thestriveapp.com/drills/strength-single-leg-rdl.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/iTTaUnbJOdBXtean.mp4', 'https://thestriveapp.com/drills/strength-six-inches.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/GGGkNiGShpczGJxb.mp4', 'https://thestriveapp.com/drills/strength-split-squat.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/jtSJoloLXZrjqGSH.mp4', 'https://thestriveapp.com/drills/strength-toe-touch-crunch.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/UOGXsTHPArhaGLDS.mp4', 'https://thestriveapp.com/drills/strength-v-ups.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/aciVgCanyJaHdvSs.mp4', 'https://thestriveapp.com/drills/strength-wall-sit.mp4'),
    ('https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/oFUpYSVfdHkZMtUl.MP4', 'https://thestriveapp.com/drills/neymar-feint-course.mp4')
)
update public.elite_course_steps s
   set video_url = moved.new_url
  from moved
 where s.video_url = moved.old_url;

-- WAITS ON COACH YINKA'S WORD (players' homework rows; the link only):
--
-- with moved(old_url, new_url) as ( values ...the same list... )
-- update public.elite_homework h
--    set video_url = moved.new_url
--   from moved
--  where h.video_url = moved.old_url;
