"""Re-download only public indexes. No account or local game data is used."""
from pathlib import Path
import json, subprocess, time, sys

root = Path(__file__).resolve().parents[1]
cache = root / '.cache'
classes = {
 'Bows':'활', 'Daggers':'단검', 'Wands':'마법봉', 'One_Hand_Swords':'한손 검',
 'One_Hand_Maces':'한손 철퇴', 'Sceptres':'셉터', 'Spears':'창', 'Staves':'지팡이',
 'Two_Hand_Swords':'양손 검', 'Two_Hand_Maces':'양손 철퇴', 'Quarterstaves':'육척봉',
 'Crossbows':'쇠뇌', 'Traps':'덫', 'Talismans':'부적', 'Quivers':'화살통',
 'Tower_Shields':'거대 방패', 'Targes':'타지', 'Bucklers':'버클러', 'Crest_Shields':'문양 방패',
 'Foci':'집중구', 'Gloves':'장갑', 'Boots':'장화', 'Body_Armours':'갑옷',
 'Helmets':'투구', 'Amulets':'목걸이', 'Rings':'반지', 'Belts':'허리띠'
}
sources = {'revision.json':'https://api.github.com/repos/grindinggear/poe2-skilltree-export/commits?per_page=1',
           'tree.json':'https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/main/data.json',
           'repoe.html':'https://repoe-fork.github.io/poe2/'}
for name in ('base_items','skill_gems','uniques','skills'):
    sources[name+'.min.json']='https://repoe-fork.github.io/poe2/'+name+'.min.json'
for page in ('Skill_Gems','Spirit_Gems','Support_Gems','Notable','Keystone','Unique_item',*classes):
    sources[page+'.html']='https://poe2db.tw/kr/'+page
for slot in ('Gloves','Boots','Body_Armours','Helmets'):
    for variant in ('str','dex','int','str_dex','str_int','dex_int','str_dex_int'):
        if variant=='str_dex_int' and slot!='Body_Armours':
            continue
        page=slot+'_'+variant
        sources[page+'.html']='https://poe2db.tw/kr/'+page

if __name__=='__main__':
    cache.mkdir(exist_ok=True)
    for name,url in sources.items():
        path = cache / name
        if '--refresh' in sys.argv or not path.exists():
            if name == 'tree.json':
                rev=json.loads((cache/'revision.json').read_text())[0]['sha']
                url=url.replace('/main/', '/'+rev+'/')
            print(name,flush=True)
            subprocess.run(['curl','-fsSL','--max-time','70',url,'-o',str(path)+'.tmp'], check=True)
            Path(str(path)+'.tmp').replace(path)
            time.sleep(1.25)
