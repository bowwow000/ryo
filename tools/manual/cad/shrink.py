import pikepdf,zlib
from pikepdf import Name
import sys
SRC,DST,NC=sys.argv[1],sys.argv[2],int(sys.argv[3])
p=pikepdf.open(SRC)
for o in p.objects:
    if isinstance(o,pikepdf.Stream) and o.get('/Subtype')==Name.Image and '/SMask' not in o and int(o.Width)>300:
        im=pikepdf.PdfImage(o).as_pil_image()
        if im.mode!='RGB': continue
        q=im.quantize(NC,dither=0); pal=bytes((q.getpalette() or [])[:768]).ljust(768,b'\0')
        o.write(zlib.compress(q.tobytes(),9),filter=Name.FlateDecode)
        o.ColorSpace=pikepdf.Array([Name.Indexed,Name.DeviceRGB,255,pikepdf.String(pal)]); o.BitsPerComponent=8
p.save(DST,recompress_flate=True,object_stream_mode=pikepdf.ObjectStreamMode.generate)
