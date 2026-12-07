import sys,glob,os
from PIL import Image,ImageDraw
d=sys.argv[1]; fs=sorted(glob.glob(d+'/t*.jpg')); cols=int(sys.argv[2]) if len(sys.argv)>2 else 7
W,H=360,640; rows=(len(fs)+cols-1)//cols
sh=Image.new('RGB',(cols*W,rows*(H+24)),'white'); dr=ImageDraw.Draw(sh)
for i,f in enumerate(fs):
    x,y=(i%cols)*W,(i//cols)*(H+24); sh.paste(Image.open(f).resize((W,H)),(x,y+24)); dr.text((x+4,y+4),os.path.basename(f),fill='black')
sh.save(d+'/sheet.jpg',quality=88)
