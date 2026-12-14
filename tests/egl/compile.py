"""Offline compile/link of shader pairs. No browser, gameplay capture or display.
Requires Linux Mesa EGL and libGLESv2; run: python3 tests/egl/compile.py
"""
import os, json, tempfile, pathlib, subprocess, re, sys
from ctypes import CDLL,c_void_p,c_uint,c_int,c_char_p,c_char,POINTER,byref,create_string_buffer
os.environ['EGL_PLATFORM']='surfaceless'
os.environ['MESA_SHADER_CACHE_DISABLE']='true'
os.environ['LIBGL_ALWAYS_SOFTWARE']='1'
here=pathlib.Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as tmp:
    filename=pathlib.Path(tmp)/'sources.json'
    subprocess.run(['node',str(here/'collect.mjs'),str(filename)],check=True)
    pairs=json.loads(filename.read_text())
e=CDLL('libEGL.so.1');gl=CDLL('libGLESv2.so.2')
def ints(*a):return (c_int*len(a))(*a)
def do(lib,name,returns,*args):
    f=getattr(lib,name)
    f.restype=returns
    f.argtypes=args
    return f
V=c_void_p;I=c_int;U=c_uint;P=POINTER(I)
display=do(e,'eglGetDisplay',V,V)(None)
assert display and do(e,'eglInitialize',U,V,P,P)(display,None,None)
assert do(e,'eglBindAPI',U,U)(0x30A0)
cfg=V();count=I()
config=ints(0x3033,1,0x3040,0x40,0x3024,8,0x3023,8,0x3022,8,0x3038)
assert do(e,'eglChooseConfig',U,V,P,POINTER(V),I,P)(display,config,byref(cfg),1,byref(count)) and count.value
context=do(e,'eglCreateContext',V,V,V,V,P)(display,cfg,None,ints(0x3098,3,0x3038))
assert context and do(e,'eglMakeCurrent',U,V,V,V,V)(display,None,None,context)
string=do(gl,'glGetString',c_char_p,U)
print(string(0x1f02).decode(),string(0x1f01).decode())
newShader=do(gl,'glCreateShader',U,U)
source=do(gl,'glShaderSource',None,U,I,POINTER(c_char_p),P)
compileGL=do(gl,'glCompileShader',None,U)
newProgram=do(gl,'glCreateProgram',U)
attach=do(gl,'glAttachShader',None,U,U)
link=do(gl,'glLinkProgram',None,U)
def status(o,isprogram=False):
    prefix='Program' if isprogram else 'Shader'
    get=do(gl,'glGet'+prefix+'iv',None,U,U,P)
    ok=I();get(o,0x8B82 if isprogram else 0x8B81,byref(ok))
    if ok.value:return True
    buf=create_string_buffer(8192)
    do(gl,'glGet'+prefix+'InfoLog',None,U,I,P,POINTER(c_char))(o,len(buf),None,buf)
    print(buf.value.decode())
    return False
passed=0
for i,pair in enumerate(pairs):
    name=re.search(r'#define SHADER_TYPE[ \t]+(\S+)',pair['frag'])
    isTerrain='siltPos' in pair['frag']
    print(i, 'silt terrain' if isTerrain else name.group(1) if name else 'shader',end=': ')
    program=newProgram()
    for k,typ in [('vert',0x8B31),('frag',0x8B30)]:
        shader=newShader(typ);s=c_char_p(pair[k].encode())
        source(shader,1,byref(s),None);compileGL(shader)
        if not status(shader):break
        attach(program,shader);gl.glDeleteShader(shader)
    else:
        link(program)
        if status(program,True):passed+=1;print('ok')
    gl.glDeleteProgram(program)
do(e,'eglMakeCurrent',U,V,V,V,V)(display,None,None,None)
do(e,'eglDestroyContext',U,V,V)(display,context)
do(e,'eglTerminate',U,V)(display)
print(f'{passed}/{len(pairs)} pairs compile and link.')
sys.exit(int(passed!=len(pairs)))
