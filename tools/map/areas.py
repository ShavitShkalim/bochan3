import pyarrow.parquet as pq, shapely, json, numpy as np
from PIL import Image
from dem import xy
from shapely.ops import unary_union
from shapely.geometry import mapping, box, Polygon, MultiPolygon
def he(r): 
    n=r['names']; c=dict(n['common'] or []) if n else {}; return c.get('he') or (n and n['primary'])
W=lambda r: shapely.make_valid(shapely.from_wkb(r['geometry']))
sub=pq.read_table('ov/sub.parquet').to_pylist(); area=pq.read_table('ov/area.parquet').to_pylist()
ctry={r['country']:W(r) for r in area if r['subtype']=='country' and r['class']=='land'}
out={}
cnt={he(r):W(r) for r in sub if r['country']=='IL' and r['subtype']=='county'}
loc={}
for r in sub:
    if r['subtype']=='locality' and r['class']=='land': loc.setdefault(he(r),[]).append(W(r))
print(sorted(k for k in loc if k.startswith('מועצה') and any(x in k for x in('ירדן','מגילות','גולן','ערבות','בקעה'))))
ej=unary_union(loc['מזרח ירושלים'])
cnt['נפת ירושלים']=unary_union([cnt['נפת ירושלים'],ej,ctry['XZ']])
wb=ctry['XW'].difference(ej).difference(ctry['XZ'])
def fill(g):
    ps=g.geoms if isinstance(g,MultiPolygon) else [g]; return unary_union([Polygon(p.exterior) for p in ps if p.geom_type=='Polygon'])
val=[unary_union(v) for k,v in loc.items() if k in('מועצה אזורית ערבות הירדן','מועצה אזורית בקעת הירדן','מועצה אזורית הבקעה')]
print('valley',[ [round(x,2) for x in v.bounds]+[round(v.area,4)] for v in val])
# בקעת הירדן: הרצועה שממזרח לקו גב ההר
line=[(35.62,32.45),(35.47,32.41),(35.43,32.33),(35.40,32.22),(35.385,32.10),(35.37,32.0),(35.365,31.90),(35.36,31.82),(35.38,31.76),(35.40,31.70),(35.38,31.60),(35.37,31.50),(35.36,31.40),(35.36,31.25),(35.7,31.25),(35.7,32.45)]
valley=wb.intersection(Polygon(line)); rest=wb.difference(valley)
env=fill(unary_union([g for k in('מועצה אזורית אשכול','מועצה אזורית שדות נגב','מועצה אזורית חוף אשקלון','מועצה אזורית שער הנגב','שדרות') for g in loc.get(k,[])]).buffer(0.003).buffer(-0.003))
il=unary_union(list(cnt.values())); env=env.intersection(il).difference(ctry['XG'])
print('envelope',[round(x,2) for x in env.bounds],env.geom_type)
if env.geom_type!='Polygon': env=max(env.geoms,key=lambda g:g.area)
env=Polygon(env.exterior)
for k,g in cnt.items(): out[k]=g.difference(env)
out['עוטף עזה']=env; out['רמת הגולן']=ctry['XH']; out['יהודה ושומרון']=rest; out['בקעת הירדן']=valley; out['רצועת עזה']=ctry['XG']
sinai=unary_union([W(r) for r in area if r['country']=='EG' and r['subtype']=='region' and r['class']=='land' and 'סיני' in (he(r) or '')])
print('sinai',[round(x,2) for x in sinai.bounds]); eg=unary_union([ctry['EG'],ctry['XT']])
out['סיני']=sinai.intersection(eg); out['מצרים (ללא סיני)']=eg.difference(sinai)
names={'LB':'לבנון','SY':'סוריה','JO':'ירדן','IQ':'עיראק','IR':'איראן','YE':'תימן','SA':'ערב הסעודית','KW':'כווית','BH':'בחריין','QA':'קטאר','AE':'איחוד האמירויות','OM':'עומאן','TR':'טורקיה','CY':'קפריסין','SD':'סודאן','ER':'אריתריאה','ET':"אתיופיה",'DJ':"ג'יבוטי",'SO':'סומליה','LY':'לוב','GR':'יוון','GE':'גאורגיה','AM':'ארמניה','AZ':"אזרבייג'ן",'TM':'טורקמניסטן','AF':'אפגניסטן','PK':'פקיסטן','SS':'דרום סודן','TD':"צ'אד",'BG':'בולגריה','UZ':'אוזבקיסטן','KZ':'קזחסטן','RU':'רוסיה','CF':'הרפובליקה המרכז-אפריקאית'}
clip=box(17,5,72,47)
for k,n in names.items():
    if k in ctry:
        g=ctry[k]
        if k=='IR': g=unary_union([g,ctry['XM'],ctry['XN']])
        out[n]=g.intersection(clip) if not clip.contains(g) else g
# ---------- חלוקת ישראל לצפון, לדרום ולשאר ----------
# הגליל העליון: כל מה שמצפון לכביש 85, מעכו ועד צומת עמיעד, ומשם מזרחה עד הירדן
R85=[(34.8,32.955),(35.09,32.953),(35.115,32.94),(35.15,32.92),(35.194,32.914),(35.217,32.911),(35.238,32.917),(35.259,32.916),(35.288,32.925),(35.306,32.924),(35.359,32.937),(35.375,32.931),(35.407,32.927),(35.431,32.918),(35.442,32.908),(35.458,32.905),(35.477,32.911),(35.489,32.911),(35.499,32.906),(35.517,32.905),(35.542,32.913),(35.544,32.922),(35.58,32.915),(35.61,32.9),(35.75,32.9)]
north=Polygon(R85+[(35.75,33.6),(34.8,33.6)])
def low(top,b,z=10):
    """השטח שגובהו עד top מטר בתוך התיבה b, לפי נתוני הגובה."""
    out=[]; x0,y0=xy(b[0],b[3],z); x1,y1=xy(b[2],b[1],z)
    lon=lambda x:x/2**z*360-180; lat=lambda y:float(np.degrees(np.arctan(np.sinh(np.pi*(1-2*y/2**z)))))
    for X in range(int(x0),int(x1)+1):
        for Y in range(int(y0),int(y1)+1):
            a=np.asarray(Image.open(f'dem/{z}_{X}_{Y}.png').convert('RGB')).astype(float); h=a[...,0]*256+a[...,1]+a[...,2]/256-32768
            for j,i in np.argwhere(h<=top): out.append(box(lon(X+i/256),lat(Y+(j+1)/256),lon(X+(i+1)/256),lat(Y+j/256)))
    return unary_union(out).intersection(box(*b))
# עמק החולה: הקרקעית השטוחה, ממטולה ודן עד גשר בנות יעקב
hula=low(185,(35.5,33.0,35.7,33.32)).buffer(-.004).buffer(.008).buffer(-.004)
hula=max((g for g in getattr(hula,'geoms',[hula])),key=lambda g:g.area); hula=Polygon(hula.exterior).simplify(.0008)
# הדרום: הקו שבמפת הזירות, מצפון לעזה דרך צפון הנגב ומצפה רמון ועד ים המלח, יחד עם 7 ק"מ סביב הרצועה
S_LINE=[(34.3,31.62),(34.49,31.585),(34.543,31.51),(34.636,31.408),(34.718,31.272),(34.742,31.165),(34.685,31.085),(34.602,31.003),(34.735,30.915),(34.849,30.817),(34.955,30.69),(35.007,30.82),(35.136,31.02),(35.212,31.2),(35.268,31.35),(35.395,31.41),(35.47,31.462),(35.7,31.47)]
def soft(c,n=3):
    for _ in range(n): c=[c[0]]+[q for a,b in zip(c,c[1:]) for q in((a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25),(a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75))]+[c[-1]]
    return c
south=unary_union([Polygon(soft(S_LINE)+[(35.7,29.3),(34.0,29.3),(34.0,31.62)]),shapely.transform(shapely.transform(ctry['XG'],lambda a:a*[.853,1]).buffer(7/111.2),lambda a:a/[.853,1])]).buffer(.07).buffer(-.07)   # ממלא את השקע שבין שני הקווים, ליד נתיבות
GROUPS={}
def cut(k):
    """חותך אזור לפי החלוקה. לכל חלק נרשמים כל השמות שהוא שייך להם, ושבר קטן נשאר עם החלק הגדול."""
    g=out.pop(k); parts={}
    for tag,z in(('חולה',hula.intersection(north)),('גליל',north.difference(hula)),('דרום',south),('',None)):
        q=g.intersection(z) if z is not None else g
        g=g.difference(z) if z is not None else g
        if q.area: parts[tag]=shapely.make_valid(q)
    big=max(parts,key=lambda t:parts[t].area)
    for t in list(parts):
        ps=[q for q in getattr(parts[t],'geoms',[parts[t]]) if q.geom_type=='Polygon']; keep=[q for q in ps if q.area>8e-5]
        if t!=big:
            parts[big]=unary_union([parts[big]]+[q for q in ps if q.area<=8e-5]); parts[t]=unary_union(keep) if keep else None
    extra={'חולה':['עמק החולה'],'גליל':['הגליל העליון'],'דרום':['דרום ישראל'],'':['ישראל (ללא הצפון והדרום)']}
    for t,q in parts.items():
        if q is None: continue
        n=k+('/'+t if t else ''); out[n]=q; GROUPS[n]=[k]+extra[t]
for k in list(cnt)+['עוטף עזה']: cut(k)
for n in GROUPS: print('part',n,round(out[n].area*111.2*111.2*.84),'km2')
# מדינות שחסרות בקצה התצוגה, לרקע בלבד
near={'לבנון':90,'סוריה':150,'ירדן':200,'סיני':250,'מצרים (ללא סיני)':900,'קפריסין':500}
IL=set(GROUPS)|{'רמת הגולן'}; NEAR=IL|{'יהודה ושומרון','בקעת הירדן','רצועת עזה'}
F=[]
for n,g in out.items():
    g=shapely.make_valid(g)
    if g.geom_type=='GeometryCollection': g=MultiPolygon([p for q in g.geoms for p in (q.geoms if hasattr(q,'geoms') else [q]) if p.geom_type=='Polygon'])
    F.append({'type':'Feature','properties':{'n':n,**({'g':GROUPS[n]} if n in GROUPS else {}),'il':1 if n in IL else 0,'tol':45 if n in NEAR else near.get(n,2500),'min':2e4 if n in NEAR else 5e6},'geometry':mapping(g)})
json.dump({'type':'FeatureCollection','features':F},open('build/areas.geojson','w'),ensure_ascii=False)
print(len(F),[f['properties']['n'] for f in F])
