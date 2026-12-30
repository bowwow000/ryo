import pymupdf as f
o=f.open('old.pdf'); n=f.open('new.pdf'); print('new pages',len(n))
assert len(n)==10
p=o[0]
p.add_redact_annot(f.Rect(385,48,812,540),fill=False); p.add_redact_annot(f.Rect(36,466,130,482),fill=False)
p.apply_redactions(images=0,graphics=2); p.show_pdf_page(p.rect,n,0)
for i in range(7):
    q=o[11+i]
    q.add_redact_annot(f.Rect(40.5,36,64.5,58),fill=False); q.add_redact_annot(f.Rect(36,564,806,580),fill=False)
    q.apply_redactions(images=0,graphics=0); q.show_pdf_page(q.rect,n,3+i)
o.delete_page(10); o.insert_pdf(n,from_page=1,to_page=2,start_at=10)
o.set_metadata({**o.metadata,'title':'LOCKSMITH GATE 図解説明書'})
o.save('gate-new.pdf',garbage=4,deflate=True); print(len(o))
