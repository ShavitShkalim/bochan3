import math,os,urllib.request,ssl,sys
from concurrent.futures import ThreadPoolExecutor
def xy(lon,lat,z):
    n=2**z; return (lon+180)/360*n,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
def rng(b,z,p=1):
    x0,y0=xy(b[0],b[3],z); x1,y1=xy(b[2],b[1],z); return [(z,x,y) for x in range(int(x0)-p,int(x1)+1+p) for y in range(int(y0)-p,int(y1)+1+p)]
J=rng((24,11,64,43),7)+rng((24.5,11.5,63.5,42.5),8,0)+rng((33.6,29.0,37.2,34.8),10)
def g(t):
    z,x,y=t; p=f'dem/{z}_{x}_{y}.png'
    if os.path.exists(p): return
    for i in range(4):
        try: d=urllib.request.urlopen(f'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png',timeout=20).read(); open(p,'wb').write(d); return
        except Exception as e: err=e
    print('fail',t,err)
if __name__=="__main__":
  os.makedirs('dem',exist_ok=True)
  with ThreadPoolExecutor(24) as ex: list(ex.map(g,J))
  print(len(J),'tiles',sum(os.path.getsize('dem/'+f) for f in os.listdir('dem'))//2**20,'MB')
