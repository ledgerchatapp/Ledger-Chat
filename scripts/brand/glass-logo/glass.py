"""
The glass drawings of the Ledger Chat logo: "Lente" (light, the default) and "Noche" (dark mode).

The outline is the official one, point for point (grid 100 x 100: docs/BRAND_ICON.md). Only the material changes. Every
file is rendered at its own size: nothing is scaled down from a larger PNG.

    pip install numpy opencv-python-headless numba pillow
    python3 scripts/brand/glass-logo/render.py <repository root>

What it writes, and where, is the table FILES at the end of render.py.
"""
import numpy as np, cv2, math
from numba import njit, prange
def T(p,K): return ((p[0]-50)*K+512,(p[1]-50)*K+512)
def arc(c,r,a0,a1,n=40): return [(c[0]+r*math.cos(math.radians(a0+(a1-a0)*i/n)),c[1]+r*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
def quad(p0,p1,p2,n=16): return [((1-t)**2*p0[0]+2*(1-t)*t*p1[0]+t*t*p2[0],(1-t)**2*p0[1]+2*(1-t)*t*p1[1]+t*t*p2[1]) for t in [i/n for i in range(n+1)]]
BACK=arc((51,26.5),12,-90,0)+arc((51,40.5),12,0,90)+[(39.5,52.5),(26.27,62.20)]+quad((26.27,62.20),(24.5,63.5),(25.25,61.43))+[(28.5,52.5)]+arc((27,40.5),12,90,180)+arc((27,26.5),12,180,270)
FRONT=arc((73,48.5),12,-90,0)+arc((73,62.5),12,0,90)+[(71.5,74.5),(74.75,83.43)]+quad((74.75,83.43),(75.5,85.5),(73.73,84.20))+[(60.5,74.5)]+arc((49,62.5),12,90,180)+arc((49,48.5),12,180,270)
@njit(parallel=True,fastmath=True)
def sdf(P,N):
    s=1024.0/N; out=np.empty((N,N),np.float32); m=len(P)
    for j in prange(N):
        y=(j+.5)*s
        for i in range(N):
            x=(i+.5)*s; best=1e18; ins=False
            for k in range(m):
                x0,y0=P[k]; x1,y1=P[(k+1)%m]
                ex=x1-x0; ey=y1-y0; L=ex*ex+ey*ey
                if L<1e-12: continue
                t=((x-x0)*ex+(y-y0)*ey)/L
                t=0. if t<0 else (1. if t>1 else t)
                dx=x-x0-t*ex; dy=y-y0-t*ey; q=dx*dx+dy*dy
                if q<best: best=q
                if (y0>y)!=(y1>y) and x<(x1-x0)*(y-y0)/(y1-y0)+x0: ins=not ins
            d=math.sqrt(best); out[j,i]=d if ins else -d
    return out
def lin(h):
    h=h.lstrip('#'); c=np.array([int(h[i:i+2],16)/255 for i in (0,2,4)]); return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4).astype(np.float32)
def enc(a):
    a=np.clip(a,0,1); return np.where(a<=.0031308,a*12.92,1.055*np.power(np.maximum(a,1e-9),1/2.4)-.055)
def ss(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def G(a,s,S):
    s=s*S
    if s<.3: return a
    if s>12:
        f=int(min(8,s//5)); h,w=a.shape[:2]
        b=cv2.resize(a,(max(8,w//f),max(8,h//f)),interpolation=cv2.INTER_AREA)
        b=cv2.GaussianBlur(b,(0,0),s/f,borderType=cv2.BORDER_REPLICATE)
        return cv2.resize(b,(w,h),interpolation=cv2.INTER_CUBIC)
    return cv2.GaussianBlur(a,(0,0),s,borderType=cv2.BORDER_REPLICATE)
class Ctx:
    def __init__(s,N,scale=.84,stroke=4.6):
        K=s.K=10.24*scale; s.N=N; s.S=N/1024; s.q=scale/.84
        s.db=sdf(np.array([T(p,K) for p in BACK]),N); s.df=sdf(np.array([T(p,K) for p in FRONT]),N)
        s.hw=stroke/2*K
        yy,xx=np.mgrid[0:N,0:N].astype(np.float32); s.X=(xx+.5)/s.S; s.Y=(yy+.5)/s.S; s.xx=xx; s.yy=yy
        s.g={}
    def shape(s,name,hw=None):
        hw=hw or s.hw
        if name=='back': return s.db
        if name=='front': return s.df+hw
        if name=='lens': return s.df-hw
        if name=='ring': return hw-np.abs(s.df)
        if name=='gold': return np.minimum(s.db,s.df-hw)
        if name=='goldfull': return np.minimum(s.db,s.df)
    def grad(s,d,sm):
        gy=cv2.Sobel(d,cv2.CV_32F,0,1,ksize=3)/8*s.S; gx=cv2.Sobel(d,cv2.CV_32F,1,0,ksize=3)/8*s.S
        return G(gx,sm,s.S),G(gy,sm,s.S)
    def cov(s,d): return np.clip(d*s.S+.5,0,1)
    def vgrad(s,a,b,y0=0,y1=1024):
        t=np.clip((s.Y-y0)/(y1-y0),0,1)[...,None]; return lin(a)*(1-t)+lin(b)*t
    def goldpaint(s,stops=('#f5d57f','#ddab3d','#b27e1b')):
        # the exact gradient of the official file: objectBoundingBox of the front bubble
        x0,y0=T((37,36.5),s.K); x1,y1=T((85,85.0),s.K); u=(s.X-x0)/(x1-x0); v=(s.Y-y0)/(y1-y0)
        t=np.clip(((u-.1)*.8+v*1.0)/(.64+1),0,1)
        cols=[enc(lin(c)) for c in stops]
        a=np.clip(t/.48,0,1)[...,None]; b=np.clip((t-.48)/.52,0,1)[...,None]
        c=np.where(t[...,None]<.48,cols[0]*(1-a)+cols[1]*a,cols[1]*(1-b)+cols[2]*b).astype(np.float32)
        return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4).astype(np.float32)
    def glass(s,B,d,color=None,op=(1,1),opy=None,rim=9,top=1.,bot=.4,side=.12,dark=.35,refr=0,rw=40,disp=.06,blur=0,absorb=None,
              shadow=None,knock=.0,sm=.8,bloom=0,caust=0,sheen=0,clip=None,spec=(1,1,1),dr=None,rimclip=None,cc=None,thin=0,tw=14):
        S=s.S; c=s.cov(d)
        if clip is not None: c=c*clip
        if shadow:
            for (dy,sg,col,al) in shadow:
                M=np.float32([[1,0,0],[0,1,dy*S]]); m=cv2.warpAffine(c,M,(s.N,s.N)); m=G(m,sg,S)*al
                m=(m*(1-knock*c))[...,None]; B=B*(1-m)+B*lin(col)*m if col!='#000000' else B*(1-m)
        if dr is not None: d=dr
        gx,gy=s.grad(d,sm)
        t=np.clip(d/rim,0,1); st=1-t                       # sin(tilt), circular lip
        nx=-gx*st; ny=-gy*st; nz=np.sqrt(np.clip(1-nx*nx-ny*ny,0,1))
        under=B
        if blur: under=G(B,blur,S)
        if refr:
            tr=np.clip(d/rw,0,1); q=(1-tr); q=q*q*(1.2-.2*q)
            gx2,gy2=s.grad(d,sm*3); ch=[]
            for i,k in enumerate((1-disp,1,1+disp)):
                mx=(s.xx+gx2*q*refr*k*S).astype(np.float32); my=(s.yy+gy2*q*refr*k*S).astype(np.float32)
                ch.append(cv2.remap(under[...,i],mx,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE))
            under=np.clip(np.stack(ch,-1),0,None)
        if absorb is not None: under=under*absorb
        if color is None: body=under
        else:
            y0,y1=opy or (0,1024); k=np.clip((s.Y-y0)/(y1-y0),0,1); o=(op[0]*(1-k)+op[1]*k)[...,None]
            if thin: o=o*(1-thin*(.55+.45*np.clip(-gy,-1,1))*np.exp(-np.clip(d,0,None)/tw))[...,None]
            body=under*(1-o)+color*o
        if sheen:
            y0,y1=opy or (0,1024); k=np.clip((s.Y-y0)/(y1-y0),0,1); body=body+(1-body)*(sheen*(1-k)**2)[...,None]
        ry=-2*nz*ny; rx=2*nz*nx                            # light from straight above
        hor=np.exp(-(rx/.62)**2)
        face=ss(.60,.74,nz)                                # past 45 degrees the lip sees the dark horizon
        E=(top*ss(.30,.60,ry)*hor + bot*ss(.34,.66,-ry)*hor + side*ss(.45,.8,np.abs(rx)))*face
        edge=ss(.66,.95,np.sqrt(nx*nx+ny*ny))
        body=body*(1-dark*edge)[...,None]
        if caust:
            # light that entered from above gathers on the lower inner lip
            w=np.exp(-((d-rim*1.2)/(rim*3.2))**2)*np.clip(gy*-1,0,1)**1.5; w=G(w.astype(np.float32),rim*.5,S); k2=np.clip(w*caust,0,1)[...,None]; body=body*(1-k2)+k2*np.array(cc if cc is not None else spec,np.float32)
        if rimclip is not None: E=E*rimclip
        E=np.clip(E,0,1.6)[...,None]; out=body*(1-np.clip(E,0,1)*.96)+np.array(spec,np.float32)*E
        if bloom: 
            b=G((E[...,0]*c),7,S)[...,None]*bloom; B=B+b*np.array(spec,np.float32); out=out+b*np.array(spec,np.float32)*.6
        return B*(1-c[...,None])+out*c[...,None]

def cub(a,b,c,d,n=24): return [tuple((1-t)**3*a[k]+3*(1-t)**2*t*b[k]+3*(1-t)*t*t*c[k]+t**3*d[k] for k in (0,1)) for t in [i/n for i in range(n+1)]]
def plate_poly(w=1024.,r=None):
    # continuous corner of iOS (UIBezierPath), radius 22.37 %
    r=r or .2237*w; R=lambda a,b:(w-a*r,b*r)
    q=cub(R(1.528665,0),R(1.088493,0),R(.868407,0),R(.631494,.074911))+cub(R(.631494,.074911),R(.372824,.16906),R(.16906,.372824),R(.074911,.631494))+cub(R(.074911,.631494),R(0,.868407),R(0,1.088493),R(0,1.528665))
    out=[]
    for k in range(4):
        for (x,y) in q:
            x,y=x-w/2,y-w/2
            for _ in range(k): x,y=-y,x
            out.append((x+w/2,y+w/2))
    return np.array(out)
