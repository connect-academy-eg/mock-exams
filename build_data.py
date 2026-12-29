import openpyxl, glob, re, os, json, sys
sys.path.insert(0,'/workspace/connect-exam')
from parse_mrcpch import parse as parse_txt

OUT='/workspace/connect-exam'
DATA=os.path.join(OUT,'data')
os.makedirs(DATA,exist_ok=True)

def parse_table(v):
    rows=[]
    for line in str(v).split('\n'):
        if '|' not in line: 
            if line.strip(): rows.append([line.strip()])
            continue
        rows.append([c.strip() for c in line.split('|')])
    return rows

banks=[]
# ---------- MRCOG ----------
mrcog_papers=[]
for i in range(1,11):
    f=f'/downloads/MRCOG Mock {i:02d}.xlsx'
    wb=openpyxl.load_workbook(f,read_only=True,data_only=True)
    for si,sn in enumerate(wb.sheetnames):
        rows=list(wb[sn].iter_rows(values_only=True))
        hdr=[str(h) if h else '' for h in rows[0]]
        qs=[];topics=[]
        for r in rows[1:]:
            if r[0] in (None,''): continue
            d=dict(zip(hdr,r))
            ca=str(d.get('Correct answer') or '')
            m=re.match(r'\s*([A-E])\b',ca)
            if not m: raise SystemExit(f'bad answer {f} {sn} {d.get("Q#")}: {ca}')
            a='ABCDE'.index(m.group(1))
            q={'q':str(d['Question']).strip(),
               'o':[str(d[k]).strip() for k in 'ABCDE'],
               'a':a,
               'x':str(d.get('Explanation') or '').strip(),
               't':str(d.get('Topic') or '').strip(),
               'd':str(d.get('Difficulty') or '').strip()}
            fig=d.get('Figure / Table')
            if fig:
                fig=str(fig).strip()
                if re.search(r'\.(png|jpg|jpeg|gif|svg)$',fig,re.I):
                    q['fig']=fig
                else:
                    q['tab']=parse_table(fig)
            qs.append(q)
            if q['t'] and q['t'] not in topics: topics.append(q['t'])
        pid=f'mrcog-{i:02d}-p{si+1}'
        meta={'id':pid,'bank':'mrcog','exam':f'Mock {i:02d}','paper':f'Paper {si+1}',
              'title':f'Mock {i:02d} · Paper {si+1}','duration':150,'count':len(qs),
              'topics':topics,'questions':qs}
        json.dump(meta,open(f'{DATA}/{pid}.json','w'),ensure_ascii=False,separators=(',',':'))
        mrcog_papers.append({'id':pid,'exam':f'Mock {i:02d}','paper':f'Paper {si+1}','count':len(qs),'topics':topics})

banks.append({'id':'mrcog','name':'MRCOG Part 1','short':'MRCOG',
  'tagline':'10 mock exams · 2 papers each · 100 SBAs per paper · 150 minutes each',
  'duration':150,'unit':'Mock','papers':mrcog_papers,
  'groupCols':['Paper 1','Paper 2'],
  'groups':[{'label':f'Mock {i:02d}','papers':[f'mrcog-{i:02d}-p1',f'mrcog-{i:02d}-p2']} for i in range(1,11)]})

# ---------- MRCPCH ----------
mrcpch_papers=[]
for kind in ['FOP','TAS']:
    for year in range(2019,2026):
        f=f'/downloads/MRCPCH_{kind}_{year}.txt'
        qs0,problems=parse_txt(f)
        qs=[]
        topics=[]
        for q in qs0:
            qq={'q':q['q'],'o':q['o'],'a':q['a'],'x':q['x'],'t':q['t']}
            if q['s']: qq['s']=q['s']
            qs.append(qq)
            if q['t'] not in topics: topics.append(q['t'])
        pid=f'mrcpch-{kind.lower()}-{year}'
        meta={'id':pid,'bank':'mrcpch','exam':str(year),'paper':kind,
              'title':f'{kind} {year}','duration':120,'count':len(qs),
              'topics':topics,'questions':qs}
        json.dump(meta,open(f'{DATA}/{pid}.json','w'),ensure_ascii=False,separators=(',',':'))
        mrcpch_papers.append({'id':pid,'exam':str(year),'paper':kind,'count':len(qs),'topics':topics})
        print(pid,len(qs),'problems',problems)

banks.append({'id':'mrcpch','name':'MRCPCH','short':'MRCPCH',
  'tagline':'FOP & TAS papers · 2019–2025 · 100 SBAs per paper · 120 minutes each',
  'duration':120,'unit':'Year','papers':mrcpch_papers,
  'groupCols':['FOP','TAS'],
  'groups':[{'label':str(y),'papers':[f'mrcpch-fop-{y}',f'mrcpch-tas-{y}']} for y in range(2019,2026)]})

idx={'brand':'Connect Academy','tagline':'Where great specialists are built','banks':banks}
json.dump(idx,open(f'{DATA}/index.json','w'),ensure_ascii=False,indent=1)
tot=sum(p['count'] for b in banks for p in b['papers'])
print('banks',len(banks),'papers',sum(len(b['papers']) for b in banks),'questions',tot)
print('bytes', sum(os.path.getsize(os.path.join(DATA,f)) for f in os.listdir(DATA)))
