import pyarrow.parquet as pq, shapely, json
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
# מדינות שחסרות בקצה התצוגה, לרקע בלבד
near={'לבנון':90,'סוריה':150,'ירדן':200,'סיני':250,'מצרים (ללא סיני)':900,'קפריסין':500}
IL=set(cnt)|{'עוטף עזה','רמת הגולן'}; NEAR=IL|{'יהודה ושומרון','בקעת הירדן','רצועת עזה'}
F=[]
for n,g in out.items():
    g=shapely.make_valid(g)
    if g.geom_type=='GeometryCollection': g=MultiPolygon([p for q in g.geoms for p in (q.geoms if hasattr(q,'geoms') else [q]) if p.geom_type=='Polygon'])
    F.append({'type':'Feature','properties':{'n':n,'il':1 if n in IL else 0,'tol':45 if n in NEAR else near.get(n,2500),'min':2e4 if n in NEAR else 5e6},'geometry':mapping(g)})
json.dump({'type':'FeatureCollection','features':F},open('build/areas.geojson','w'),ensure_ascii=False)
print(len(F),[f['properties']['n'] for f in F])
