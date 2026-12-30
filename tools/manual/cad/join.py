# m3.pdf → 3d.pdf。m21.pdf の空けてある 8 ページに m2.pdf を入れる → 2d.pdf
from pypdf import PdfReader,PdfWriter
new=PdfReader('m2.pdf'); old=PdfReader('m21.pdf'); at={0:0,1:1,2:2,5:3,9:4,20:5,27:6,28:7}
assert len(new.pages)==len(at) and len(old.pages)==29,'ページの数が変わった。at を直す'
pages=[new.pages[at[i]] if i in at else old.pages[i] for i in range(29)]
for i,p in enumerate(pages[1:],2): t=''.join(p.extract_text().split()); assert t.startswith(str(i-1)) or f'図解説明書{i}' in t,f'{i} ページの番号が違う'
def out(pages,title,f):
    w=PdfWriter(); [w.add_page(p) for p in pages]; w.add_metadata({'/Title':title,'/Creator':'LOCKSMITHCAD'}); w.compress_identical_objects(); w.write(f); print(f,len(pages),'ページ')
out(pages,'LOCKSMITHCAD 2D 図解説明書','2d.pdf')
out(list(PdfReader('m3.pdf').pages),'LOCKSMITHCAD 3D 図解説明書','3d.pdf')
