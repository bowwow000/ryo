# GATE 図解説明書用の見本の画像（図面 2 枚・扉の写真 4 枚）を作る。すべて絵で描いた架空のもの
# 使い方: python3 assets.py 作業フォルダ
from PIL import Image, ImageDraw, ImageFont
import random, os, sys
os.chdir(sys.argv[1] if len(sys.argv) > 1 else '.')
F='/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
def font(n):
    try: return ImageFont.truetype(F,n)
    except: return ImageFont.load_default()
def plan(name, floor, rooms):
    W,H=2400,1500
    im=Image.new('RGB',(W,H),'white'); d=ImageDraw.Draw(im)
    # grid lines
    for x in range(100,W,300): d.line([(x,60),(x,H-60)],fill=(225,225,235),width=2)
    for y in range(100,H,300): d.line([(60,y),(W-60,y)],fill=(225,225,235),width=2)
    d.rectangle([100,100,W-100,H-100],outline='black',width=10)
    for (x1,y1,x2,y2,label) in rooms:
        d.rectangle([x1,y1,x2,y2],outline='black',width=6)
        f=font(48); tw=d.textlength(label,font=f)
        d.text(((x1+x2)/2-tw/2,(y1+y2)/2-30),label,fill=(40,40,40),font=f)
    d.text((130,H-90),f'{floor} 平面図  S=1/100（サンプル）',fill='black',font=font(40))
    im.save(name)
rooms1=[(100,100,800,700,'事務室'),(800,100,1400,700,'会議室'),(1400,100,1900,700,'応接室'),(1900,100,2300,700,'倉庫'),
 (100,900,600,1400,'階段'),(600,900,1000,1400,'EV'),(1000,900,1500,1400,'給湯室'),(1500,900,1900,1400,'WC(男)'),(1900,900,2300,1400,'WC(女)'),(100,700,2300,900,'廊下')]
plan('1F.png','1F',rooms1)
rooms2=[(100,100,1000,700,'執務室A'),(1000,100,1700,700,'執務室B'),(1700,100,2300,700,'サーバー室'),
 (100,900,600,1400,'階段'),(600,900,1000,1400,'EV'),(1000,900,1600,1400,'更衣室'),(1600,900,2300,1400,'書庫'),(100,700,2300,900,'廊下')]
plan('2F.png','2F',rooms2)
def door(name, color, wall, label, seed):
    random.seed(seed)
    W,H=1200,1600
    im=Image.new('RGB',(W,H),wall); d=ImageDraw.Draw(im)
    d.rectangle([0,1350,W,H],fill=(150,140,130))
    d.rectangle([260,140,940,1360],fill=(90,90,95))
    d.rectangle([290,170,910,1350],fill=color)
    d.rectangle([800,720,830,830],fill=(200,200,205))
    d.rounded_rectangle([700,740,840,780],radius=18,fill=(215,215,220))
    d.ellipse([795,860,835,900],fill=(180,180,185))
    d.text((60,60),label,fill=(30,30,30),font=font(56))
    im.save(name,quality=85)
door('ph1.jpg',(120,130,140),(232,228,220),'SD-1 正面（サンプル）',1)
door('ph2.jpg',(150,120,90),(236,236,232),'WD-1 正面（サンプル）',2)
door('ph3.jpg',(110,140,120),(228,232,236),'SD-2 正面（サンプル）',3)
# closeup hardware
im=Image.new('RGB',(1200,1200),(130,135,140)); d=ImageDraw.Draw(im)
d.rounded_rectangle([450,350,750,850],radius=30,fill=(200,200,205))
d.rounded_rectangle([200,520,700,600],radius=30,fill=(225,225,230))
d.ellipse([560,700,640,780],fill=(160,160,165))
d.text((40,40),'錠・レバー（サンプル）',fill='white',font=font(56))
im.save('ph4.jpg',quality=85)
