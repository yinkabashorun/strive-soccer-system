set -e
for v in web app; do
 if [ $v = web ]; then D=79.49; Q=""; else D=76.5; Q="?app"; fi
 (cd vo2 && ffmpeg -v error -y -i s1.mp3 -i s2x.wav -i s3.mp3 -i s4$v.mp3 -filter_complex "[0]adelay=0|0[a];[1]adelay=21250|21250[b];[2]adelay=40200|40200[c];[3]atempo=1.05,adelay=57850|57850[d];[a][b][c][d]amix=inputs=4:normalize=0,apad,atrim=0:$D[v]" -map "[v]" -ac 2 -ar 44100 ../vo_$v.wav)
 ffmpeg -v error -y -i track1.mp3 -filter_complex "[0]atrim=0:60,asetpts=N/SR/TB[a];[0]atrim=22:70,asetpts=N/SR/TB[b];[a][b]acrossfade=d=3[m];[m]atrim=0:$D,afade=t=out:st=$(echo "$D-3"|bc):d=3[o]" -map "[o]" -ar 44100 -ac 2 music_$v.wav
 ffmpeg -v error -y -i vo_$v.wav -i music_$v.wav -filter_complex "[1]volume=0.32[m];[m][0]sidechaincompress=threshold=0.04:ratio=3:attack=15:release=300[md];[0][md]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5[o]" -map "[o]" -ar 44100 mix_$v.wav
 Q="$Q" NODE_PATH=$(npm root -g) node render.cjs $D 0 video_$v.mp4 > render_$v.log 2>&1
 ffmpeg -v error -y -i video_$v.mp4 -i mix_$v.wav -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart strive-pro-vsl-$v.mp4
 cp strive-pro-vsl-$v.mp4 /home/user/strive-soccer-system/marketing/vsl/strive-pro-60/strive-elite-vsl-$v.mp4
done
echo done
