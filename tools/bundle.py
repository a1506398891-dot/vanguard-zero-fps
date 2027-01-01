from pathlib import Path
import re,base64,json,posixpath,sys
base = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1]) if len(sys.argv)>1 else base.parent
out.mkdir(parents=True,exist_ok=True)
def text(n):return (base/n).read_text('utf8')
def encode(b):return base64.b64encode(b).decode('ascii')
types={'.png':'image/png','.webp':'image/webp','.js':'text/javascript','.json':'application/json','.hdr':'application/octet-stream','.glb':'model/gltf-binary','.wasm':'application/wasm','.woff2':'font/woff2'}
def module_rewrite(m):
    prefix,q,ref=m.groups()
    if ref=='three':target='vendor/three/build/three.module.js'
    elif ref.startswith('three/addons/'):target=ref.replace('three/addons/','vendor/three/examples/jsm/')
    elif ref.startswith('.'):target=posixpath.normpath(posixpath.join(posixpath.dirname(name),ref))
    else:return m[0]
    return prefix+q+'vz/'+target+q
assets={}
modules={}
for path in sorted(base.rglob('*')):
    if not path.is_file():continue
    name=path.relative_to(base).as_posix()
    if path.suffix not in types:continue
    if name in ('vendor/peerjs.min.js','assets/renders/cover_hero.webp'):continue
    if not name.startswith(('src/', 'vendor/', 'assets/')):continue
    if path.suffix=='.js' and '/libs/draco/' not in name:
        code=re.sub(r'''(\bfrom\s+|\bimport\s*)(['"])([^'"\s]*?)\2''',module_rewrite,text(name))
        if name=='src/main.js':
            code=code.replace('fetch(cfg.collidersUrl)','fetch(window.fileAsset(cfg.collidersUrl))')
            code=code.replace('window.addEventListener("DOMContentLoaded"', 'THREE.DefaultLoadingManager.setURLModifier(window.fileAsset);\nwindow.addEventListener("DOMContentLoaded"')
        if name=='src/lobby.js':code=code.replace('m.thumbUrl', 'window.fileAsset(m.thumbUrl)')
        modules['vz/'+name]=encode(code.encode('utf-8'))
    else:
        assets['./'+name]=[types[path.suffix],encode(path.read_bytes())]
page=text("index.html")
code="""<script>
window.__standalone = true;
(() => {
 const unpack=(mime,data)=>URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:mime}));
 const paths = {};
 for (const [name,[type,b64]] of Object.entries(ASSETS)) paths[name]=unpack(type,b64);
 window.fileAsset = path => paths[path] || path;
 const imports={};
 for(const [name,src] of Object.entries(MODULES)) imports[name]=unpack('text/javascript',src);
 const m=document.createElement('script');
 m.type='importmap';m.textContent=JSON.stringify({imports});
 document.head.appendChild(m);
})();
</script>""".replace('ASSETS',json.dumps(assets,separators=(',',':'))).replace('MODULES',json.dumps(modules,separators=(',',':')))
page=re.sub(r'  <script type="importmap">.*?</script>',lambda _:code,page,flags=re.S)
page=re.sub(r'  <link rel="preload".*?\n','',page)
page=re.sub(r'  <link rel="stylesheet".*?\n','',page)
css='\n'.join(text(f) for f in ('style.css','scroll.css','battle.css','dragon.css'))
page=page.replace('</head>',"""<script>
const style=document.createElement('style');
style.textContent="""+json.dumps(css,ensure_ascii=False)+r""".replace(/\.\/assets\/[\w/.-]+/g,window.fileAsset);
document.head.appendChild(style);
</script>
</head>""")
page=re.sub(r'<img src="(\./assets/[^"]+)"',r'<img data-bundled="\1"',page)
page=page.replace('<script src="./vendor/peerjs.min.js"></script>','''<script>
document.querySelectorAll("[data-bundled]").forEach(el=>el.src=window.fileAsset(el.dataset.bundled));
document.getElementById("btn-mp-copy-link").style.display="none";
</script>
<script>'''+text('vendor/peerjs.min.js').replace('</script','<\\/script')+'\n</script>')
page=re.sub(r'<script type="module" src="./src/main.js".*?</script>','<script type="module">import "vz/src/main.js";</script>',page)
page+='<!--\n'+text('assets/brush-OFL.txt').replace('-->', '- ->')+'\n-->'
target=out/'墨影先锋-青龙降世.html'
target.write_text(page,encoding='utf8')
print('standalone',len(modules),len(assets),target.stat().st_size)
