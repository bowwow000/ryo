import json,io,base64
from concurrent.futures import ThreadPoolExecutor as T
from PIL import Image
def f(t):
    n,c,w=t.strip('@').split('|');x,y,a,b=map(int,c.split(','));im=Image.open(f'img/{n}.png').convert('RGB');k=im.width/float(w)
    out=Image.new('RGB',(round(a*k),round(b*k)),'#fff');out.paste(im,(round(-x*k),round(-y*k)))
    o=io.BytesIO();out.save(o,'PNG');return t,'data:image/png;base64,'+base64.b64encode(o.getvalue()).decode()
with T(4) as p: json.dump(dict(p.map(f,json.load(open('cut.json')))),open('cuto.json','w'))
