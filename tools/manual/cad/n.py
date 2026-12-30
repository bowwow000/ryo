import sys,os
from PIL import Image
n=sys.argv[2:];c=int(sys.argv[1]);w=2000//c;h=int(w*.72)
W=Image.new('RGB',(w*c,h*((len(n)+c-1)//c)),'#888')
for i,x in enumerate(n):
    if os.path.exists(x):
        a=Image.open(x).convert('RGB');a.thumbnail((w-6,h-6));W.paste(a,((i%c)*w,i//c*h))
W.save('n.png')
