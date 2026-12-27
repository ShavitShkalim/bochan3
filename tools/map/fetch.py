import sys, os, time, pyarrow as pa, pyarrow.fs as fs, pyarrow.parquet as pq, pyarrow.compute as pc
from concurrent.futures import ThreadPoolExecutor
theme, out, cols = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
W,S,E,N = map(float, sys.argv[4].split(','))
flt = sys.argv[5] if len(sys.argv)>5 else ''
px=os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
ca=os.environ.get('SSL_CERT_FILE') or '/root/.ccr/ca-bundle.crt'
kw={}
if px: kw['proxy_options']=px
try: s3=fs.S3FileSystem(anonymous=True,region='us-west-2',tls_ca_file_path=ca,**kw)
except TypeError: s3=fs.S3FileSystem(anonymous=True,region='us-west-2',**kw)
base='overturemaps-us-west-2/release/2026-12-16.0/theme='+theme
files=[f.path for f in s3.get_file_info(fs.FileSelector(base)) if f.path.endswith('.parquet')]
t=time.time()
def one(p):
    f=pq.ParquetFile(s3.open_input_file(p)); md=f.metadata; sch=md.row_group(0) if md.num_row_groups else None
    if sch is None: return []
    ix={sch.column(i).path_in_schema:i for i in range(sch.num_columns)}
    keep=[]
    for g in range(md.num_row_groups):
        rg=md.row_group(g); st=lambda k:rg.column(ix['bbox.'+k]).statistics
        a=[st(k) for k in('xmin','xmax','ymin','ymax')]
        if any(x is None for x in a) or (a[0].min<=E and a[1].max>=W and a[2].min<=N and a[3].max>=S): keep.append(g)
    r=[]
    for g in keep:
        tb=f.read_row_group(g,columns=cols+['bbox'])
        b=tb['bbox'].combine_chunks(); fl=lambda k:pc.struct_field(b,k)
        m=pc.and_(pc.and_(pc.less_equal(fl('xmin'),E),pc.greater_equal(fl('xmax'),W)),pc.and_(pc.less_equal(fl('ymin'),N),pc.greater_equal(fl('ymax'),S)))
        tb=tb.filter(m)
        if flt:
            k,v=flt.split('='); tb=tb.filter(pc.is_in(tb[k],pa.array(v.split('|'))))
        if tb.num_rows: r.append(tb.drop(['bbox']))
    return r
with ThreadPoolExecutor(12) as ex: parts=[x for r in ex.map(one,files) for x in r]
tb=pa.concat_tables(parts,promote_options='permissive'); pq.write_table(tb,out)
print(out,tb.num_rows,'rows',round(time.time()-t),'s',os.path.getsize(out)//1024,'KB')
