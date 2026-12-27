import pyarrow.parquet as pq, shapely, json, math, collections, gzip
from shapely.ops import linemerge, unary_union
from shapely.geometry import shape, box
from shapely.strtree import STRtree
def he(n):
    c=dict(n['common'] or []) if n else {}; return c.get('he')
def common(n,k):
    c=dict(n['common'] or []) if n else {}; return c.get(k)
Q=1e4 # עשירית אלפית מעלה, כ-10 מטר
def enc(cs,q=Q):
    out=[];px=py=0
    for x,y in cs:
        a,b=round(x*q),round(y*q)
        if out and a==px and b==py: continue
        out+= [a-px,b-py]; px,py=a,b
    return out
def lines(g): return [g] if g.geom_type=='LineString' else [p for p in getattr(g,'geoms',[]) if p.geom_type=='LineString']
size=lambda o: (len(json.dumps(o,separators=(',',':'),ensure_ascii=False))//1024, len(gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode()))//1024)
BOX=box(33.9,29.2,36.8,33.95)
R=pq.read_table('ov/road.parquet').to_pylist()
roads={}; refs=collections.defaultdict(list)
for cls,tol,mn in(('motorway',.0003,.003),('trunk',.0003,.003),('primary',.0003,.004),('secondary',.0004,.008)):
    gs=[shapely.from_wkb(r['geometry']) for r in R if r['class']==cls and r['subclass']!='link']
    m=linemerge(unary_union(gs)) ; ls=[l.simplify(tol) for l in lines(m) if l.length>mn]
    roads[cls]=[enc(l.coords) for l in ls if len(l.coords)>1]; roads[cls]=[x for x in roads[cls] if len(x)>3]
    print(cls,len(gs),len(roads[cls]),size(roads[cls]))
# מים
WR=pq.read_table('ov/water.parquet').to_pylist(); lakes=[];riv=[]
for r in WR:
    g=shapely.from_wkb(r['geometry'])
    if g.geom_type in('Polygon','MultiPolygon') and r['subtype'] in('lake','water','reservoir','river','human_made') and r['class'] not in('swimming_pool','reflecting_pool','water_storage','fountain'):
        for p in (g.geoms if g.geom_type=='MultiPolygon' else [g]):
            if p.area*1.05e4<.12: continue
            lakes.append(shapely.make_valid(p.simplify(.0004)))
    if r['class'] in('river','canal') and g.geom_type in('LineString','MultiLineString'): riv.append(g)
polys=[]
for p in lakes:
    for q in (p.geoms if hasattr(p,'geoms') else [p]):
        if q.geom_type=='Polygon': polys.append([enc(q.exterior.coords)]+[enc(i.coords) for i in q.interiors if i.length>.02])
m=linemerge(unary_union(riv)); rv=[enc(l.simplify(.0004).coords) for l in lines(m) if l.length>.05]
print('lakes',len(polys),size(polys),'rivers',len(rv),size(rv))
near={'q':Q,'roads':roads,'lakes':polys,'rivers':rv}
print('near',size(near)); json.dump(near,open('build/near.json','w'),separators=(',',':'),ensure_ascii=False)
# רחוק: נהרות, אגמים ודרכים ראשיות, מ-Natural Earth
ME=box(22,10,66,44); far={'q':1000}
fr=[]
for f in json.load(open('ne/ne_10m_rivers_lake_centerlines.json'))['features']:
    if not f['geometry'] or (f['properties'].get('scalerank') or 9)>6: continue
    g=shape(f['geometry']).intersection(ME).difference(BOX)
    fr+=[enc(l.simplify(.006).coords,1000) for l in lines(g) if l.length>.1]
fl=[]
for f in json.load(open('ne/ne_10m_lakes.json'))['features']:
    g=shape(f['geometry']).buffer(0)
    if not g.intersects(ME) or g.area<.02 or g.within(BOX): continue
    for p in (g.geoms if g.geom_type=='MultiPolygon' else [g]):
        if p.area>.01: fl.append([enc(p.simplify(.006).exterior.coords,1000)])
rd=[]
for f in json.load(open('ne/ne_10m_roads.json'))['features']:
    if (f['properties'].get('scalerank') or 9)>6 or f['properties'].get('type') in('Ferry Route','Ferry, seasonal'): continue
    g=shape(f['geometry'])
    if not g.intersects(ME): continue
    rd.append(g.intersection(ME).difference(BOX))
rd=linemerge(unary_union([l for g in rd for l in lines(g)])); fd=[enc(l.simplify(.01).coords,1000) for l in lines(rd) if l.length>.15]
far.update(rivers=fr,lakes=fl,roads=fd); print('far',len(fr),len(fl),len(fd),size(far))
json.dump(far,open('build/far.json','w'),separators=(',',':'),ensure_ascii=False)
