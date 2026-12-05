import math, random, sys, subprocess, os, tempfile
from PIL import Image, ImageDraw, ImageFont
W,H,FPS=1080,1920,30
HERE=os.path.dirname(os.path.abspath(__file__)); F=os.path.join(HERE,'fonts')+'/'
AB,IB,IS=F+'ArchivoBlack_400Regular.ttf',F+'Inter_700Bold.ttf',F+'Inter_600SemiBold.ttf'
_fc={}
def f(p,s):
    k=(p,int(s))
    if k not in _fc: _fc[k]=ImageFont.truetype(p,int(s))
    return _fc[k]
INK,Y='#111111','#FFD84D'
L=os.path.join(HERE,'screens')+'/'
ease=lambda x: 1-(1-max(0,min(1,x)))**3
back=lambda x: (lambda c: 1+2.7*(x-1)**3+1.7*(x-1)**2)(0) if 0<=x<=1 else (0 if x<0 else 1)
def bg(color,seed):
    im=Image.new('RGB',(W,H),color); d=ImageDraw.Draw(im); random.seed(seed)
    for _ in range(26):
        x,y,r=random.randint(0,W),random.randint(0,1300),random.randint(4,8); d.ellipse((x-r,y-r,x+r,y+r),fill='#FFFFFF')
    d.polygon([(0,1700)]+[(x,1700-22*math.sin(x/150+seed)) for x in range(0,W+1,20)]+[(W,H),(0,H)],fill='#6B4A2B')
    d.polygon([(0,1830)]+[(x,1830-10*math.sin(x/90+1)) for x in range(0,W+1,20)]+[(W,H),(0,H)],fill='#4E351E')
    return im
BG={c:bg(c,i) for i,c in enumerate(['#BFE0A0','#F3E6C8','#DCEBFA'])}
def fitf(d,text,size):
    while size>50 and d.textlength(text,font=f(AB,size))>W-100: size-=4
    return f(AB,size)
def centered(d,y,text,font,fill=INK):
    tw=d.textlength(text,font=font); d.text(((W-tw)/2,y),text,font=font,fill=fill)
# téléphones prérendus
PW=720
def phone_img(src,crop_top=0):
    sc=Image.open(src).convert('RGB'); sc=sc.crop((0,crop_top,sc.width,sc.height))
    iw=PW-32; sc=sc.resize((iw,int(sc.height*iw/sc.width)),Image.LANCZOS)
    ph=1180
    im=Image.new('RGBA',(PW+16,ph+16),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.rounded_rectangle((16,16,PW+16,ph+16),60,fill=INK); d.rounded_rectangle((0,0,PW,ph),60,fill=INK)
    scr=Image.new('RGB',(iw,ph-32),'#FBF7EE'); scr.paste(sc.crop((0,0,iw,min(sc.height,ph-32))),(0,0))
    m=Image.new('L',scr.size,0); ImageDraw.Draw(m).rounded_rectangle((0,0,iw,ph-32),46,fill=255)
    im.paste(scr,(16,16),m); return im, sc
PH={n:phone_img(L+n+'.png',58 if n=='accueil' else 0) for n in ['accueil','course','pronos','ligue']}
STEPS=[('accueil','Choisis ta course','#BFE0A0'),('course','Météo, terrain, historique','#DCEBFA'),('pronos','Donne ton vainqueur','#F3E6C8'),('ligue','Bats tes potes','#BFE0A0')]
T_HOOK,T_STEP,T_END=2.6,2.3,2.6
TOTAL=T_HOOK+T_STEP*len(STEPS)+T_END
CFG={'pill':'','a':'','b':'','end':''}
def frame(t):
    if t<T_HOOK:
        im=BG['#BFE0A0'].copy(); d=ImageDraw.Draw(im)
        a=ease(t/0.35); b=ease((t-0.45)/0.35); c=ease((t-1.0)/0.4)
        pill=CFG['pill']; fo=f(IB,40); w=d.textlength(pill,font=fo)+56
        if a>0:
            y=360-40*(1-a); d.rounded_rectangle(((W-w)/2,y,(W+w)/2,y+76),38,fill=Y,outline=INK,width=5); centered(d,y+14,pill,fo)
        if b>0:
            s=150*(0.7+0.3*b); fo=fitf(d,CFG['a'],s); centered(d,560-(s-150)/2,CFG['a'],fo); 
        if c>0:
            centered(d,760,'ou',f(AB,90*c+1),fill='#3B6E2A')
            s=150*(0.7+0.3*c); t2_=CFG['b']+' ?'; centered(d,900,t2_,fitf(d,t2_,s*0.92))
        if t>1.6:
            e=ease((t-1.6)/0.4); centered(d,1260+30*(1-e),'Prouve-le à tes potes',f(IB,52))
        return im
    t2=t-T_HOOK
    if t2<T_STEP*len(STEPS):
        i=int(t2//T_STEP); lt=t2-i*T_STEP; name,cap,col=STEPS[i]
        im=BG[col].copy(); d=ImageDraw.Draw(im)
        # numéro + légende
        a=ease(lt/0.3)
        nb=f'{i+1}'; d.ellipse((90,170,190,270),fill=Y,outline=INK,width=6); centered_x=140
        tw=d.textlength(nb,font=f(AB,60)); d.text((140-tw/2,178),nb,font=f(AB,60),fill=INK)
        fo=f(AB,64); lines=[cap] if d.textlength(cap,font=fo)<W-280 else [cap.split(', ')[0]+',',cap.split(', ',1)[1]]
        y=180
        for ln in lines: d.text((230+40*(1-a),y),ln,font=fo,fill=INK); y+=80
        # téléphone : entre par la droite, défile doucement
        ph,sc=PH[name]
        enter=ease(lt/0.45); x=(W-PW)//2+int((1-enter)*W*0.9)
        scroll=max(0,sc.height-(1180-32)); off=int(scroll*ease((lt-0.6)/(T_STEP-0.8)))
        p=ph.copy()
        if off:
            iw=PW-32; scr=Image.new('RGB',(iw,1148),'#FBF7EE'); scr.paste(sc.crop((0,off,iw,off+1148)),(0,0))
            m=Image.new('L',scr.size,0); ImageDraw.Draw(m).rounded_rectangle((0,0,iw,1148),46,fill=255); p.paste(scr,(16,16),m)
        y0=420+int(14*math.sin(lt*2))
        im.paste(p,(x,y0),p)
        return im
    lt=t-T_HOOK-T_STEP*len(STEPS)
    im=BG['#F3E6C8'].copy(); d=ImageDraw.Draw(im)
    a=ease(lt/0.4); b=ease((lt-0.5)/0.4)
    centered(d,520+40*(1-a),'Ton prono',f(AB,130)); centered(d,680+40*(1-a),'avant le départ',f(AB,92))
    centered(d,830,CFG['end'],f(IB,54),fill='#333333')
    if b>0:
        txt='Gratuit · lien en bio'; fo=f(AB,62); tw=d.textlength(txt,font=fo); x0=(W-tw)/2-60; y=1120+30*(1-b)
        d.rounded_rectangle((x0+10,y+10,W-x0+10,y+140),30,fill=INK); d.rounded_rectangle((x0,y,W-x0,y+130),30,fill=Y,outline=INK,width=6); d.text(((W-tw)/2,y+28),txt,font=fo,fill=INK)
    return im
def make_reel(pill, a, b, end, out):
    CFG.update(pill=pill, a=a, b=b, end=end)
    tmp = tempfile.mkdtemp()
    bounds=[0,T_HOOK]+[T_HOOK+T_STEP*(k+1) for k in range(len(STEPS))]+[TOTAL]
    parts=[]
    for k,(x0,x1) in enumerate(zip(bounds,bounds[1:])):
        o=os.path.join(tmp,f's{k}.tmp.mp4')
        p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-crf','20','-preset','veryfast','-pix_fmt','yuv420p',o],stdin=subprocess.PIPE)
        for n in range(round(x0*FPS),round(x1*FPS)): p.stdin.write(frame(n/FPS).tobytes())
        p.stdin.close(); assert p.wait()==0
        os.replace(o,o.replace('.tmp','')); parts.append(o.replace('.tmp',''))
    lst=os.path.join(tmp,'list.txt'); open(lst,'w').write(''.join(f"file '{x}'\n" for x in parts))
    import music; wav=os.path.join(tmp,'m.wav'); music.track(TOTAL, wav)
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-safe','0','-i',lst,'-i',wav,'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','160k','-shortest','-movflags','+faststart',out],check=True)

if __name__=='__main__':
    make_reel(*sys.argv[1:6])
