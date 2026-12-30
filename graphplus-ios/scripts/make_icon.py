import sys, math
from PIL import Image, ImageDraw, ImageFont
INK=(18,18,18); PAPER=(255,255,255)
DEG=1.0; TILT=math.radians(DEG)          # right side rises
FONT='/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf'
def geom():
    th=-TILT
    rot=lambda x,y:(x*math.cos(th)-y*math.sin(th), x*math.sin(th)+y*math.cos(th))
    w,h=56,56; dvec=(-20,-20)
    F=[rot(-w/2,-h/2),rot(w/2,-h/2),rot(w/2,h/2),rot(-w/2,h/2)]
    add=lambda p,q:(p[0]+q[0],p[1]+q[1])
    top=[F[0],add(F[0],dvec),add(F[1],dvec),F[1]]
    side=[F[3],add(F[3],dvec),add(F[0],dvec),F[0]]
    pts=F+top+side; xs=[p[0] for p in pts]; ys=[p[1] for p in pts]
    ox=50-(min(xs)+max(xs))/2; oy=50-(min(ys)+max(ys))/2
    sh=lambda poly:[(x+ox,y+oy) for x,y in poly]
    return sh(F),sh(top),sh(side),(ox,oy)
def fillet(poly,r,n=16):
    out=[];N=len(poly)
    for i in range(N):
        P0,V,P1=poly[i-1],poly[i],poly[(i+1)%N]
        a=(P0[0]-V[0],P0[1]-V[1]); b=(P1[0]-V[0],P1[1]-V[1])
        la=math.hypot(*a); lb=math.hypot(*b); a=(a[0]/la,a[1]/la); b=(b[0]/lb,b[1]/lb)
        ang=math.acos(max(-1,min(1,a[0]*b[0]+a[1]*b[1])))
        rr=min(r, 0.45*min(la,lb)*math.tan(ang/2))
        t=rr/math.tan(ang/2)
        p=(V[0]+a[0]*t,V[1]+a[1]*t); q=(V[0]+b[0]*t,V[1]+b[1]*t)
        bis=(a[0]+b[0],a[1]+b[1]); lbis=math.hypot(*bis); bis=(bis[0]/lbis,bis[1]/lbis)
        c=(V[0]+bis[0]*rr/math.sin(ang/2),V[1]+bis[1]*rr/math.sin(ang/2))
        a0=math.atan2(p[1]-c[1],p[0]-c[0]); a1=math.atan2(q[1]-c[1],q[0]-c[0])
        da=(a1-a0+math.pi)%(2*math.pi)-math.pi
        for k in range(n+1): out.append((c[0]+rr*math.cos(a0+da*k/n),c[1]+rr*math.sin(a0+da*k/n)))
    return out
def offset(poly,dist):
    # offset a convex polygon outward (dist>0) or inward (dist<0)
    N=len(poly); area=sum(poly[i][0]*poly[(i+1)%N][1]-poly[(i+1)%N][0]*poly[i][1] for i in range(N))
    sgn=1 if area>0 else -1
    lines=[]
    for i in range(N):
        p,q=poly[i],poly[(i+1)%N]; dx,dy=q[0]-p[0],q[1]-p[1]; l=math.hypot(dx,dy)
        nx,ny=(dy/l,-dx/l) if sgn>0 else (-dy/l,dx/l)          # outward normal
        lines.append(((p[0]+nx*dist,p[1]+ny*dist),(dx,dy)))
    out=[]
    for i in range(N):
        (p1,d1),(p2,d2)=lines[i-1],lines[i]
        den=d1[0]*d2[1]-d1[1]*d2[0]
        t=((p2[0]-p1[0])*d2[1]-(p2[1]-p1[1])*d2[0])/den
        out.append((p1[0]+d1[0]*t,p1[1]+d1[1]*t))
    return out
def icon(size,safe):
    S=size*4; im=Image.new('RGB',(S,S),PAPER); d=ImageDraw.Draw(im)
    box=S*safe; o=(S-box)/2; u=box/100
    P=lambda poly:[(o+x*u,o+y*u) for x,y in poly]
    F,T,Sd,(cx,cy)=geom(); F,T,Sd=P(F),P(T),P(Sd)
    sw=6*u; R=float(sys.argv[2]) if len(sys.argv)>2 else 7
    hexa=[T[1],T[2],F[1],F[2],F[3],Sd[1]]          # outer silhouette
    H=fillet(offset(hexa,sw/2),R*u+sw/2,24)
    d.polygon(H,fill=INK)
    Fr=fillet(offset(F,-sw/2),max(R*0.8*u-sw/2,1),24)
    d.polygon(Fr,fill=PAPER)
    # glyph "C" drawn upright on its own layer, then rotated with the face
    fs=int(50*u); font=ImageFont.truetype(FONT,fs)
    L=Image.new('L',(fs*2,fs*2),0); ld=ImageDraw.Draw(L)
    ld.text((fs,fs),'C',font=font,fill=255,anchor='mm')
    bb=L.getbbox(); gx=(bb[0]+bb[2])/2; gy=(bb[1]+bb[3])/2   # centre on the ink, not the font box
    L=L.rotate(DEG,resample=Image.BICUBIC,center=(gx,gy))
    px,py=o+cx*u,o+cy*u
    im.paste(Image.new('RGB',L.size,INK),(int(round(px-gx)),int(round(py-gy))),L)
    return im.resize((size,size),Image.LANCZOS)
out=sys.argv[1]
icon(512,0.74).save(out+'/icon-512.png'); icon(192,0.74).save(out+'/icon-192.png')
icon(180,0.74).save(out+'/apple-touch-icon.png'); icon(512,0.58).save(out+'/icon-maskable-512.png')
