"""Build an offline, versioned catalog. Join by normalized English keys, never order."""
from sources import sources, root, cache, classes
from collections import defaultdict
from datetime import date
import hashlib, json, re, html, subprocess

def read(file):
    return (cache / file).read_text(encoding='utf-8')

def raw(file):
    return json.loads(read(file+'.json'))

def clean(s):
    s=re.sub(r'\[[A-Za-z0-9_]+\|([^\]]+)\]',r'\1',s)
    return ' '.join(html.unescape(re.sub(r'<[^>]*>', '', re.sub(r'<br\s*/?>','\n',s))).split())

def key(s):
    return re.sub('[^a-z0-9]','',s.lower())

def cards(page):
    for c in read(page+'.html').split('<div class="flex-grow-1 ms-2">')[1:]:
        c=c.split('</div></div></div>')[0]+'</div>'
        m=re.match(r'(?:<div>)?<a [^>]*?href="(?:/(?:kr|us)/)?([A-Za-z0-9_.%-]+)">(.+?)</a>',c)
        if m:
            yield m[1], clean(m[2]), c

def lines(c, kinds):
    return [clean(x) for x in re.findall('<div class="(?:'+kinds+')">(.*?)</div>', c, re.S) if clean(x)]

def equipment():
    unames={key(u['name']):u['name'] for u in raw('uniques.min').values()}
    base=defaultdict(list)
    for b in raw('base_items.min').values():
        if b['release_state']=='released' and b.get('name') and (b.get('requirements') or b['item_class'] in ('Ring','Amulet','Belt','Quiver')):
            base[key(b['name'])].append(b)
    items={}
    for file,group in [('Unique_item',''),*classes.items()]:
        for slug,title,c in cards(file):
            stats=lines(c,'implicitMod|explicitMod|property')
            visible=[re.sub(r' local weapon implicit hidden .*','',x).replace('Block막아낼]', '막아낼')
                     for x in stats if not x.startswith('Base Movement Speed:') and
                     not re.match(r'^[a-z].*\[[-0-9]+\]$',x)]
            partial=stats!=visible or sum(s.startswith('스킬 부여') for s in stats)>1
            req=lines(c,'requirements')
            req=req[0].replace('요구 사항: ','') if req else ''
            level=re.search('레벨 ([0-9]+)',req)
            if group:
                if not stats or not c.startswith('<a class="whiteitem '): continue
                matches=[b for b in base[key(slug)] if not b.get('requirements') or b['requirements'].get('level',0)==(int(level[1]) if level else 1)]
                if len(matches)!=1: continue
                b=matches[0]
                en=b['name']
                if any(int(v)!=b.get('requirements',{}).get(a,0) for v,k in re.findall(r'(\d+) (힘|민첩|지능)',req)
                       for a in [{'힘':'strength','민첩':'dexterity','지능':'intelligence'}[k]]): continue
                name,kind,typ=title,group,''
            else:
                m=re.search(r'class="uniqueName">([^<]+)</span> <span class="uniqueTypeLine">([^<]+)</span></a></div><div>([^<]+)</div>',c)
                if not m or m[3] not in classes.values() or not stats: continue
                en=unames.get(key(slug))
                if not en: continue
                name,typ,kind=m.groups()
            if visible:
                items.setdefault(slug,dict(id=slug,en=en,name=name,type=typ,group=kind,req=req,
                                           stats=visible,partial=partial))
    return list(items.values())

def tree():
    t=raw('tree')
    local={}
    for page in ('Notable','Keystone'):
        for slug,ko,c in cards(page):
            stats=lines(c,'implicitMod')
            if stats: local[key(slug)]=(ko,slug,stats)
    def detail(n):
        name=n['name']
        stats=[re.sub(r'\[(?:[^|\]]+\|)?([^\]]+)\]',r'\1',x).replace('\n',' ') for x in n['stats']]
        item=dict(en=name,stats=stats)
        loc=local.get(key(name))
        if loc and (n.get('isKeystone') or n.get('isNotable')):
            item.update(name=loc[0],slug=loc[1])
            numbers=lambda xs: sorted(re.findall(r'[0-9]+(?:\.[0-9]+)?',' '.join(xs)))
            if numbers(stats)==numbers(loc[2]): item['ko']=loc[2]
        return item
    nodes={}
    for code,n in t['nodes'].items():
        if not n.get('name') or n.get('ascendancyId') or n.get('unlockConstraint') or n.get('isBlighted') or n.get('isMastery'): continue
        if n.get('isMultipleChoiceOption') or n.get('isMultipleChoiceVariant'): continue
        kind=next((s for k,s in [('classStartIndex','start'),('isNotable','notable'),('isKeystone','key'),('isJewelSocket','socket')] if n.get(k)),'small')
        nodes[code]=dict(**detail(n),kind=kind,x=round(n['x']),y=round(n['y']),out=n['out'])
    for n in nodes.values(): n['out']=[i for i in n['out'] if i in nodes]
    roles={}
    for i,c in enumerate(t['classes']):
        if not c['ascendancies']: continue
        start=next(s for s,n in t['nodes'].items() if i in n.get('classStartIndex',[]))
        changes={k:detail(t['skillOverrides'][str(v)]) for k,v in (c.get('overridePairs') or {}).items() if k in nodes}
        roles[c['name']]=dict(start=start,changes=changes)
    details=json.loads(subprocess.check_output(['go','run','catalog.go','spirit.go','damage_data.go','gear_affixes.go','ascendancy.go','validation.go','snapshot_tool.go'],cwd=root))
    return dict(skills=details['skills'],supports=details['supports'],spirits=details['spirits'],nodes=nodes,roles=roles,ascendancies=details['branches'],affixes=details['affixes'])

if __name__=='__main__':
    revision=raw('revision')[0]
    patch=revision['commit']['message']
    build=re.search(r'PoE2 version ([0-9.]+)',read('repoe.html'))[1]
    # Changing game versions requires a manual review of all explicit recommendations.
    if (revision['sha'],build)!=('73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18','1.0.0.5.3'):
        raise SystemExit('Review new patch, data joins and guide rules before updating the pinned versions.')
    items=equipment()
    graph=tree()
    totals=dict(skills=len(graph['skills']),supports=len(graph['supports']),spirits=len(graph['spirits']),unique=sum(bool(i['type']) for i in items),
                base=sum(not i['type'] for i in items),nodes=len(graph['nodes']))
    totals['ascendancies']=len(graph['ascendancies'])
    totals['ascNodes']=sum(len(a['nodes']) for a in graph['ascendancies'].values())
    print(totals)
    assert all(totals[k]>=v for k,v in dict(skills=180,spirits=50,supports=300,unique=300,base=300,nodes=3000).items())
    today=date.today().isoformat()
    meta=dict(date=today,patch=patch,revision=revision['sha'],build=build,totals=totals)
    out=root/'web/data'
    out.mkdir(exist_ok=True)
    def dump(p,data):
        p.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    dump(out/'catalog.json',dict(meta=meta,items=items,**graph))
    def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()
    dump(root/'scripts/snapshot.json',dict(**meta,catalog=digest(out/'catalog.json'),
         sources={s:dict(url=u,sha256=digest(cache/s)) for s,u in sources.items()}))
