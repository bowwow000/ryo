import pikepdf
o=pikepdf.open(__import__('os').environ.get('LSC_REPO','/home/user/ryo')+'/cad3d/manual.pdf'); n=pikepdf.open('new3s.pdf'); assert len(n.pages)==5; assert len(o.pages)==15
for i,k in enumerate([1,2,4,14]): o.pages[k-1]=n.pages[i]
o.pages.append(n.pages[4])
o.save('3d.pdf',object_stream_mode=pikepdf.ObjectStreamMode.generate,compress_streams=True); print(len(o.pages))
