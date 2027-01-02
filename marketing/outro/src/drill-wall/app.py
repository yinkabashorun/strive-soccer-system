# The app pictures the camera flies into. python3 app.py <folder of App Store size screenshots from the app-screens branch>
import sys,os
from PIL import Image,ImageDraw,ImageFilter
S=sys.argv[1]+'/';D=os.path.dirname(os.path.abspath(__file__))+'/img/';os.makedirs(D,exist_ok=True)
def tile(src,out,a,b,W,y,card=False):
    im=Image.open(S+src).convert('RGB');im=im.crop((0,int(a*im.height),im.width,int(b*im.height)));im=im.resize((W,round(im.height*W/im.width)),Image.LANCZOS);x=(1080-W)//2
    bg=Image.new('RGB',(1080,1920),(16,15,13));g=Image.new('L',(1080,1920),0);ImageDraw.Draw(g).ellipse((-100,250,1180,1600),fill=150);bg.paste((84,68,36),(0,0),g.filter(ImageFilter.GaussianBlur(220)))
    h=im.height if card else 2400;f=Image.new('L',(1080,1920),0);ImageDraw.Draw(f).rounded_rectangle((x-8,y-8,x+W+8,y+h+8),70,fill=255);bg.paste((66,61,51),(0,0),f)
    m=Image.new('L',im.size,0);ImageDraw.Draw(m).rounded_rectangle((0,0,W-1,h-1),62,fill=255);bg.paste(im,(x,y),m);bg.save(D+out,quality=93)
tile('14-week.png','week.jpg',.075,1,900,520);tile('14b-courses.png','courses.jpg',.075,1,900,520);tile('49-train-week.png','friends.jpg',.541,.852,900,620,True)
