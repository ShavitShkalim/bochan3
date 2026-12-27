import pyarrow.parquet as pq, shapely, json, re, gzip, collections
t=pq.read_table('ov/div.parquet',filters=[('subtype','in',['locality'])]).to_pylist()
he=re.compile('[\u05d0-\u05ea]'); bad=re.compile('[A-Za-z\u0600-\u06ff]')
CAP={'ירושלים','דמשק','ביירות','קהיר','בגדד','טהרן','ריאד','צנעא','דוחה','מסקט','אבו דאבי','מנאמה','כווית סיטי','העיר כווית','אנקרה','ניקוסיה','חרטום','אסמרה','רבת עמון','עמאן'}
BIG={'תל אביב-יפו','תל אביב','חיפה','באר שבע','עזה','אילת'}
fix={'רבת עמון':'עמאן','תל אביב-יפו':'תל אביב','כווית סיטי':'כווית','העיר כווית':'כווית'}
best={}
for r in t:
    n=r['names']; c=dict(n['common'] or []) if n else {}; h=c.get('he') or (n and n['primary']) or ''
    if not he.search(h) or bad.search(h) or len(h)>28: continue
    h=re.sub(r'\s*\(.*?\)','',h).strip(); p=shapely.from_wkb(r['geometry']); x,y=p.x,p.y; k=r['class']; pop=r['population'] or 0
    h=h.replace('־','-').replace('–','-').replace('׳',"'"); h=re.sub(r'^(עיריית|מועצה מקומית|מועצה אזורית) ','',h)
    if h.startswith('תל-אביב') or h.startswith('תל אביב'): h='תל אביב'
    if h=='באר-שבע': h='באר שבע'
    if h.startswith('מוסקט') or h=='מסקט': h='מסקט'
    near=33.9<x<36.8 and 29.2<y<34.2
    if h in CAP and (pop>50000 or not pop): z=5
    elif h in BIG and k=='city': z=6 if h in('תל אביב','חיפה','עזה','אילת','באר שבע') else 7
    elif near:
        z=7 if pop>200000 else 8 if pop>100000 else 9 if pop>30000 else 10 if pop>8000 else 11 if pop>1500 else 12
        if not pop: z={'city':9,'town':10,'village':12}.get(k,13)
        if k=='hamlet' or (k is None and pop<1500): z=13
    else:
        z=5 if pop>4e6 else 6 if pop>9e5 else 7 if pop>3e5 else 8 if pop>1e5 else 9
        if pop<60000 or not(24<x<64 and 11<y<42): continue
    key=(h,round(x*4),round(y*4)); v=[fix.get(h,h),round(x,4),round(y,4),z,pop]
    if key not in best or (best[key][3],-best[key][4])>(z,-pop): best[key]=v
uniq=[]
for v in sorted(best.values(),key=lambda v:(v[3],-v[4])):
    if not any(u[0]==v[0] and abs(u[1]-v[1])<.2 and abs(u[2]-v[2])<.2 for u in uniq): uniq.append(v)
P=sorted(uniq,key=lambda v:(v[3],-v[4])); 
print(len(P),collections.Counter(v[3] for v in P)); 
import shapely.ops
from shapely.geometry import shape
N=[]
for f in json.load(open('build/areas.geojson'))['features']:
    p=f['properties']; n=p['n']
    if p['il'] or n in('בקעת הירדן',): continue
    g=shape(f['geometry']).buffer(0); big=max(g.geoms,key=lambda q:q.area) if g.geom_type=='MultiPolygon' else g
    big=big.intersection(shapely.box(24.5,11.5,63.5,42.5)); big=max(big.geoms,key=lambda q:q.area) if hasattr(big,'geoms') and len(big.geoms) else big
    if big.is_empty or big.area<.02: continue
    c=shapely.ops.polylabel(big.simplify(.02),.05); z=5 if big.area>4 else 6 if big.area>.8 else 8
    N.append([{'מצרים (ללא סיני)':'מצרים'}.get(n,n),round(c.x,3),round(c.y,3),{'יהודה ושומרון':8,'רצועת עזה':9,'רמת הגולן':9,'סיני':7,'לבנון':6,'ירדן':5}.get(n,z),round(big.area,1)])
N+=[['ישראל',34.85,30.95,5,3],['רמת הגולן',35.79,33.0,9,0]]
SEA=[['הים התיכון',31.4,33.6,5],['ים סוף',38.0,20.6,5],['המפרץ הפרסי',51.3,27.3,5],['מפרץ עדן',47.6,12.5,5],['הים הערבי',61.0,17.2,5],['הים הכספי',51.0,40.2,5],['הים השחור',35.5,42.4,5],['מפרץ עומאן',58.6,24.9,6],['מצר הורמוז',56.45,26.5,7],['באב אל-מנדב',43.35,12.65,7],['מפרץ אילת',34.72,28.9,7],['מפרץ סואץ',33.0,28.8,7],['ים המלח',35.47,31.55,9],['הכנרת',35.59,32.82,10],['תעלת סואץ',32.33,30.6,8]]
out={'places':[v[:4] for v in P],'lands':[v[:4] for v in N],'seas':SEA}; s=json.dumps(out,ensure_ascii=False,separators=(',',':')); open('build/places.json','w').write(s); print(len(s)//1024,len(gzip.compress(s.encode()))//1024,'KB')
