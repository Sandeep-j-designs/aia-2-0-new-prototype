import sys, numpy as np
from PIL import Image, ImageDraw
S=sys.argv[1]; SRC='.'
# head shell ellipse (cx,cy,rx,ry), receipt box, front polygons (in front of head)
P={
 'ready':    dict(e=(205,133,108,82), r=(155,8,270,80), front=[]),
 'thinking': dict(e=(185,128,104,77), r=(125,10,245,70), front=[], blue=[(185,168,242,228)]),
 'review':   dict(e=(188,130,108,80), r=(135,8,255,72), front=[[(221,190),(239,186),(241,177),(269,175),(271,183),(292,181),(294,240),(217,240)]]),
 'answered': dict(e=(183,130,106,79), r=(120,8,240,72), front=[], blue=[(130,188,182,242)]),
}
def poly(size,pts):
    m=Image.new('L',size,0); ImageDraw.Draw(m).polygon(pts,fill=255); return np.array(m)>0
for name,p in P.items():
    im=np.array(Image.open(f'{SRC}/{name}-blank.webp').convert('RGBA')).astype(float)
    H,W=im.shape[:2]; yy,xx=np.mgrid[0:H,0:W]
    a=im[...,3]>8
    lum=im[...,:3].mean(-1)
    cx,cy,rx,ry=p['e']
    inell=((xx-cx)/(rx+7))**2+((yy-cy)/(ry+5))**2<=1
    x0,y0,x1,y1=p['r']; inrec=(xx>=x0)&(xx<=x1)&(yy>=y0)&(yy<=y1)
    front=np.zeros((H,W),bool)
    for f in p['front']: front|=poly((W,H),f)
    from PIL import ImageFilter
    for (bx0,by0,bx1,by1) in p.get('blue',[]):
        r_,g_,b_=im[...,0],im[...,1],im[...,2]
        bl=(b_-r_>25)&(b_>70)&(xx>=bx0)&(xx<=bx1)&(yy>=by0)&(yy<=by1)
        bl=np.array(Image.fromarray((bl*255).astype('uint8')).filter(ImageFilter.MaxFilter(3)))>0
        front|=bl
    # the head mask's bottom edge can catch dark torso; the visor ends well above it
    torso_top=(yy>cy+ry-22)&(lum<90)
    head=a&(inell|inrec)&~front&~torso_top
    np.save(f'{S}/split/{name}-head.npy',head); np.save(f'{S}/split/{name}-front.npy',front&a)
    dbg=im.copy(); dbg[head,0]=dbg[head,0]*0.5+127; dbg[front&a,1]=dbg[front&a,1]*0.5+127
    bg=np.full_like(dbg,255.0); al=dbg[...,3:4]/255; out=dbg[...,:3]*al+bg[...,:3]*(1-al)
    Image.fromarray(out.astype('uint8')).save(f'{S}/split/{name}-dbg.png')
row=Image.new('RGB',(384*4,384),'white')
for k,n in enumerate(P): row.paste(Image.open(f'{S}/split/{n}-dbg.png'),(384*k,0))
row.save(f'{S}/split/dbg.png')
