import sys
from PIL import Image,ImageDraw
d,out,*fs=sys.argv[1:]
sh=Image.new('RGB',(390*len(fs),664),'white')
for i,f in enumerate(fs):
  im=Image.open(f'{d}/{f}.jpg').resize((390,664)); dr=ImageDraw.Draw(im)
  for y in range(0,664,25): dr.line([(0,y),(12 if y%50 else 30,y)],fill=(255,0,0),width=2); dr.text((32,y-6),str(y),fill=(255,60,60)) if y%50==0 else None
  for x in range(0,390,50): dr.line([(x,652),(x,664)],fill=(0,160,255),width=2); dr.text((x+2,640),str(x),fill=(0,160,255))
  dr.text((150,4),f,fill=(255,255,0)); sh.paste(im,(i*390,0))
sh.save(out)
