import numpy as np, math, os, shutil
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
from dem import xy
OUT='build/relief'
def load(z,x,y):
    p=f'dem/{z}_{x}_{y}.png'
    if not os.path.exists(p): return np.zeros((256,256))
    a=np.asarray(Image.open(p).convert('RGB')).astype(float); m=a[...,0]*256+a[...,1]+a[...,2]/256-32768
    # פס פגום בנתוני הגובה, בצפון-מערב ערב הסעודית: משלימים בין השורות שמעליו ומתחתיו
    (x0,y0),(x1,y1)=xy(35.8,29.052,z),xy(37.3,29.006,z); r0,r1=int((y0-y)*256)-1,int((y1-y)*256)+2; c0,c1=max(0,int((x0-x)*256)),min(256,int((x1-x)*256))
    if 0<=r0 and r1<256 and c0<c1:
        t=np.linspace(0,1,r1-r0+1)[:,None]; m[r0:r1+1,c0:c1]=m[r0,c0:c1]*(1-t)+m[r1,c0:c1]*t
    return m
def shade(z,x,y,zf):
    c=load(z,x,y); m=np.pad(c,1,mode='edge'); has=lambda a,b: os.path.exists(f'dem/{z}_{a}_{b}.png')
    if has(x,y-1): m[0,1:-1]=load(z,x,y-1)[-1]
    if has(x,y+1): m[-1,1:-1]=load(z,x,y+1)[0]
    if has(x-1,y): m[1:-1,0]=load(z,x-1,y)[:,-1]
    if has(x+1,y): m[1:-1,-1]=load(z,x+1,y)[:,0]
    m[0,0]=m[0,1];m[0,-1]=m[0,-2];m[-1,0]=m[-1,1];m[-1,-1]=m[-1,-2]
    m=np.maximum(m,-430)
    lat=math.degrees(math.atan(math.sinh(math.pi*(1-2*(y+.5)/2**z)))); px=40075017*math.cos(math.radians(lat))/2**z/256
    gx=(m[1:-1,2:]-m[1:-1,:-2])/(2*px)*zf; gy=(m[2:,1:-1]-m[:-2,1:-1])/(2*px)*zf
    L=[]
    for az,w in((315,.65),(270,.2),(360,.15)):
        a=math.radians(az); al=math.radians(45); lx,ly,lz=math.sin(a)*math.cos(al),-math.cos(a)*math.cos(al),math.sin(al)
        L.append(w*((-gx*lx-gy*ly+lz)/np.sqrt(gx*gx+gy*gy+1)))
    s=sum(L)/math.sin(math.radians(45))  # 1 = שטח ישר
    v=np.where(s<1,1-(1-s)*.62,1); hi=np.clip((s-1)*.5,0,.12)
    v=v*(1-.0)+0
    sea=(c<=0)&(c>-60)&False
    return np.clip(v,0.35,1),hi,c
def one(t):
    z,x,y=t; zf={5:9,6:7,7:5,8:4,9:3,10:2.2}[z]
    v,hi,c=shade(z,x,y,zf)
    g=np.clip(v*243+hi*100,0,255).astype(np.uint8)
    if g.std()<.6: return 0
    d=f'{OUT}/{z}/{x}'; os.makedirs(d,exist_ok=True); Image.fromarray(g,'L').save(f'{d}/{y}.webp',quality=50 if z in(7,8) else 58,method=6); return os.path.getsize(f'{d}/{y}.webp')
def half(z):
    # רמות נמוכות נבנות מהגבוהות
    seen={}
    for f in os.listdir('dem'):
        a,x,y=map(int,f[:-4].split('_'))
        if a==z+1: seen.setdefault((x//2,y//2),1)
    for x,y in seen:
        big=np.zeros((512,512))
        for i in(0,1):
            for j in(0,1): big[j*256:j*256+256,i*256:i*256+256]=load(z+1,2*x+i,2*y+j)
        e=big.reshape(256,2,256,2).mean((1,3))+32768; r=np.floor(e/256); g=np.floor(e-r*256); b=(e-r*256-g)*256
        if not os.path.exists(f'dem/{z}_{x}_{y}.png'): Image.fromarray(np.dstack([r,g,b]).astype(np.uint8)).save(f'dem/{z}_{x}_{y}.png')
if __name__=='__main__':
    shutil.rmtree(OUT,ignore_errors=True)
    for z in(9,): half(z)
    for z in(6,5): half(z)
    T=[tuple(map(int,f[:-4].split('_'))) for f in os.listdir('dem')]
    with ProcessPoolExecutor(4) as ex: s=list(ex.map(one,T,chunksize=8))
    import collections; C=collections.Counter(); B=collections.Counter()
    for t,k in zip(T,s):
        if k: C[t[0]]+=1; B[t[0]]+=k
    print(dict(C),{k:v//1024 for k,v in B.items()},'KB total',sum(s)//1024)
    import json
    idx={}
    for z in sorted(os.listdir(OUT),key=int): idx[z]={x:sorted(int(f[:-5]) for f in os.listdir(f'{OUT}/{z}/{x}')) for x in sorted(os.listdir(f'{OUT}/{z}'),key=int)}
    json.dump(idx,open('build/relief.json','w'),separators=(',',':'))
