import io, struct, json, numpy as np
from PIL import Image
a=open('mesh','rb').read()
n,m,t,fov=struct.unpack('<IIIf',a[:16])
raw=bytearray(a[16:]);v=[];acc=[]
light=np.fromfile("shadow",dtype="<u2").reshape(2048,2048)
texture=np.stack((light>>8,light&255,np.zeros_like(light)),axis=-1).astype('uint8')
buf=io.BytesIO()
Image.fromarray(texture).save(buf,"PNG",optimize=True)
def view(offset,size):
 v.append({"buffer":0,"byteOffset":offset,"byteLength":size});return len(v)-1
def accessor(offset,typ,comp,count):
 channels={'SCALAR':1,'VEC3':3,'VEC4':4}[typ];dtype={5121:'u1',5126:'<f4',5125:'<u4'}[comp]
 data=np.frombuffer(raw,dtype=dtype,offset=offset,count=count*channels).reshape(count,channels)
 obj={'bufferView':view(offset,data.nbytes),'componentType':comp,'count':count,'type':typ}
 if comp==5121:obj['normalized']=True
 else:obj.update(min=data.min(axis=0).tolist(),max=data.max(axis=0).tolist())
 acc.append(obj);return len(acc)-1
pos=accessor(0,'VEC3',5126,n)
col=accessor(n*12,'VEC4',5121,n)
idx=accessor(n*16,'SCALAR',5125,m)
trans=accessor(n*16+m*4,'VEC3',5126,t)
rot=accessor(n*16+m*4+t*12,'VEC4',5126,t)
o=len(raw)
raw.extend(np.linspace(0,12,t,dtype='<f4').tobytes())
times=accessor(o,'SCALAR',5126,t)
iv=view(len(raw),len(buf.getvalue()));raw.extend(buf.getvalue())
while len(raw)%4:raw.append(0)
obj={'asset':{'version':'2.0','generator':'Cakrawala Studio'},'scene':0,'scenes':[{'nodes':[0,1]}],'nodes':[{'name':'Sekolah dan halaman','mesh':0},{'name':'Kamera tur','camera':0,'translation':list(struct.unpack_from('<3f',raw,n*16+m*4)),'rotation':list(struct.unpack_from('<4f',raw,n*16+m*4+t*12))}],'cameras':[{'type':'perspective','perspective':{'yfov':fov,'aspectRatio':16/9,'znear':.1,'zfar':300}}],'meshes':[{'primitives':[{'attributes':{'POSITION':pos,'COLOR_0':col},'indices':idx,'material':0}]}],'images':[{'name':'Bayangan halaman','bufferView':iv,'mimeType':'image/png'}],'textures':[{'source':0}],'materials':[{'name':'Warna fasad dan taman','doubleSided':True,'extensions':{'KHR_materials_unlit':{}}}],'extensionsUsed':['KHR_materials_unlit'],'animations':[{'name':'Dari gerbang ke perpustakaan','samplers':[{'input':times,'output':j} for j in (trans,rot)],'channels':[{'sampler':s,'target':{'node':1,'path':p}} for s,p in enumerate(('translation','rotation'))]}],'bufferViews':v,'buffers':[{'byteLength':len(raw)}],'accessors':acc}
meta=json.dumps(obj,separators=(',',':')).encode();meta+=b' '*(-len(meta)%4)
open('tur-sekolah.glb','wb').write(struct.pack('<4s4I',b'glTF',2,len(meta)+len(raw)+28,len(meta),0x4e4f534a)+meta+struct.pack('<I4s',len(raw),b'BIN\0')+raw)
