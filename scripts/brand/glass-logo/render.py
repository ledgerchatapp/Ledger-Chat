"""Writes every file of the logo. python3 scripts/brand/glass-logo/render.py <repository root>"""
import io, os, struct, sys
import numpy as np
from PIL import Image
from glass import *
from designs import lente, noche, plate, out8
from vector import svg
ROOT=sys.argv[1] if len(sys.argv)>1 else '.'
F={'lente':lente,'noche':noche}
def p(path): f=os.path.join(ROOT,path); os.makedirs(os.path.dirname(f),exist_ok=True); return f
def flat(c,theme):
    """48 px and below: no lips, no shadows. At that size they are noise, and the mark has to read."""
    a,b,f,g=('#262932','#3b3e48','#ffffff','#e6b243') if theme=='lente' else ('#ffffff','#d5d8e0','#0e0e11','#ffc94f')
    B=c.vgrad('#ffffff','#eceef2') if theme=='lente' else c.vgrad('#272b34','#08090b'); k=lambda d:c.cov(d)[...,None]
    for d,col in ((c.db,c.vgrad(a,b,160,660)),(c.df,lin(f)),(np.minimum(c.db,c.df),lin(g)),(c.shape('ring'),c.vgrad(a,b,360,880))): B=B*(1-k(d))+col*k(d)
    return B
def draw(theme,px,kind='icon',rounded=False):
    """kind: icon (0.84), small (0.96, heavier outline: 32 px and below), maskable (0.68), mark (no ground)."""
    scale,stroke={'icon':(.84,4.6),'small':(.96,6.6),'maskable':(.68,4.6),'mark':(1.0,4.6)}[kind]
    k=max(1,round(1100/px)) if px<1100 else 1; c=Ctx(px*k,scale,stroke); c.pd=sdf(plate_poly(),px*k); r=max(1,.11*1024/px)
    f=F[theme]
    if kind=='mark':                                  # transparent: the same drawing over two grounds, and what differs is what shows through
        a,b=('#ffffff','#c8c8c8') if theme=='lente' else ('#15171c','#3a3c41')
        A,B=f(c,r=r,ground=a),f(c,r=r,ground=b); d=(lin(a)-lin(b)).mean(); al=np.clip(1-((A-B).mean(-1)/d),0,1)
        rgb=np.clip((A-(1-al[...,None])*lin(a))/np.maximum(al[...,None],1e-3),0,1); D=np.dstack([rgb*al[...,None],al])
        q=int(px*k*.12); D=D[q:px*k-q,q:px*k-q]       # viewBox 12 12 76 76, as the flat mark
    elif px<=48: D=np.dstack([flat(c,theme),c.cov(c.pd)])
    else:                                             # a square icon has no edge of its own: the system cuts it, and lights it
        B=f(c,r=r); D=np.dstack([plate(c,B,theme=='noche',r=r) if rounded else B,c.cov(c.pd)])
    return c,D
def image(theme,px,kind='icon',rounded=False):
    c,D=draw(theme,px,kind,rounded); D=D.astype(np.float32)
    if kind=='mark': M=cv2.resize(D,(px,px),interpolation=cv2.INTER_AREA)
    elif rounded: a=D[...,3:]; M=cv2.resize(np.dstack([D[...,:3]*a,a]),(px,px),interpolation=cv2.INTER_AREA)
    else: return Image.fromarray(out8(enc(cv2.resize(D[...,:3],(px,px),interpolation=cv2.INTER_AREA))))
    rgb=enc(M[...,:3]/np.maximum(M[...,3:],1e-4)); return Image.fromarray(np.dstack([out8(rgb),(M[...,3]*255+.5).astype(np.uint8)]))
def ico(path,theme):
    data=[]; 
    for s in (16,32,48): b=io.BytesIO(); image(theme,s,'small',True).save(b,'PNG'); data.append((s,b.getvalue()))
    off=6+16*len(data); out=struct.pack('<HHH',0,1,len(data)); body=b''
    for s,b in data: out+=struct.pack('<BBBBHHII',s,s,0,0,1,32,len(b),off+len(body)); body+=b
    open(path,'wb').write(out+body)
L='public/brand/ledger-chat/logo/'
#       path, drawing, pixels, kind, rounded corners (transparent outside)
FILES=[
 ('public/apple-touch-icon.png','lente',180,'icon',False),('app/apple-icon.png','lente',180,'icon',False),
 ('public/icon-192.png','lente',192,'icon',False),('public/icon-512.png','lente',512,'icon',False),('public/icons/icon-192x192.png','lente',192,'icon',False),
 ('public/icon-maskable-192.png','lente',192,'maskable',False),('public/icon-maskable-512.png','lente',512,'maskable',False),
 ('public/favicon-16x16.png','lente',16,'small',True),('public/favicon-32x32.png','lente',32,'small',True),('public/favicon.png','lente',32,'small',True),
 ('app/icon.png','lente',192,'icon',True),
 (L+'ledger-chat-icon-1024.png','lente',1024,'icon',True),(L+'ledger-chat-icon-dark-1024.png','noche',1024,'icon',True),
 (L+'ledger-chat-mark-1024.png','lente',1024,'mark',True),(L+'ledger-chat-mark-dark-1024.png','noche',1024,'mark',True),
 ('public/brand/ledger-chat/mail/mark.png','lente',132,'icon',True),
 ('packages/ledgerchat-agent/installer/icon.png','lente',192,'icon',False),
 # dark mode, new files
 ('public/favicon-dark-32x32.png','noche',32,'small',True),
 ('public/boot-mark.webp','lente',112,'small',False),('public/boot-mark-dark.webp','noche',112,'small',False),
 # inside the app (components/shared/LedgerChatLogo.tsx), above 32 px
 (L+'app/lente-192.webp','lente',192,'icon',True),(L+'app/noche-192.webp','noche',192,'icon',True),
]
# Android's come from scripts/android/generate.mjs
if __name__=='__main__':
    for path,theme,px,kind,rounded in FILES:
        im=image(theme,px,kind,rounded); f=p(path)
        im.save(f,quality=94,method=6) if f.endswith('.webp') else im.save(f,optimize=True)
    for path in ('public/favicon.ico','packages/ledgerchat-agent/installer/icon.ico'): ico(p(path),'lente')
    for name,a in {'icon':('lente',.84,False,True,False),'icon-dark':('noche',.84,False,True,False),'icon-small':('lente',.96,True,True,False),'icon-small-dark':('noche',.96,True,True,False),'icon-maskable':('lente',.68,False,True,False),'mark':('lente',1.0,False,False,False),'mark-dark':('noche',1.0,False,False,False)}.items():
        open(p(f'{L}ledger-chat-{name}.svg'),'w').write(svg(*a,view='12 12 76 76' if 'mark' in name else '0 0 100 100'))
    for path,th in {'public/favicon.svg':'lente','app/icon.svg':'lente','public/favicon-dark.svg':'noche'}.items(): open(p(path),'w').write(svg(th,.96,True,True,True,None))
    print(len(FILES)+12,'files')
