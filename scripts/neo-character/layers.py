import sys, json, numpy as np
from PIL import Image
S=sys.argv[1]
E={'ready':(205,133,108,82),'thinking':(185,128,104,77),'review':(188,130,108,80),'answered':(183,130,106,79)}
anch={}
for n,(cx,cy,rx,ry) in E.items():  # ready first: it patches the others
    im=np.array(Image.open(f'{n}-blank.webp').convert('RGBA'))
    head=np.load(f'{S}/split/{n}-head.npy'); front=np.load(f'{S}/split/{n}-front.npy')
    H,W=head.shape; yy,xx=np.mgrid[0:H,0:W]
    def layer(m):
        o=im.copy(); o[~m,3]=0; return o
    body=~head&~front
    # shell slivers just outside the head outline: light, grey, above the neck, near the head
    from PIL import ImageFilter
    near=np.array(Image.fromarray((head*255).astype('uint8')).filter(ImageFilter.MaxFilter(25)))>0
    rgb=im[...,:3].astype(int)
    shell=(rgb.min(-1)>120)&(rgb.max(-1)-rgb.min(-1)<40)
    soft=(im[...,3]<200)
    dark=rgb.mean(-1)<75
    body&=~(near&(yy<cy+ry+6)&(shell|soft))
    # the head's contact shadow: a dark ledge just outside the head, above the shoulders
    body&=~(near&(yy<cy+ry+5)&dark)
    # specks left behind: drop small islands (the baked motion lines are bigger)
    from collections import deque
    lab=np.zeros(body.shape,int); cur=0; sizes={}
    ys_,xs_=np.nonzero(body&(im[...,3]>8))
    for y0,x0 in zip(ys_,xs_):
        if lab[y0,x0]: continue
        cur+=1; q=deque([(y0,x0)]); lab[y0,x0]=cur; n_=0
        while q:
            y1,x1=q.popleft(); n_+=1
            for y2,x2 in ((y1+1,x1),(y1-1,x1),(y1,x1+1),(y1,x1-1)):
                if 0<=y2<384 and 0<=x2<384 and not lab[y2,x2] and body[y2,x2] and im[y2,x2,3]>8:
                    lab[y2,x2]=cur; q.append((y2,x2))
        sizes[cur]=n_
    small=[k for k,v in sizes.items() if v<60]
    body&=~np.isin(lab,small)
    b=layer(body)
    # a smooth neck behind the body, so a tilted or raised head never shows a gap
    from PIL import ImageDraw as _D
    nk=Image.new('RGBA',(384*4,384*4),(0,0,0,0)); d=_D.Draw(nk)
    nx,ny=cx*4,(cy+ry-6)*4
    d.rounded_rectangle([nx-34*4,ny-26*4,nx+34*4,ny+22*4],radius=22*4,fill=(34,40,64,255))
    nk=nk.resize((384,384),Image.LANCZOS)
    bb=Image.fromarray(b); under=Image.new('RGBA',(384,384),(0,0,0,0)); under.alpha_composite(nk); under.alpha_composite(bb)
    b=np.array(under)
    if n=='answered':  # the sparkle is redrawn live
        sp=(xx>280)&(xx<315)&(yy>50)&(yy<95); b[sp,3]=0
    Image.fromarray(b).save(f'{S}/split/{n}-body.png')
    hd=layer(head)
    if front.any():
        # the hand or clipboard left a hole in the head: fill it from the head's
        # own pixels around it, onion-peel, then smooth (within the shell outline)
        hole=front&(((xx-cx)/(rx+2))**2+((yy-cy)/(ry-2))**2<=1)
        known=(hd[...,3]>200)&~hole
        val=hd.astype(float); val[~known]=0
        todo=hole.copy()
        while todo.any():
            acc=np.zeros_like(val); cnt=np.zeros(todo.shape)
            for dy_,dx_ in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,-1),(1,-1),(-1,1)):
                sv=np.roll(np.roll(val,dy_,0),dx_,1); sk=np.roll(np.roll(known,dy_,0),dx_,1)
                acc+=sv*sk[...,None]; cnt+=sk
            edge=todo&(cnt>0)
            if not edge.any(): break
            val[edge]=acc[edge]/cnt[edge][:,None]; known|=edge; todo&=~edge
        for _ in range(6):
            sm=sum(np.roll(np.roll(val,a_,0),b_,1) for a_ in (-1,0,1) for b_ in (-1,0,1))/9
            val[hole]=sm[hole]
        val[hole,3]=255
        hd=val.clip(0,255).astype('uint8')
    Image.fromarray(hd).save(f'{S}/split/{n}-head.png')
    Image.fromarray(layer(front)).save(f'{S}/split/{n}-front.png')
    anch[n]=(cx,cy+ry)
json.dump(anch,open(f'{S}/split/anchors.json','w'))
print(anch)
