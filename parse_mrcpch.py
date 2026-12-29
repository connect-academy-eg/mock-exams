import re,glob,os,json
def parse(path):
    t=open(path,encoding='utf-8-sig').read().replace('\r\n','\n')
    chunks=re.split(r'(?m)^={10,}[ \t]*$',t)
    out=[];problems=[]
    for c in chunks:
        c=c.strip('\n')
        m=re.match(r'Q(\d+)\s+\[([^\]]+)\]\s+\(Question ID (\d+)\)\s*\n(.*)$',c,re.S)
        if not m: continue
        num=int(m.group(1)); topic=m.group(2).strip(); qid=m.group(3); rest=m.group(4)
        # stem
        parts=re.split(r'(?m)^Select one answer only\s*$',rest,1)
        stem=parts[0].strip()
        body=parts[1] if len(parts)>1 else rest
        if len(parts)<2: problems.append((num,'no select-one marker'))
        am=re.search(r'(?m)^Correct answer:\s*([A-E])\s*\)\s*(.*)$',body)
        if not am: problems.append((num,'no correct answer')); continue
        optblock=body[:am.start()]
        opts=[]
        for line in optblock.split('\n'):
            om=re.match(r'^([A-E])\)\s*(.*)$',line.strip())
            if om: opts.append((om.group(1),om.group(2).strip()))
        expl=body[am.end():]
        expl=re.sub(r'(?m)^Explanation:\s*$','',expl,count=1)
        sm=re.search(r'(?m)^---+\s*ملخص الموضوع.*$',expl)
        summary=''
        if sm:
            summary=expl[sm.end():].strip()
            expl=expl[:sm.start()]
        expl=expl.strip()
        letters=[o[0] for o in opts]
        if letters!=list('ABCDE'): problems.append((num,'options %s'%letters))
        if len(opts)<5: continue
        out.append({'n':num,'t':topic,'id':qid,'q':stem,'o':[o[1] for o in opts],'a':'ABCDE'.index(am.group(1)),'x':expl,'s':summary})
    return out,problems
if __name__=='__main__':
    for f in sorted(glob.glob('/downloads/MRCPCH_*.txt')):
        qs,pr=parse(f)
        empt=sum(1 for q in qs if not q['x'])
        nos=sum(1 for q in qs if not q['s'])
        print(os.path.basename(f),'parsed',len(qs),'nums ok',[q['n'] for q in qs][:3],'...empty expl',empt,'no summary',nos,'problems',pr[:5])
