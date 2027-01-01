from glass import *
def vg(c,a,b,y0,y1): return c.vgrad(a,b,y0,y1)
def bands(c): return tuple((T((0,a),c.K)[1],T((0,b),c.K)[1]) for a,b in ((14.5,62),(34,86),(38,52.5)))
HI=lin('#ffe6a3')
def lente(c,m='light',r=1,ground=None):
    """2. The front bubble is a thick clear lens; the gold is the light that crosses both."""
    dk=m=='dark'; YB,YF,YG=bands(c)
    BG=(c.vgrad('#23262e','#0d0e11') if dk else c.vgrad('#ffffff','#eceef2')) if ground is None else c.vgrad(ground,ground)
    a,b=('#ffffff','#d4d7dd') if dk else ('#252832','#0d0e13')
    q=2. if dk else 1; cool=(np.array([.66,.76,.96],np.float32) if ground is None else np.full(3,.78,np.float32)) if not dk else None
    sh=[(20,28,'#1a1c24',.28*q),(5,6,'#0b0c0f',.14*q)]
    B=c.glass(BG,c.db,vg(c,a,b,*YB),op=(.992,.93) if not dk else (.98,.86),opy=YB,rim=8.5*r,top=1.05,bot=.45,side=.05,dark=.35,thin=.34 if not dk else .2,tw=20,refr=26,rw=40,absorb=cool,caust=0,shadow=sh,knock=.5)
    S=BG*(1.0 if not dk else .72)
    gp=c.goldpaint(('#fbd877','#e6ad38','#c08414'))
    gl=np.clip(G(c.cov(c.db),38,c.S),0,1)[...,None]
    S=S*(1-gl)+S*gl*lin('#ffd573') if not dk else S+gl*lin('#e0a02a')*.30
    S=c.glass(S,c.db,gp,rim=10*r,top=0,bot=.95,side=.30,dark=.06,caust=.75,cc=HI,spec=(1,.96,.84),sheen=.16,opy=YG)
    L=c.glass(S,c.df,None,dr=c.shape('lens'),rim=10,top=0,bot=0,side=0,dark=0,refr=54,rw=84,disp=.035)
    k=c.cov(c.df)[...,None]; B=B*(1-k)+L*k
    d=c.shape('lens'); gx,gy=c.grad(d,1.5); p=np.clip(d,0,None)
    up=np.exp(-p/24)*np.clip(gy,0,1); lo=np.exp(-p/16)*np.clip(-gy,0,1); sd=np.exp(-p/16)*np.abs(gx)
    B=B*(1-((.30 if not dk else .45)*up+.10*sd)*k[...,0])[...,None]
    w=((lo*(.75 if not dk else .10))*k[...,0])[...,None]; B=B*(1-w)+w
    B=c.glass(B,c.shape('ring'),vg(c,a,b,*YF),op=(.975,.94) if not dk else (.95,.88),opy=YF,rim=8*r,top=1.05,bot=.45,side=.05,dark=.35,thin=.30 if not dk else .2,tw=8,refr=10,rw=20,absorb=cool,shadow=[(18,24,'#1a1c24',.26*q),(4,5,'#0b0c0f',.20*q)],knock=.4)
    return B
def noche(c,m='light',r=1,ground=None):
    """3. Frosted milk glass over ink; the gold is the lamp."""
    YB,YF,YG=bands(c)
    BG=c.vgrad('#272b34','#08090b') if ground is None else c.vgrad(ground,ground)
    if ground is None: BG=BG+np.exp(-(((c.X-520)/270)**2+((c.Y-480)/210)**2))[...,None]*lin('#e6a62e')*.085
    lamp=c.cov(c.shape('gold'))
    B=c.glass(BG,c.db,vg(c,'#ffffff','#d9dbe3',*YB),op=(.985,.74),opy=YB,rim=11*r,top=1.1,bot=.8,side=.2,dark=.22,blur=16,shadow=[(20,28,'#000000',.55),(5,6,'#000000',.35)])
    F=c.glass(BG,c.df,vg(c,'#15171d','#0c0d11',*YF),op=(.55,.8) if ground is None else (.94,.97),opy=YF,rim=8,top=0,bot=0,side=0,dark=0)
    F=F+G(lamp,44,c.S)[...,None]*lin('#ffae22')*(.50 if m=='light' else .36)+G(lamp,14,c.S)[...,None]*lin('#ffb93c')*.16
    gp=c.goldpaint(('#ffe194','#f2b63c','#d98f16'))
    F=c.glass(F,c.shape('goldfull'),gp,dr=c.db,rim=12*r,top=0,bot=1.1,side=.5,dark=0,caust=.9,cc=lin('#ffe08c'),spec=(1,.97,.86),sheen=.22,opy=YG,bloom=.10)
    k=c.cov(c.df)[...,None]; B=B*(1-k)+F*k
    B=c.glass(B,c.shape('ring'),vg(c,'#ffffff','#d5d8e0',*YF),op=(.985,.80),opy=YF,rim=10*r,top=1.1,bot=.8,side=.2,dark=.22,blur=14,shadow=[(14,18,'#000000',.5),(3,4,'#000000',.4)])
    w=np.maximum(c.cov(c.shape('ring')),c.cov(c.db)*(1-c.cov(c.df)))[...,None]   # milk glass drinks the lamp's light
    return B*(1-w*np.clip(G(lamp,24,c.S)*1.15,0,1)[...,None]*np.array([0,.17,.58],np.float32))
def plate(c,B,dark=False,r=1):
    gx,gy=c.grad(c.pd,.8); p=np.exp(-np.clip(c.pd,0,None)/(1.5*r))
    E=(p*(np.clip(gy,0,1)*(.9 if not dark else .34)+np.clip(-gy,0,1)*(.7 if not dark else .20)+np.abs(gx)*(.3 if not dark else .10)))[...,None]
    return B*(1-E)+E
def init(N):
    c=Ctx(N); c.pd=sdf(plate_poly(),N); return c
rng=np.random.default_rng(7)
def out8(o):
    n=(rng.random(o.shape[:2])-rng.random(o.shape[:2]))[...,None]*.5/255
    return (np.clip(o+n,0,1)*255+.5).astype(np.uint8)
def rgba(c,B):
    k=c.cov(c.pd); return np.dstack([out8(enc(B)),(k*255+.5).astype(np.uint8)])
def save(fn,c,B,ground=.80):
    k=c.cov(c.pd)[...,None]; o=out8(enc(B)*k+ground*(1-k)); cv2.imwrite(fn,o[...,::-1]); return o
