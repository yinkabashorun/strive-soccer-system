# Strive Elite VSL, the editable source

The finished videos: Google Drive folder "Strive Elite VSL" (720p copies, plus
the voice and music) and the Higgsfield library (full 1080x1920 quality,
media 9b763dc1... website and bae22996... app).

How it is made: `vsl.html` draws every frame from a clock (`window.render(t)`,
in the original Arthur timeline); `warp.json` maps that timeline onto Jasper's
voice; `render.cjs` screenshots each frame at 1080x1920 and pipes it to ffmpeg;
`both.sh` builds the voice track (vo/), mixes the music (track1.mp3), renders
and muxes the website version and the app version (`?app` drops the download step).

To render: copy this folder to a scratch directory, move img/* next to vsl.html,
put the clip frames in f/ (NOT in git: they are player footage; f/a is the
corner-flag juggling clip sent Dec 30, from 0 s, 138 frames; f/b the cross clip; f/d
IMG_0766 from 17 s; f/c1-c4 bank drill clips; all 540x960 jpgs at 30 fps), then
`bash both.sh`. Fonts: Inter. Voice: Higgsfield preset "Jasper".
