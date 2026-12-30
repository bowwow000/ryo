# m3.pdf → 3d.pdf。公開中の 2D の PDF のうち 8 ページを m2.pdf と入れ替え → 2d.pdf
import os
from pypdf import PdfReader,PdfWriter
new=PdfReader('m2.pdf'); old=PdfReader(os.environ['LSC_REPO']+'/cad/manual.pdf'); at={0:0,1:1,2:2,5:3,9:4,20:5,27:6,28:7}
assert len(new.pages)==len(at) and len(old.pages)==29,'ページの数が変わった。at を直す'
def out(pages,title,f):
    w=PdfWriter(); [w.add_page(p) for p in pages]; w.add_metadata({'/Title':title,'/Creator':'LOCKSMITHCAD'}); w.compress_identical_objects(); w.write(f); print(f,len(pages),'ページ')
out([new.pages[at[i]] if i in at else old.pages[i] for i in range(29)],'LOCKSMITHCAD 2D 図解説明書','2d.pdf')
out(list(PdfReader('m3.pdf').pages),'LOCKSMITHCAD 3D 図解説明書','3d.pdf')
