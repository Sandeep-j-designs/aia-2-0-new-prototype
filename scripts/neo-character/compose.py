import sys, json
from PIL import Image, ImageDraw
S=sys.argv[1]; A=json.load(open(f'{S}/split/anchors.json'))
K={'R':'ready','T':'thinking','V':'review','A':'answered'}
RECIPES=[('idle','R','r',0,0),('reading','R','r',14,4),('drafting','R','t',18,4),('listening','R','v',-10,0),('draft','R','a',-4,-2),('failed','R','v',16,8),
 ('thinking','T','t',0,0),('typing','T','v',10,3),('paused','T','r',16,5),('partial','T','a',6,0),
 ('checking','V','r',12,3),('needs-you','V','v',0,0),('stopped','V','a',-4,0),('undone','V','t',-6,0),
 ('greet','A','r',8,0),('syncing','A','t',-6,-2),('done','A','a',0,0)]
def compose(b,h,rot,dy):
    B=K[b]; Hh=K[{'r':'R','t':'T','v':'V','a':'A'}[h]]
    out=Image.new('RGBA',(384,384),(0,0,0,0))
    out.alpha_composite(Image.open(f'{S}/split/{B}-body.png'))
    head=Image.open(f'{S}/split/{Hh}-head.png')
    ax,ay=A[Hh]; bx,by=A[B]
    # rotate around the head's own anchor, then move its anchor onto the body's
    head=head.rotate(-rot,resample=Image.BICUBIC,center=(ax,ay))
    lay=Image.new('RGBA',(384,384),(0,0,0,0)); lay.alpha_composite(head,(int(bx-ax),int(by-ay+dy))) if False else None
    off=(int(round(bx-ax)),int(round(by-ay+dy)))
    tmp=Image.new('RGBA',(384+200,384+200),(0,0,0,0)); tmp.alpha_composite(head,(100+off[0],100+off[1]))
    out.alpha_composite(tmp.crop((100,100,484,484)))
    out.alpha_composite(Image.open(f'{S}/split/{B}-front.png'))
    return out
sheet=Image.new('RGB',(220*6,250*3),'white'); d=ImageDraw.Draw(sheet)
for i,(n,b,h,r,dy) in enumerate(RECIPES):
    c=compose(b,h,r,dy); c.save(f'{S}/split/pose-{n}.png')
    bg=Image.new('RGBA',(384,384),(255,255,255,255)); bg.alpha_composite(c)
    x,y=(i%6)*220,(i//6)*250
    sheet.paste(bg.convert('RGB').resize((220,220)),(x,y)); d.text((x+10,y+224),f'{n}  {b}+{h} {r:+}°',fill='black')
sheet.save(f'{S}/split/poses.png')
